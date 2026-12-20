"""
Image Gallery for Stable Diffusion WebUI Forge - Neo
Browse and search your generated images by their prompt tags, with filters and statistics.

Everything stays on this computer. The index, thumbnails and settings live in
<webui>/image_gallery/, separate from the extension and from your images.
Your image files are only ever read, never changed, moved or deleted.
"""

import hashlib
import json
import logging
import os
import re
import sqlite3
import subprocess
import sys
import threading
import time
import uuid
from collections import Counter, OrderedDict, deque
from datetime import datetime
from pathlib import Path

log = logging.getLogger("image_gallery")

API = "/image-gallery/api"
EXT_DIR = Path(__file__).resolve().parent.parent
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
THUMB_SIZE = (400, 600)
THUMB_WORKERS = 2
PARAM_RE = re.compile(r'\s*([\w ]+):\s*("(?:\\.|[^\\"])+"|[^,]*)(?:,|$)')
NETWORK_RE = re.compile(r"<(?:lora|lyco|hypernet):[^>]+>", re.IGNORECASE)
WEIGHT_RE = re.compile(r":\s*-?\d+(?:\.\d+)?\s*$")
DATE_DIR_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
TYPES = ("txt2img", "img2img", "extras", "grid", "other")
# tags that say nothing about who is in the picture; ignored when recognising a character (same list as the Character Gallery)
GENERIC_TAGS = re.compile(
    r"^(score \d+( up)?|masterpiece|best quality|high quality|amazing quality|good quality|normal quality|very aesthetic|aesthetic|"
    r"absurdres|highres|ultra detailed|extremely detailed|detailed|newest|recent|safe|sensitive|nsfw|explicit|questionable|general|"
    r"source \w+|rating \w+|solo|1girl|1boy|2girls|2boys|looking at viewer|simple background|white background|furry|anthro)$"
)
CHARACTER_RE = re.compile(r'(?:^|,)\s*Character:\s*("(?:\\.|[^\\"])+"|[^,]*)')
# quality / boilerplate tags that are in almost every prompt; left out of the "top tags" chart only
STATS_IGNORE = re.compile(
    r"^(score \d+( up)?|masterpiece|best quality|high quality|amazing quality|good quality|normal quality|very aesthetic|aesthetic|"
    r"absurdres|highres|ultra detailed|extremely detailed|detailed|newest|recent|safe|sensitive|nsfw|explicit|questionable|general|source \w+|rating \w+)$"
)


# --------------------------------------------------------------------------- parsing


def _unquote(v: str) -> str:
    v = v.strip()
    if len(v) >= 2 and v[0] == '"' and v[-1] == '"':
        try:
            return json.loads(v)
        except ValueError:
            return v[1:-1]
    return v


def parse_infotext(text: str | None) -> dict:
    """Split A1111/Forge infotext into prompt, negative prompt and parameters."""
    out = {"prompt": "", "negative": "", "params": "", "p": {}}
    if not text or not text.strip():
        return out
    lines = text.strip().split("\n")
    if len(PARAM_RE.findall(lines[-1])) >= 3:
        out["params"] = lines.pop().strip()
    pos, neg, in_neg = [], [], False
    for line in lines:
        if line.strip().startswith("Negative prompt:"):
            in_neg = True
            line = line.strip()[len("Negative prompt:") :].strip()
        (neg if in_neg else pos).append(line)
    out["prompt"] = "\n".join(pos).strip()
    out["negative"] = "\n".join(neg).strip()
    out["p"] = {k.strip(): _unquote(v) for k, v in PARAM_RE.findall(out["params"]) if k.strip()}
    return out


def normalize_tag(t: str) -> str:
    t = t.replace("_", " ").replace("\\(", "(").replace("\\)", ")")
    t = re.sub(r"[()\[\]{}]", "", t)
    t = WEIGHT_RE.sub("", t)
    t = re.sub(r"\s+", " ", t).strip().lower()
    return "" if t in ("break", "") else t


def prompt_tags(prompt: str) -> list[str]:
    prompt = NETWORK_RE.sub(",", prompt or "")
    seen, tags = set(), []
    for piece in re.split(r"[,\n]", prompt):
        t = normalize_tag(piece)
        if t and t not in seen:
            seen.add(t)
            tags.append(t)
    return tags


def lora_names(prompt: str) -> list[str]:
    names = []
    for tag in NETWORK_RE.findall(prompt or ""):
        parts = tag[1:-1].split(":")
        if len(parts) >= 2 and parts[1] not in names:
            names.append(parts[1])
    return names


def prompt_signature(prompt: str) -> tuple[frozenset, frozenset]:
    """(tags that describe someone, lora names) of a prompt. Works exactly like the Character Gallery's."""
    loras = set()
    for tag in NETWORK_RE.findall(prompt or ""):
        parts = tag[1:-1].split(":")
        if len(parts) >= 2:
            loras.add(parts[1].strip().lower())
    tags = set()
    for piece in re.split(r"[,\n]|\bBREAK\b", NETWORK_RE.sub(",", prompt or "")):
        t = normalize_tag(piece)
        if t and not GENERIC_TAGS.match(t):
            tags.add(t)
    return frozenset(tags), frozenset(loras)


def tagged_characters(params: str) -> list[str]:
    """Names from the "Character: Mira + Nova" entry the Character Gallery writes into new images."""
    m = CHARACTER_RE.search(params or "")
    if not m:
        return []
    return [n.strip() for n in _unquote(m.group(1)).split(" + ") if n.strip()]


# a starting list; people change it in the gallery ("Blur NSFW" ▸ settings)
NSFW_DEFAULT_TAGS = ["nsfw", "explicit", "rating explicit", "nude", "completely nude", "topless", "bottomless", "nipples", "pussy", "penis", "sex"]


def nsfw_tag_list(text) -> list[str]:
    """The NSFW tags someone typed (comma or line separated, like a prompt), cleaned the same way prompt tags are."""
    pieces = text if isinstance(text, list) else re.split(r"[,\n]", str(text or ""))
    seen, out = set(), []
    for piece in pieces:
        t = normalize_tag(str(piece))
        t = re.sub(r"\*+", "*", t)
        if t and t != "*" and t not in seen:
            seen.add(t)
            out.append(t)
    return out[:500]


class NsfwRule:
    """Whole tags from the list, or * as "anything" (nude* also finds nude female). Positive prompt only."""

    def __init__(self, tags: list[str], characters: bool, names: set[str] | frozenset = frozenset()):
        self.exact = {t for t in tags if "*" not in t}
        self.patterns = [(t, re.compile(".*".join(re.escape(p) for p in t.split("*")))) for t in tags if "*" in t]
        self.characters = characters
        self.names = names  # lower-case names of characters marked NSFW in the Character Gallery

    @staticmethod
    def pieces(tags: list[str]):
        """The prompt's tags, plus the parts of [from:to:when] and [a|b] so a tag that only shows up later still counts."""
        for t in tags:
            yield t
            if ":" in t or "|" in t:
                for part in re.split(r"[:|]", t):
                    part = part.strip()
                    if part and part != t:
                        yield part

    def why(self, tags: list[str], chars: list[str]) -> list[str]:
        """What makes an image NSFW (empty when it isn't): matching tags first, then characters."""
        found = []
        if self.exact or self.patterns:
            for t in self.pieces(tags):
                if t in found:
                    continue
                if t in self.exact or any(rx.fullmatch(t) for _, rx in self.patterns):
                    found.append(t)
                    if len(found) >= 6:
                        break
        if self.characters and self.names:
            found += [n for n in chars if n.lower() in self.names]
        return found


class Characters:
    """The Character Gallery's characters, read (never written) to recognise them in older images' prompts."""

    def __init__(self, path: Path | None):
        self.path = path
        self.mtime = None
        self.checked = 0.0
        self.key = None
        self.sigs: list[tuple[str, frozenset, frozenset]] = []  # (name, tags, loras)
        self.ids: dict[str, str] = {}  # lower-case name -> character id
        self.nsfw: frozenset = frozenset()  # lower-case names of characters marked NSFW
        self.lock = threading.Lock()

    def refresh(self, force: bool = False) -> bool:
        """Look for changes in characters.json (at most once a second). True when recognising would give other results."""
        if self.path is None:
            return False
        with self.lock:
            now = time.monotonic()
            if not force and now - self.checked < 1.0:
                return False
            self.checked = now
            try:
                mtime = os.stat(self.path).st_mtime
            except OSError:
                mtime = None
            if mtime == self.mtime:
                return False
            chars, nsfw = [], set()
            if mtime is not None:
                try:
                    data = json.loads(self.path.read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    return False  # being written right now: try again next time
                for c in data.get("characters") or []:
                    name = (c.get("name") or "").strip()
                    if c.get("deleted_at") or not name:
                        continue
                    tags, loras = prompt_signature(c.get("positive", ""))
                    _, extra = prompt_signature((c.get("settings") or {}).get("loras", ""))
                    chars.append((str(c.get("id", "")), name, tags, loras | extra))
                    if c.get("nsfw") is True:
                        nsfw.add(name.lower())
            self.mtime = mtime
            self.ids = {name.lower(): cid for cid, name, _, _ in chars}
            self.nsfw = frozenset(nsfw)
            key = (tuple((name, tags, loras) for _, name, tags, loras in chars), self.nsfw)
            if key == self.key:
                return False
            self.key = key
            self.sigs = [(name, tags, loras) for _, name, tags, loras in chars if len(tags) >= 3]
            return True

    def match(self, sig: tuple[frozenset, frozenset], limit: int = 3) -> list[str]:
        """Characters whose prompt is (almost) completely in this prompt: 80% of their tags and all their LoRAs."""
        tags, loras = sig
        if not tags:
            return []
        found = []
        for name, ctags, cloras in self.sigs:
            if not cloras <= loras:
                continue
            cover = len(ctags & tags) / len(ctags)
            if cover >= 0.8:
                found.append((cover, len(ctags), name, ctags))
        if not found:
            return []
        found.sort(key=lambda f: (-f[0], -f[1]))
        keep = []
        for f in found:
            if not any(f[3] <= k[3] for k in keep):  # a copy, or a smaller part of one already found
                keep.append(f)
        return [k[2] for k in keep[:limit]]


def read_image_meta(path: str) -> tuple[int, int, str | None]:
    from PIL import Image

    with Image.open(path) as im:
        w, h = im.size
        info = im.info or {}
        text = info.get("parameters")
        if not text and "exif" in info:
            try:
                import piexif
                import piexif.helper

                raw = piexif.load(info["exif"]).get("Exif", {}).get(piexif.ExifIFD.UserComment, b"")
                text = piexif.helper.UserComment.load(raw) or None
            except Exception:  # noqa: BLE001 - broken EXIF should not stop a scan
                text = None
        if not text and isinstance(info.get("comment"), (str, bytes)):
            c = info["comment"]
            text = c.decode("utf8", "ignore") if isinstance(c, bytes) else c
        return w, h, text


def detect_type(rel_parts: list[str], params: dict, has_meta: bool) -> str:
    for part in rel_parts:
        p = part.lower()
        if "grid" in p:
            return "grid"
        if "img2img" in p:
            return "img2img"
        if "txt2img" in p:
            return "txt2img"
        if "extras" in p or "upscale" in p:
            return "extras"
    if not has_meta:
        return "other"
    if "Init image hash" in params or ("Denoising strength" in params and not any(k.startswith("Hires") for k in params)):
        return "img2img"
    return "txt2img"


def fingerprint(path: str, size: int) -> str:
    h = hashlib.md5(usedforsecurity=False)
    with open(path, "rb") as f:
        h.update(f.read(65536))
    return f"{size}:{h.hexdigest()}"


# --------------------------------------------------------------------------- search


class Query:
    """Parses the search box: tag, other tag, -excluded, "exact tag", prefix:value, wild*card."""

    FIELDS = ("model", "lora", "sampler", "seed", "neg", "file", "character", "char")

    def __init__(self, text: str):
        self.tag_terms = []  # (term, exact, negated) — answered from the tag index
        self.include, self.exclude = [], []  # per-image checks for field: terms
        for raw in (text or "").split(","):
            term = raw.strip()
            if not term:
                continue
            negated = False
            if term.startswith("-") and len(term) > 1:
                negated, term = True, term[1:].strip()
            field = None
            m = re.match(r"^(\w+):(.+)$", term)
            if m and m.group(1).lower() in self.FIELDS:
                field, term = m.group(1).lower(), m.group(2).strip()
                if field == "char":
                    field = "character"
            exact = len(term) >= 2 and term[0] == '"' and term[-1] == '"'
            if exact:
                term = term[1:-1]
            if field in (None, "neg"):
                term = normalize_tag(term) if not exact else term.strip().lower().replace("_", " ")
            else:
                term = term.lower()
            if not term:
                continue
            if field is None:
                self.tag_terms.append((term, exact, negated))
            else:
                (self.exclude if negated else self.include).append(self._matcher(field, term, exact))

    @staticmethod
    def word_rx(term: str) -> re.Pattern:
        body = ".*?".join(re.escape(p) for p in term.split("*")) if "*" in term else re.escape(term)
        return re.compile(r"(?<![a-z0-9])" + body + r"(?![a-z0-9])")

    @staticmethod
    def prefix_rx(term: str) -> re.Pattern:
        return re.compile(r"(?<![a-z0-9])" + re.escape(term))

    def _matcher(self, field, term, exact=False):
        if field == "character":
            if exact:
                return lambda r: any(n.lower() == term for n in r["chars"])
            return lambda r: any(term in n.lower() for n in r["chars"])
        if field == "neg":
            rx = self.word_rx(term)
            return lambda r: rx.search(r["negtext"]) is not None
        if field == "lora":
            return lambda r: any(term in name.lower() for name in r["loras"])
        if field == "seed":
            return lambda r: r["seed"] == term
        if field == "file":
            return lambda r: term in r["name"].lower()
        key = {"model": "model", "sampler": "sampler"}[field]
        return lambda r: term in (r[key] or "").lower()

    def check(self, r: dict) -> bool:
        return all(m(r) for m in self.include) and not any(m(r) for m in self.exclude)


def orientation(r: dict) -> str:
    if not r["w"] or not r["h"]:
        return ""
    ratio = r["w"] / r["h"]
    return "square" if 0.95 <= ratio <= 1.05 else ("portrait" if ratio < 1 else "landscape")


# --------------------------------------------------------------------------- index


class Gallery:
    def __init__(self, root: Path, default_output: Path | None, characters_file: Path | None = None):
        self.root = root
        self.thumbs = root / "thumbs"
        self.thumbs.mkdir(parents=True, exist_ok=True)
        self.config_file = root / "config.json"
        self.default_output = default_output
        self.lock = threading.RLock()
        self.db = sqlite3.connect(str(root / "index.sqlite"), check_same_thread=False)
        self.db.execute(
            """CREATE TABLE IF NOT EXISTS images (
                id INTEGER PRIMARY KEY, path TEXT UNIQUE, folder TEXT, name TEXT, mtime REAL, size INTEGER,
                w INTEGER, h INTEGER, date TEXT, type TEXT, prompt TEXT, negative TEXT, params TEXT,
                model TEXT, sampler TEXT, seed TEXT, loras TEXT, fp TEXT, fav INTEGER DEFAULT 0, has_meta INTEGER)"""
        )
        self.db.commit()
        self.config = self._load_config()
        self.records: dict[int, dict] = {}
        self.by_path: dict[str, int] = {}
        self.tag_ids: dict[str, set[int]] = {}  # tag -> images that have it, so a search never has to look at every image
        self.version = 0  # goes up whenever images are added, changed or removed
        self._term_cache: dict = {}
        self._term_cache_version = -1
        self._results: OrderedDict = OrderedDict()  # recent searches, shared by the grid pages and the stats
        self.characters = Characters(characters_file if characters_file is not None else root.parent / "character_gallery" / "characters.json")
        self.characters.refresh(force=True)
        self.nsfw_rule = self._nsfw_rule()
        for row in self.db.execute("SELECT * FROM images"):
            self._remember(self._row_to_record(row))
        self.status = {"running": False, "phase": "", "done": 0, "total": 0, "added": 0, "removed": 0, "finished_at": None}
        self._scan_lock = threading.Lock()
        self._rescan_requested = False
        self._thumb_cv = threading.Condition()
        self._thumb_queue: deque[int] = deque()
        self._thumb_first: deque[int] = deque()  # images just shown in the grid jump the queue
        self._thumb_pending: set[int] = set()
        self.thumb_total = 0
        for i in range(THUMB_WORKERS):
            threading.Thread(target=self._thumb_worker, daemon=True, name=f"image-gallery-thumbs-{i}").start()

    # ---- config

    def _load_config(self) -> dict:
        if self.config_file.exists():
            try:
                cfg = json.loads(self.config_file.read_text(encoding="utf-8"))
                cfg.setdefault("folders", [])
                cfg.setdefault("asked_autodetect", False)
                cfg["nsfw"] = self._clean_nsfw(cfg.get("nsfw"))
                return cfg
            except ValueError:
                log.error("Image Gallery: config.json could not be read, starting with no folders")
        return {"folders": [], "asked_autodetect": False, "nsfw": self._clean_nsfw(None)}

    @staticmethod
    def _clean_nsfw(v) -> dict:
        v = v if isinstance(v, dict) else {}
        tags = nsfw_tag_list(v["tags"]) if "tags" in v else list(NSFW_DEFAULT_TAGS)
        return {"tags": tags, "characters": v.get("characters", True) is not False}

    def _nsfw_rule(self) -> NsfwRule:
        n = self.config["nsfw"]
        return NsfwRule(n["tags"], n["characters"], self.characters.nsfw)

    def _assign_nsfw(self, r: dict):
        r["nsfw"] = self.nsfw_rule.why(r["tags"], r["chars"])

    def set_nsfw(self, body: dict) -> dict:
        """Change the NSFW tag list or the link to the Character Gallery, and mark every image again."""
        n = dict(self.config["nsfw"])
        if "tags" in body:
            n["tags"] = nsfw_tag_list(body["tags"])
        if isinstance(body.get("characters"), bool):
            n["characters"] = body["characters"]
        with self.lock:
            self.config["nsfw"] = n
            self.save_config()
            self.nsfw_rule = self._nsfw_rule()
            for r in self.records.values():
                self._assign_nsfw(r)
            self._changed()
        return self.nsfw_info()

    def nsfw_info(self) -> dict:
        self.sync_characters()
        with self.lock:
            enabled = {f["id"] for f in self.config["folders"] if f.get("enabled", True)}
            count = sum(1 for r in self.records.values() if r["nsfw"] and r["folder"] in enabled)
            return {**self.config["nsfw"], "count": count, "characters_marked": len(self.characters.nsfw), "default_tags": NSFW_DEFAULT_TAGS}

    def save_config(self):
        tmp = self.config_file.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.config, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, self.config_file)

    def folder(self, fid: str) -> dict | None:
        return next((f for f in self.config["folders"] if f["id"] == fid), None)

    # ---- records

    COLS = ("id", "path", "folder", "name", "mtime", "size", "w", "h", "date", "type", "prompt", "negative", "params", "model", "sampler", "seed", "loras", "fp", "fav", "has_meta")

    def _row_to_record(self, row) -> dict:
        r = dict(zip(self.COLS, row))
        r["loras"] = json.loads(r["loras"] or "[]")
        return r

    def _remember(self, r: dict):
        """Add or replace an image in memory. Call with self.lock held (or before threads start)."""
        old = self.records.get(r["id"])
        if old is not None:
            self._unindex(old)
        tags = prompt_tags(r["prompt"])
        r["tags"] = tags
        r["tagset"] = set(tags)
        r["negtext"] = " | ".join(prompt_tags(r["negative"]))
        r["orient"] = orientation(r)
        self._assign_characters(r)
        self._assign_nsfw(r)
        self.records[r["id"]] = r
        self.by_path[r["path"]] = r["id"]
        for t in tags:
            self.tag_ids.setdefault(t, set()).add(r["id"])
        self._changed()

    def _assign_characters(self, r: dict):
        """Who is in the picture: the name saved in the image, else recognised from its prompt (the file is not changed)."""
        tagged = tagged_characters(r["params"])
        if tagged:
            r["chars"], r["chars_by"] = tagged, "image"
            return
        if not self.characters.sigs:
            r["chars"], r["chars_by"] = [], ""
            return
        if "sig" not in r:
            r["sig"] = prompt_signature(r["prompt"]) if r["prompt"] else (frozenset(), frozenset())
        r["chars"] = self.characters.match(r["sig"])
        r["chars_by"] = "prompt" if r["chars"] else ""

    def sync_characters(self):
        """Characters were added, renamed, changed or deleted in the Character Gallery: recognise them again."""
        if self.characters.refresh():
            with self.lock:
                self.nsfw_rule = self._nsfw_rule()
                for r in self.records.values():
                    self._assign_characters(r)
                    self._assign_nsfw(r)
                self._changed()

    def _unindex(self, r: dict):
        for t in r["tags"]:
            ids = self.tag_ids.get(t)
            if ids is not None:
                ids.discard(r["id"])
                if not ids:
                    del self.tag_ids[t]

    def _forget(self, rid: int):
        r = self.records.pop(rid, None)
        if r:
            self._unindex(r)
            self.by_path.pop(r["path"], None)
            for f in self.thumbs.glob(f"{rid}_*.webp"):
                f.unlink(missing_ok=True)
            self._changed()

    def _changed(self):
        self.version += 1
        self._results.clear()

    def snapshot(self) -> list[dict]:
        """A stable copy of the image list that a running scan can't change underneath you."""
        with self.lock:
            return list(self.records.values())

    def _build(self, path: str, folder: dict, st: os.stat_result) -> dict:
        try:
            w, h, text = read_image_meta(path)
        except Exception:  # noqa: BLE001 - unreadable files are listed without metadata
            w, h, text = 0, 0, None
        info = parse_infotext(text)
        p = info["p"]
        rel = Path(os.path.relpath(path, folder["path"])).parts[:-1]
        date = datetime.fromtimestamp(st.st_mtime)
        for part in reversed(rel):  # a dated folder wins when the file time is clearly off (copied files)
            m = DATE_DIR_RE.match(part)
            if m:
                folder_day = datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)), date.hour, date.minute)
                if abs((folder_day - date).days) > 1:
                    date = folder_day
                break
        return {
            "path": path,
            "folder": folder["id"],
            "name": os.path.basename(path),
            "mtime": st.st_mtime,
            "size": st.st_size,
            "w": w,
            "h": h,
            "date": date.strftime("%Y-%m-%d %H:%M"),
            "type": detect_type(list(rel), p, bool(text)),
            "prompt": info["prompt"],
            "negative": info["negative"],
            "params": info["params"],
            "model": p.get("Model", ""),
            "sampler": p.get("Sampler", ""),
            "seed": p.get("Seed", ""),
            "loras": lora_names(info["prompt"]),
            "fp": "",
            "fav": 0,
            "has_meta": 1 if text else 0,
        }

    def _write(self, r: dict) -> int:
        cols = [c for c in self.COLS if c != "id"]
        vals = [json.dumps(r["loras"]) if c == "loras" else r[c] for c in cols]
        if r.get("id"):
            self.db.execute(f"UPDATE images SET {', '.join(c + '=?' for c in cols)} WHERE id=?", [*vals, r["id"]])
            return r["id"]
        cur = self.db.execute(f"INSERT INTO images ({', '.join(cols)}) VALUES ({', '.join('?' * len(cols))})", vals)
        return cur.lastrowid

    # ---- scanning

    def request_scan(self):
        if self._scan_lock.locked():
            self._rescan_requested = True
            return False
        threading.Thread(target=self.scan, daemon=True, name="image-gallery-scan").start()
        return True

    def _walk(self, top: str, recursive: bool):
        stack = [top]
        while stack:
            d = stack.pop()
            try:
                with os.scandir(d) as it:
                    for e in it:
                        try:
                            if e.is_dir(follow_symlinks=False):
                                if recursive and not e.name.startswith("."):
                                    stack.append(e.path)
                            elif os.path.splitext(e.name)[1].lower() in IMAGE_EXTS:
                                yield e.path, e.stat()
                        except OSError:
                            continue
            except OSError:
                continue

    def scan(self):
        if not self._scan_lock.acquire(blocking=False):
            self._rescan_requested = True
            return
        try:
            while True:
                self._rescan_requested = False
                self._scan_once()
                if not self._rescan_requested:
                    break
        except Exception:
            log.exception("Image Gallery: scan failed")
        finally:
            self.status["running"] = False
            self.status["finished_at"] = time.time()
            self._scan_lock.release()

    def _scan_once(self):
        s = self.status
        s.update(running=True, phase="Looking for images", done=0, total=0, added=0, removed=0)
        found: dict[str, tuple[dict, os.stat_result, str]] = {}
        scanned_folders = set()
        for f in list(self.config["folders"]):
            if not f.get("enabled", True):
                continue
            if not os.path.isdir(f["path"]):
                f["online"] = False
                continue
            f["online"] = True
            scanned_folders.add(f["id"])
            for path, st in self._walk(f["path"], f.get("recursive", True)):
                found.setdefault(os.path.normcase(os.path.abspath(path)), (f, st, path))

        with self.lock:
            known = {os.path.normcase(os.path.abspath(r["path"])): rid for rid, r in self.records.items()}
        todo = []
        for key, (f, st, path) in found.items():
            rid = known.get(key)
            r = self.records.get(rid) if rid else None
            if r and r["mtime"] == st.st_mtime and r["size"] == st.st_size and r["folder"] == f["id"]:
                continue
            todo.append((path, f, st, rid))
        with self.lock:
            gone = [rid for key, rid in known.items() if key not in found and self.records.get(rid, {}).get("folder") in scanned_folders]
            gone += [rid for rid, r in self.records.items() if self.folder(r["folder"]) is None]

        s.update(phase="Reading new images", total=len(todo))
        gone_by_fp = {}
        with self.lock:
            for rid in gone:
                r = self.records.get(rid)
                if r and r.get("fp"):
                    gone_by_fp[r["fp"]] = r
        batch = 0
        for i, (path, f, st, rid) in enumerate(sorted(todo, key=lambda t: -t[2].st_mtime)):
            r = self._build(path, f, st)
            try:
                r["fp"] = fingerprint(path, st.st_size)
            except OSError:
                r["fp"] = ""
            with self.lock:
                old = self.records.get(rid) if rid else None
                if old:
                    r["id"], r["fav"] = rid, old["fav"]
                    for t in self.thumbs.glob(f"{rid}_*.webp"):
                        t.unlink(missing_ok=True)
                elif r["fp"] in gone_by_fp:  # same picture moved or renamed: keep its favourite
                    r["fav"] = gone_by_fp[r["fp"]]["fav"]
                r["id"] = self._write(r)
                self._remember(r)
                if not old:
                    s["added"] += 1
            s["done"] = i + 1
            batch += 1
            if batch >= 200:
                self.db.commit()
                batch = 0
        with self.lock:
            for rid in gone:
                if rid in self.records:
                    self.db.execute("DELETE FROM images WHERE id=?", (rid,))
                    self._forget(rid)
                    s["removed"] += 1
            self.db.commit()
        self.save_config()
        s["phase"] = ""
        self._queue_thumbs()

    # ---- thumbnails

    def thumb_path(self, r: dict) -> Path:
        return self.thumbs / f"{r['id']}_{int(r['mtime'])}.webp"

    def make_thumb(self, r: dict) -> Path | None:
        from PIL import Image

        out = self.thumb_path(r)
        if out.exists():
            self._thumb_pending.discard(r["id"])
            return out
        try:
            with Image.open(r["path"]) as im:
                im.draft("RGB", (THUMB_SIZE[0] * 2, THUMB_SIZE[1] * 2))  # JPEG: decode at a smaller size straight away
                im = im.convert("RGBA") if im.mode in ("P", "LA", "RGBA") else im.convert("RGB")
                im.thumbnail(THUMB_SIZE, reducing_gap=2.0)
                tmp = out.with_name(f"{out.stem}.{uuid.uuid4().hex[:6]}.tmp")
                im.save(tmp, "WEBP", quality=80, method=1)
                os.replace(tmp, out)
            return out
        except Exception:  # noqa: BLE001 - a broken image just has no thumbnail
            return None
        finally:
            self._thumb_pending.discard(r["id"])

    def _queue_thumbs(self):
        recs = self.snapshot()
        missing = [r for r in recs if not self.thumb_path(r).exists()]
        missing.sort(key=lambda r: r["date"], reverse=True)
        with self._thumb_cv:
            self._thumb_queue = deque(r["id"] for r in missing)
            self._thumb_pending = {r["id"] for r in missing}
            self.thumb_total = len(missing)
            self._thumb_cv.notify_all()

    def prioritize_thumbs(self, ids: list[int]):
        with self._thumb_cv:
            todo = [i for i in ids if i in self._thumb_pending]
            if todo:
                self._thumb_first.extendleft(reversed(todo))
                self._thumb_cv.notify_all()

    def thumb_progress(self) -> dict:
        pending = len(self._thumb_pending)
        return {"total": self.thumb_total, "done": max(0, self.thumb_total - pending), "pending": pending}

    def _thumb_worker(self):
        while True:
            with self._thumb_cv:
                while not self._thumb_first and not self._thumb_queue:
                    self._thumb_cv.wait()
                rid = (self._thumb_first or self._thumb_queue).popleft()
            if rid not in self._thumb_pending:
                continue
            r = self.records.get(rid)
            if r:
                self.make_thumb(r)
            else:
                self._thumb_pending.discard(rid)
            time.sleep(0.002)

    # ---- querying

    def _term_ids(self, term: str, exact: bool) -> set[int]:
        """Images whose prompt has this tag. Call with self.lock held."""
        if self._term_cache_version != self.version:
            self._term_cache, self._term_cache_version = {}, self.version
        key = (term, exact)
        hit = self._term_cache.get(key)
        if hit is not None:
            return hit
        if exact:
            ids = set(self.tag_ids.get(term, ()))
        else:
            rx = Query.word_rx(term)
            tags = [t for t in self.tag_ids if rx.search(t)]
            if not tags and "*" not in term:
                # nothing matches the whole word yet (you're probably still typing it): match the start of words instead
                rx = Query.prefix_rx(term)
                tags = [t for t in self.tag_ids if rx.search(t)]
            ids = set().union(*(self.tag_ids[t] for t in tags)) if tags else set()
        self._term_cache[key] = ids
        return ids

    def filtered(self, q: dict) -> list[dict]:
        self.sync_characters()
        key = tuple(sorted((k, v) for k, v in q.items() if k not in ("offset", "limit")))
        with self.lock:
            hit = self._results.get(key)
            if hit is not None:
                self._results.move_to_end(key)
                return hit
            query = Query(q.get("q", ""))
            candidates, excluded = None, set()
            for term, exact, negated in query.tag_terms:
                ids = self._term_ids(term, exact)
                if negated:
                    excluded |= ids
                else:
                    candidates = ids if candidates is None else candidates & ids
            if candidates is None:
                recs = list(self.records.values())
            else:
                recs = [self.records[i] for i in candidates if i in self.records]
            enabled = {f["id"] for f in self.config["folders"] if f.get("enabled", True)}
            version = self.version

        types = set(filter(None, (q.get("type") or "").split(",")))
        sources = set(filter(None, (q.get("source") or "").split(",")))
        date_from, date_to = q.get("from") or "", q.get("to") or ""
        fav = q.get("fav") in ("1", "true")
        model, lora, sampler = q.get("model") or "", q.get("lora") or "", q.get("sampler") or ""
        orient, meta = q.get("orient") or "", q.get("meta") or ""
        month = q.get("month") or ""
        character = (q.get("character") or "").lower()
        out = []
        for r in recs:
            if r["folder"] not in enabled or r["id"] in excluded:
                continue
            if types and r["type"] not in types:
                continue
            if sources and r["folder"] not in sources:
                continue
            day = r["date"][:10]
            if (date_from and day < date_from) or (date_to and day > date_to):
                continue
            if month and not r["date"].startswith(month):
                continue
            if fav and not r["fav"]:
                continue
            if model and r["model"] != model:
                continue
            if sampler and r["sampler"] != sampler:
                continue
            if lora and lora not in r["loras"]:
                continue
            if orient and r["orient"] != orient:
                continue
            if meta == "yes" and not r["has_meta"] or meta == "no" and r["has_meta"]:
                continue
            if character:
                if character == "*":
                    if not r["chars"]:
                        continue
                elif character == "-":
                    if r["chars"]:
                        continue
                elif not any(n.lower() == character for n in r["chars"]):
                    continue
            if not query.check(r):
                continue
            out.append(r)
        sort = q.get("sort") or "newest"
        if sort == "oldest":
            out.sort(key=lambda r: (r["date"], r["name"]))
        elif sort == "name":
            out.sort(key=lambda r: r["name"].lower())
        elif sort == "random":
            import random

            random.Random(q.get("seed") or 0).shuffle(out)
        else:
            out.sort(key=lambda r: (r["date"], r["name"]), reverse=True)
        with self.lock:
            if self.version == version:
                self._results[key] = out
                while len(self._results) > 12:
                    self._results.popitem(last=False)
        return out

    def stats_for(self, q: dict) -> dict:
        key = ("stats",) + tuple(sorted((k, v) for k, v in q.items() if k not in ("offset", "limit")))
        with self.lock:
            hit = self._results.get(key)
            version = self.version
        if hit is not None:
            return hit
        st = self.stats(self.filtered(q))
        with self.lock:
            if self.version == version:
                self._results[key] = st
        return st

    def forget_results(self):
        """Favourites or folder settings changed: cached searches are out of date."""
        with self.lock:
            self._results.clear()

    def shown_total(self) -> int:
        with self.lock:
            enabled = {f["id"] for f in self.config["folders"] if f.get("enabled", True)}
            return sum(1 for r in self.records.values() if r["folder"] in enabled)

    @staticmethod
    def brief(r: dict) -> dict:
        d = {k: r[k] for k in ("id", "name", "w", "h", "date", "type", "folder", "fav", "mtime")}
        if r["nsfw"]:
            d["nsfw"] = True
        return d

    def detail(self, r: dict) -> dict:
        d = {k: r[k] for k in ("id", "name", "path", "w", "h", "date", "type", "folder", "fav", "size", "prompt", "negative", "params", "model", "sampler", "seed", "loras", "has_meta", "mtime")}
        f = self.folder(r["folder"])
        d["source"] = f["label"] if f else ""
        d["settings"] = parse_infotext("x\n" + r["params"])["p"] if r["params"] else {}
        d["settings"].pop("Character", None)
        d["characters"] = [{"name": n, "id": self.characters.ids.get(n.lower())} for n in r["chars"]]
        d["characters_by"] = r["chars_by"]
        d["nsfw"] = r["nsfw"]
        return d

    def stats(self, recs: list[dict]) -> dict:
        by_type, by_source, by_month = Counter(), Counter(), Counter()
        tags, models, loras, samplers, orient = Counter(), Counter(), Counter(), Counter(), Counter()
        chars = Counter()
        with_char = 0
        for r in recs:
            if r["chars"]:
                with_char += 1
                chars.update(r["chars"])
            by_type[r["type"]] += 1
            by_source[r["folder"]] += 1
            by_month[r["date"][:7]] += 1
            tags.update(t for t in r["tags"] if not STATS_IGNORE.match(t))
            if r["model"]:
                models[r["model"]] += 1
            loras.update(r["loras"])
            if r["sampler"]:
                samplers[r["sampler"]] += 1
            if r["orient"]:
                orient[r["orient"]] += 1
        return {
            "total": len(recs),
            "types": dict(by_type),
            "sources": dict(by_source),
            "months": dict(sorted(by_month.items())),
            "tags": tags.most_common(20),
            "models": models.most_common(10),
            "loras": loras.most_common(10),
            "samplers": samplers.most_common(8),
            "orient": dict(orient),
            "characters": chars.most_common(12),
            "with_character": with_char,
        }

    def facets(self) -> dict:
        self.sync_characters()
        models, loras, samplers, chars = Counter(), Counter(), Counter(), Counter()
        with self.lock:
            for r in self.records.values():
                chars.update(r["chars"])
                if r["model"]:
                    models[r["model"]] += 1
                loras.update(r["loras"])
                if r["sampler"]:
                    samplers[r["sampler"]] += 1
        return {
            "models": models.most_common(),
            "loras": loras.most_common(),
            "samplers": samplers.most_common(),
            "characters": chars.most_common(),
        }

    def character_counts(self) -> Counter:
        c = Counter()
        with self.lock:
            for r in self.records.values():
                c.update(r["chars"])
        return c

    def tag_suggestions(self, prefix: str, limit: int = 12) -> list:
        self.sync_characters()
        m = re.match(r"^\s*(?:character|char):\s*\"?(.*)$", prefix, re.IGNORECASE)
        if m:  # character:yu -> the characters whose name contains "yu"
            want = m.group(1).strip().lower()
            found = [(n, k) for n, k in self.character_counts().items() if want in n.lower()]
            found.sort(key=lambda kv: (not kv[0].lower().startswith(want), -kv[1], kv[0].lower()))
            return [(f'character:"{n}"', k) for n, k in found[:limit]]
        prefix = normalize_tag(prefix)
        if not prefix:
            return []
        rx = Query.prefix_rx(prefix)
        with self.lock:
            counts = [(t, len(ids)) for t, ids in self.tag_ids.items() if rx.search(t)]
        ranked = sorted(counts, key=lambda kv: (not kv[0].startswith(prefix), -kv[1], kv[0]))[:limit]
        # typing a character's name also offers the character
        named = [(f'character:"{n}"', k) for n, k in self.character_counts().items() if rx.search(n.lower())]
        named.sort(key=lambda kv: -kv[1])
        return (named[:3] + ranked)[:limit]

    # ---- folders

    def autodetect(self) -> list[dict]:
        """Find Forge / A1111 output folders: this install's own, plus other installs next to it."""
        candidates = []
        if self.default_output:
            candidates.append(self.default_output)
            install = self.default_output.parent
            for pat in ("*/output", "*/outputs", "*/webui/outputs", "*/webui/output", "*/*/webui/outputs", "*/*/outputs", "*/*/output"):
                candidates += sorted(install.parent.glob(pat))
        known = {os.path.normcase(os.path.abspath(f["path"])) for f in self.config["folders"]}
        out, seen = [], set()
        markers = ("txt2img-images", "img2img-images", "extras-images", "txt2img-grids")
        for c in candidates:
            key = os.path.normcase(os.path.abspath(c))
            if key in seen or not c.is_dir():
                continue
            seen.add(key)
            try:
                subs = {p.name.lower() for p in c.iterdir() if p.is_dir()}
            except OSError:
                continue
            if not any(m in subs for m in markers):
                continue
            is_this = self.default_output and key == os.path.normcase(os.path.abspath(self.default_output))
            label = "Forge Neo" if is_this else self._guess_label(c)
            out.append({"path": str(c), "label": label, "added": key in known})
        return out

    @staticmethod
    def _guess_label(path: Path) -> str:
        s = str(path).lower()
        if "forge" in s and "neo" in s:
            return "Forge Neo (other)"
        if "forge" in s:
            return "Old Forge"
        if "stable-diffusion-webui" in s or "a1111" in s:
            return "A1111"
        return path.parent.name or path.name

    def add_folder(self, path: str, label: str) -> dict:
        path = os.path.abspath(os.path.expanduser(path.strip().strip('"')))
        if not os.path.isdir(path):
            raise ValueError("That folder doesn't exist.")
        key = os.path.normcase(path)
        if any(os.path.normcase(os.path.abspath(f["path"])) == key for f in self.config["folders"]):
            raise ValueError("That folder is already added.")
        f = {"id": "f_" + uuid.uuid4().hex[:8], "path": path, "label": label.strip() or Path(path).name, "enabled": True, "recursive": True, "online": True}
        self.config["folders"].append(f)
        self.save_config()
        return f

    def counts_by_folder(self) -> dict:
        c = Counter()
        with self.lock:
            for r in self.records.values():
                c[r["folder"]] += 1
        return dict(c)


# --------------------------------------------------------------------------- api


def open_in_explorer(path: str):
    if sys.platform.startswith("win"):
        subprocess.Popen(f'explorer /select,"{os.path.normpath(path)}"')
    elif sys.platform == "darwin":
        subprocess.Popen(["open", "-R", path])
    else:
        subprocess.Popen(["xdg-open", os.path.dirname(path)])


def create_router(g: Gallery):
    from fastapi import APIRouter, Body, HTTPException, Request
    from fastapi.responses import FileResponse

    r = APIRouter(prefix=API)

    def rec(rid: int) -> dict:
        x = g.records.get(rid)
        if x is None:
            raise HTTPException(404, "Image not found")
        return x

    @r.get("/state")
    def state():
        counts = g.counts_by_folder()
        folders = [{**f, "count": counts.get(f["id"], 0)} for f in g.config["folders"]]
        return {
            "folders": folders,
            "status": g.status,
            "thumbs": g.thumb_progress(),
            "total": g.shown_total(),
            "asked_autodetect": g.config.get("asked_autodetect", False),
            "nsfw": g.nsfw_info(),
            "data_dir": str(g.root),
        }

    @r.post("/scan")
    def scan():
        started = g.request_scan()
        return {"started": started, "status": g.status}

    @r.get("/images")
    def images(request: Request, offset: int = 0, limit: int = 120):
        q = dict(request.query_params)
        recs = g.filtered(q)
        limit = max(1, min(limit, 500))
        page = recs[offset : offset + limit]
        g.prioritize_thumbs([x["id"] for x in page])
        return {"total": len(recs), "all": g.shown_total(), "items": [g.brief(x) for x in page]}

    @r.get("/stats")
    def stats(request: Request):
        return g.stats_for(dict(request.query_params))

    @r.get("/facets")
    def facets():
        return g.facets()

    @r.get("/tags")
    def tags(prefix: str = ""):
        return {"tags": g.tag_suggestions(prefix)}

    @r.get("/image/{rid}")
    def image(rid: int):
        return g.detail(rec(rid))

    @r.get("/file/{rid}")
    def file(rid: int):
        x = rec(rid)
        if not os.path.exists(x["path"]):
            raise HTTPException(404, "File is gone")
        return FileResponse(x["path"], headers={"Cache-Control": "no-cache"})

    @r.get("/thumb/{rid}")
    def thumb(rid: int):
        x = rec(rid)
        p = g.make_thumb(x)
        if p is None:
            raise HTTPException(404, "No thumbnail")
        return FileResponse(p, headers={"Cache-Control": "max-age=86400"})

    @r.post("/image/{rid}/fav")
    def fav(rid: int, body: dict = Body(default={})):  # noqa: B008
        x = rec(rid)
        with g.lock:
            x["fav"] = 1 if body.get("fav", not x["fav"]) else 0
            g.db.execute("UPDATE images SET fav=? WHERE id=?", (x["fav"], rid))
            g.db.commit()
        g.forget_results()
        return {"fav": x["fav"]}

    @r.post("/image/{rid}/reveal")
    def reveal(rid: int):
        x = rec(rid)
        try:
            open_in_explorer(x["path"])
        except OSError as e:
            raise HTTPException(500, str(e)) from e
        return {"ok": True}

    @r.get("/folders/detect")
    def detect():
        g.config["asked_autodetect"] = True
        g.save_config()
        return {"found": g.autodetect()}

    @r.post("/folders")
    def add_folder(body: dict = Body(...)):  # noqa: B008
        try:
            f = g.add_folder(str(body.get("path", "")), str(body.get("label", "")))
        except ValueError as e:
            raise HTTPException(400, str(e)) from e
        g.request_scan()
        return f

    @r.get("/nsfw")
    def nsfw():
        return g.nsfw_info()

    @r.put("/nsfw")
    def set_nsfw(body: dict = Body(...)):  # noqa: B008
        return g.set_nsfw(body)

    @r.put("/folders/{fid}")
    def update_folder(fid: str, body: dict = Body(...)):  # noqa: B008
        f = g.folder(fid)
        if f is None:
            raise HTTPException(404, "Folder not found")
        rescan = False
        if isinstance(body.get("label"), str):
            f["label"] = body["label"].strip() or f["label"]
        for k in ("enabled", "recursive"):
            if isinstance(body.get(k), bool) and body[k] != f.get(k, True):
                f[k] = body[k]
                rescan = True
        g.save_config()
        g.forget_results()
        if rescan:
            g.request_scan()
        return f

    @r.delete("/folders/{fid}")
    def remove_folder(fid: str):
        f = g.folder(fid)
        if f is None:
            raise HTTPException(404, "Folder not found")
        g.config["folders"].remove(f)
        g.save_config()
        with g.lock:
            for rid in [rid for rid, x in g.records.items() if x["folder"] == fid]:
                g.db.execute("DELETE FROM images WHERE id=?", (rid,))
                g._forget(rid)
            g.db.commit()
        return {"ok": True}

    return r


# --------------------------------------------------------------------------- webui hooks

_gallery: Gallery | None = None


def get_gallery() -> Gallery:
    global _gallery
    if _gallery is None:
        try:
            from modules.paths import data_path
            from modules.paths_internal import default_output_dir

            root, out = Path(data_path) / "image_gallery", Path(default_output_dir)
            chars = Path(data_path) / "character_gallery" / "characters.json"
        except Exception:  # noqa: BLE001 - outside the webui (tests)
            root, out = EXT_DIR.parent.parent / "image_gallery", None
            chars = None
        _gallery = Gallery(root, out, chars)
    return _gallery


def on_app_started(_demo, app):
    if getattr(app, "_image_gallery_routes", False):
        return
    g = get_gallery()
    app.include_router(create_router(g))
    app._image_gallery_routes = True
    log.info("Image Gallery: %d images indexed, data in %s", len(g.records), g.root)
    g.request_scan()


def on_ui_tabs():
    import gradio as gr

    with gr.Blocks(analytics_enabled=False) as ui:
        gr.HTML('<div id="ig-root"><div class="ig-boot">Loading your images…</div></div>', elem_id="ig-host")
    return [(ui, "Gallery", "image_gallery")]


try:
    from modules import script_callbacks

    script_callbacks.on_app_started(on_app_started)
    script_callbacks.on_ui_tabs(on_ui_tabs)
except ImportError:
    pass
