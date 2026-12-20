// Image Gallery for Forge Neo
(() => {
    "use strict";

    const ROOT_URL = (() => {
        try {
            const r = window.gradio_config && window.gradio_config.root;
            return r ? String(r).replace(/\/$/, "") : "";
        } catch (e) {
            return "";
        }
    })();
    const API = ROOT_URL + "/image-gallery/api";
    const CG_API = ROOT_URL + "/character-gallery/api";
    const PAGE = 150;
    const SIZES = { S: 130, M: 180, L: 250 };
    const TYPE_LABEL = { txt2img: "txt2img", img2img: "img2img", extras: "Extras (upscaled)", grid: "Grids", other: "Other" };
    const TYPE_COLOR = { txt2img: "#257de0", img2img: "#f47230", extras: "#00b894", grid: "#f2a600", other: "#8a8a8a" };
    const PALETTE = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
    const ORIENT_LABEL = { portrait: "Portrait", landscape: "Landscape", square: "Square" };
    const SKIP_SEND = new Set(["Model", "Model hash", "Clip skip", "Version", "Lora hashes", "TI hashes", "Hashes", "Init image hash"]);

    const ICON = {
        search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
        star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
        folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
        chart: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
        filter: '<svg viewBox="0 0 24 24"><path d="M4 5h16l-6 7v6l-4 2v-8z"/></svg>',
        x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
        copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
        send: '<svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6"/></svg>',
        left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
        right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
        refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
        user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
        check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
        help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/></svg>',
        plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
        open: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
        eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
        eyeoff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.1 6.1A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 4-.8"/></svg>',
        gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    };

    const S = {
        q: "",
        type: "",
        source: "",
        datePreset: "",
        from: "",
        to: "",
        month: "",
        fav: false,
        model: "",
        lora: "",
        sampler: "",
        orient: "",
        meta: "",
        character: "", // a name, "*" for any character, "-" for none
        sort: pref("ig.sort", "newest"),
        seed: 1,
        size: pref("ig.size", "M"),
        statsOpen: pref("ig.stats", "1") === "1",
        moreOpen: false,
        sendSettings: pref("ig.sendSettings", "1") === "1",
        switchModel: pref("ig.switchModel", "1") === "1",
        blurNsfw: pref("ig.blurNsfw", "0") === "1",
        nsfw: { tags: [], characters: true, count: 0, characters_marked: 0, default_tags: [] },
        folders: [],
        facets: { models: [], loras: [], samplers: [], characters: [] },
        total: 0,
        all: 0,
        items: [],
        loading: false,
        done: false,
        gen: 0,
        status: null,
        thumbs: null,
        ctrl: null,
    };
    let root, el = {};
    let viewer = null;

    // ------------------------------------------------------------------ helpers

    function pref(key, fallback, value) {
        try {
            if (value !== undefined) localStorage.setItem(key, value);
            const v = localStorage.getItem(key);
            return v === null ? fallback : v;
        } catch (e) {
            return value !== undefined ? value : fallback;
        }
    }

    function h(tag, attrs, ...kids) {
        const node = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs || {})) {
            if (v === undefined || v === null || v === false) continue;
            if (k === "class") node.className = v;
            else if (k === "icon") node.innerHTML = ICON[v];
            else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
            else if (k === "value") node.value = v;
            else node.setAttribute(k, v === true ? "" : v);
        }
        for (const kid of kids.flat()) {
            if (kid === null || kid === undefined || kid === false) continue;
            node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
        }
        return node;
    }

    const ic = (name) => h("span", { class: "ig-ic", icon: name });
    const iconBtn = (icon, title, onclick, cls = "") => h("button", { type: "button", class: "ig-icon-btn " + cls, title, "aria-label": title, icon, onclick });
    const fmt = (n) => Number(n || 0).toLocaleString();
    const app = () => (typeof gradioApp === "function" ? gradioApp() : document);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    async function api(path, opts = {}, base = API) {
        const init = { method: opts.method || "GET", headers: {}, signal: opts.signal };
        if (opts.body !== undefined) {
            init.headers["Content-Type"] = "application/json";
            init.body = JSON.stringify(opts.body);
        }
        const res = await fetch(base + path, init);
        if (!res.ok) {
            let msg = res.statusText;
            try {
                msg = (await res.json()).detail || msg;
            } catch (e) {}
            throw new Error(msg);
        }
        return res.json();
    }

    function debounce(fn, ms) {
        let t;
        return (...a) => {
            clearTimeout(t);
            t = setTimeout(() => fn(...a), ms);
        };
    }

    function toast(msg, ms = 3200) {
        [...el.toasts.children].forEach((o) => { if (o.textContent === msg) o.remove(); });
        const t = h("div", { class: "ig-toast", role: "status" }, msg);
        el.toasts.append(t);
        setTimeout(() => t.classList.add("ig-out"), ms);
        setTimeout(() => t.remove(), ms + 300);
    }

    async function copyText(text, label) {
        if (!text) return toast(`${label} is empty`);
        try {
            if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
            else {
                const ta = h("textarea", { style: "position:fixed;left:-9999px;top:0" });
                ta.value = text;
                document.body.append(ta);
                ta.select();
                document.execCommand("copy");
                ta.remove();
            }
            toast(`${label} copied`);
        } catch (e) {
            toast(`Couldn't copy: ${e.message}`);
        }
    }

    function isoDay(d) {
        const p = (n) => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    }

    function monthLabel(ym, short) {
        const [y, m] = ym.split("-").map(Number);
        return new Date(y, m - 1, 1).toLocaleDateString(undefined, short ? { month: "short" } : { month: "long", year: "numeric" });
    }

    function folderLabel(id) {
        const f = S.folders.find((x) => x.id === id);
        return f ? f.label : "Removed folder";
    }

    function folderColor(id) {
        const i = S.folders.findIndex((x) => x.id === id);
        return PALETTE[(i < 0 ? 7 : i) % PALETTE.length];
    }

    // ------------------------------------------------------------------ query

    function params(extra = {}) {
        const p = new URLSearchParams();
        const add = (k, v) => { if (v !== "" && v !== false && v != null) p.set(k, v === true ? "1" : v); };
        add("q", S.q);
        add("type", S.type);
        add("source", S.source);
        add("from", S.from);
        add("to", S.to);
        add("month", S.month);
        add("fav", S.fav);
        add("model", S.model);
        add("lora", S.lora);
        add("sampler", S.sampler);
        add("orient", S.orient);
        add("meta", S.meta);
        add("character", S.character);
        add("sort", S.sort);
        if (S.sort === "random") add("seed", S.seed);
        for (const [k, v] of Object.entries(extra)) add(k, v);
        return p.toString();
    }

    // New search or filter: ask for the first page, keep the old images (faded) until it arrives,
    // then swap them in one go. A newer search cancels the one still on its way.
    async function refresh(keepScroll) {
        const gen = ++S.gen;
        if (S.ctrl) S.ctrl.abort();
        const ctrl = (S.ctrl = new AbortController());
        S.done = false;
        S.loading = true;
        renderChips();
        el.grid.classList.add("ig-stale");
        if (!S.folders.length) {
            S.loading = false;
            el.grid.replaceChildren();
            el.grid.classList.remove("ig-stale");
            renderEmpty();
            return;
        }
        try {
            const res = await api(`/images?${params({ offset: 0, limit: PAGE })}`, { signal: ctrl.signal });
            if (gen !== S.gen) return;
            S.total = res.total;
            S.all = res.all;
            S.items = res.items;
            S.done = S.items.length >= res.total || res.items.length === 0;
            S.loading = false;
            const frag = document.createDocumentFragment();
            res.items.forEach((it, i) => frag.append(tile(it, i)));
            el.grid.replaceChildren(frag);
            el.grid.classList.remove("ig-stale");
            if (!keepScroll && el.grid.getBoundingClientRect().top < 0) el.grid.scrollIntoView({ block: "start" });
            renderCount();
            renderEmpty();
        } catch (e) {
            if (e.name !== "AbortError" && gen === S.gen) {
                el.grid.classList.remove("ig-stale");
                toast(`Couldn't load images: ${e.message}`);
            }
            return;
        } finally {
            if (gen === S.gen) S.loading = false;
        }
        if (S.statsOpen) loadStats();
        fillScreen(gen);
    }

    // next page, when you scroll near the end
    async function loadMore(gen = S.gen) {
        if (S.loading || S.done || !S.folders.length) return;
        S.loading = true;
        try {
            const res = await api(`/images?${params({ offset: S.items.length, limit: PAGE })}`, { signal: S.ctrl ? S.ctrl.signal : undefined });
            if (gen !== S.gen) return;
            S.total = res.total;
            S.all = res.all;
            const start = S.items.length;
            S.items.push(...res.items);
            S.done = S.items.length >= res.total || res.items.length === 0;
            const frag = document.createDocumentFragment();
            res.items.forEach((it, i) => frag.append(tile(it, start + i)));
            el.grid.append(frag);
            renderCount();
        } catch (e) {
            if (e.name !== "AbortError") toast(`Couldn't load images: ${e.message}`);
            return;
        } finally {
            if (gen === S.gen) S.loading = false;
        }
        fillScreen(gen);
    }

    function fillScreen(gen) {
        if (gen !== S.gen || S.done) return;
        const r = el.sentinel.getBoundingClientRect();
        if (r.top < window.innerHeight + 600 && el.sentinel.offsetParent) loadMore(gen);
    }

    // search while typing: short enough to feel instant, long enough to skip in-between keystrokes when typing fast
    const refreshSoon = debounce(() => refresh(), 60);

    // ------------------------------------------------------------------ layout

    function build() {
        root.innerHTML = "";

        // search
        el.search = h("input", { type: "search", class: "ig-input ig-search", placeholder: "Search tags: fox, forest, -night", autocomplete: "off", spellcheck: "false", "aria-label": "Search tags" });
        el.search.value = S.q;
        el.suggest = h("div", { class: "ig-suggest", hidden: true, role: "listbox" });
        el.help = h("div", { class: "ig-help", hidden: true },
            h("strong", {}, "Search tips"),
            h("table", {},
                ...[
                    ["fox, forest", "both tags"],
                    ["fox, -night", "fox, but not night"],
                    ['"black hair"', "exactly this tag"],
                    ["blue*", "tags starting with blue"],
                    ["model:pony", "checkpoint name contains pony"],
                    ["lora:detail", "uses a LoRA with detail in its name"],
                    ["sampler:euler", "sampler"],
                    ["seed:12345", "exact seed"],
                    ["neg:lowres", "in the negative prompt"],
                    ["character:mira", "images of a character from the Characters tab"],
                    ["file:00123", "file name contains"],
                ].map(([a, b]) => h("tr", {}, h("td", {}, h("code", {}, a)), h("td", {}, b))),
            ),
            h("div", { class: "ig-muted" }, "Commas separate terms, like in a prompt. Weights and brackets are ignored, so (fox:1.2) counts as fox."),
        );
        const helpBtn = iconBtn("help", "Search tips", () => { el.help.hidden = !el.help.hidden; }, "ig-help-btn");
        const searchWrap = h("div", { class: "ig-search-wrap" }, h("span", { class: "ig-search-ic", icon: "search" }), el.search, helpBtn, el.suggest, el.help);
        setupSearch();

        // filters
        el.type = select("Type", [["", "All types"], ...Object.entries(TYPE_LABEL)], S.type, (v) => { S.type = v; refresh(); });
        el.source = select("Source", [["", "All sources"]], S.source, (v) => { S.source = v; refresh(); });
        el.character = select("Character", [["", "Any character"]], S.character, (v) => { S.character = v; refresh(); });
        el.character.hidden = true;
        el.date = select("Date", [["", "Any date"], ["today", "Today"], ["7d", "Last 7 days"], ["30d", "Last 30 days"], ["year", "This year"], ["custom", "Custom range…"]], S.datePreset, setDatePreset);
        el.from = h("input", { type: "date", class: "ig-input ig-date", "aria-label": "From", onchange: (e) => { S.from = e.target.value; refresh(); } });
        el.to = h("input", { type: "date", class: "ig-input ig-date", "aria-label": "To", onchange: (e) => { S.to = e.target.value; refresh(); } });
        el.custom = h("div", { class: "ig-custom-dates", hidden: true }, el.from, h("span", { class: "ig-muted" }, "to"), el.to);
        el.favBtn = h("button", { type: "button", class: "ig-btn ig-fav-btn", title: "Show favourites only", onclick: () => { S.fav = !S.fav; el.favBtn.classList.toggle("ig-on", S.fav); refresh(); } }, ic("star"), "Favourites");
        el.moreBtn = h("button", { type: "button", class: "ig-btn", onclick: toggleMore }, ic("filter"), "More filters");
        el.sort = select("Sort", [["newest", "Newest first"], ["oldest", "Oldest first"], ["name", "File name"], ["random", "Random"]], S.sort, (v) => { S.sort = pref("ig.sort", "newest", v); S.seed = Math.floor(Math.random() * 1e9); refresh(); });
        const sizes = h("div", { class: "ig-seg", role: "group", "aria-label": "Thumbnail size" },
            Object.keys(SIZES).map((k) => h("button", {
                type: "button", class: "ig-seg-btn" + (S.size === k ? " ig-on" : ""), title: `Thumbnail size ${k}`,
                onclick: (e) => { S.size = pref("ig.size", "M", k); sizes.querySelectorAll(".ig-seg-btn").forEach((b) => b.classList.toggle("ig-on", b === e.currentTarget)); applySize(); },
            }, k)));
        el.statsBtn = h("button", { type: "button", class: "ig-btn" + (S.statsOpen ? " ig-on" : ""), onclick: toggleStats }, ic("chart"), "Stats");
        const foldersBtn = h("button", { type: "button", class: "ig-btn", onclick: openFolders }, ic("folder"), "Folders");
        el.nsfwBtn = h("button", { type: "button", class: "ig-btn ig-split-main" + (S.blurNsfw ? " ig-on" : ""), "aria-pressed": String(S.blurNsfw), title: "Blur images whose prompt has one of your NSFW tags (hover to peek)", onclick: toggleBlurNsfw }, ic("eyeoff"), "Blur NSFW");
        const nsfwGroup = h("div", { class: "ig-split" }, el.nsfwBtn,
            h("button", { type: "button", class: "ig-btn ig-split-side", title: "NSFW tags: which images get blurred", "aria-label": "NSFW settings", onclick: openNsfw }, ic("gear")));

        el.more = h("div", { class: "ig-more", hidden: true });
        el.chips = h("div", { class: "ig-chips" });
        el.count = h("div", { class: "ig-count" });
        el.scan = h("div", { class: "ig-scan" });
        el.grid = h("div", { class: "ig-grid" });
        el.sentinel = h("div", { class: "ig-sentinel" });
        el.empty = h("div", { class: "ig-empty-wrap" });
        el.gridWrap = h("div", { class: "ig-grid-wrap" }, el.empty, el.grid, el.sentinel);
        el.stats = h("aside", { class: "ig-stats", hidden: !S.statsOpen });
        el.toasts = h("div", { class: "ig-toasts" });
        el.overlay = h("div", { class: "ig-overlay", hidden: true });

        root.append(
            h("div", { class: "ig-toolbar" }, searchWrap, el.type, el.source, el.character, el.date, el.custom, el.favBtn, el.moreBtn, h("div", { class: "ig-spacer" }), el.sort, sizes, nsfwGroup, el.statsBtn, foldersBtn),
            el.more,
            h("div", { class: "ig-infobar" }, el.count, el.chips, h("div", { class: "ig-spacer" }), el.scan),
            h("div", { class: "ig-main" }, el.gridWrap, el.stats),
            el.overlay,
            el.toasts,
        );
        applySize();
        root.classList.toggle("ig-blur-nsfw", S.blurNsfw);
        new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) loadMore(); }, { rootMargin: "600px" }).observe(el.sentinel);
        document.addEventListener("click", (e) => {
            if (!searchWrap.contains(e.target)) { el.suggest.hidden = true; el.help.hidden = true; }
        });
    }

    function select(label, options, value, onchange) {
        const s = h("select", { class: "ig-input ig-select", title: label, "aria-label": label, onchange: (e) => onchange(e.target.value) });
        setOptions(s, options, value);
        return s;
    }

    function setOptions(s, options, value) {
        s.innerHTML = "";
        options.forEach(([v, l]) => s.append(h("option", { value: v }, l)));
        s.value = value;
        if (s.value !== value) s.value = options.length ? options[0][0] : "";
    }

    function applySize() {
        root.style.setProperty("--ig-tile", SIZES[S.size] + "px");
    }

    function setDatePreset(v) {
        S.datePreset = v;
        S.month = "";
        const today = new Date();
        const back = (days) => { const d = new Date(); d.setDate(d.getDate() - days); return isoDay(d); };
        el.custom.hidden = v !== "custom";
        if (v === "today") [S.from, S.to] = [isoDay(today), isoDay(today)];
        else if (v === "7d") [S.from, S.to] = [back(6), isoDay(today)];
        else if (v === "30d") [S.from, S.to] = [back(29), isoDay(today)];
        else if (v === "year") [S.from, S.to] = [`${today.getFullYear()}-01-01`, isoDay(today)];
        else if (v === "custom") [S.from, S.to] = [el.from.value, el.to.value];
        else [S.from, S.to] = ["", ""];
        refresh();
    }

    function toggleStats() {
        S.statsOpen = !S.statsOpen;
        pref("ig.stats", "1", S.statsOpen ? "1" : "0");
        el.stats.hidden = !S.statsOpen;
        el.statsBtn.classList.toggle("ig-on", S.statsOpen);
        if (S.statsOpen) loadStats();
    }

    function toggleMore() {
        S.moreOpen = !S.moreOpen;
        el.more.hidden = !S.moreOpen;
        el.moreBtn.classList.toggle("ig-on", S.moreOpen);
        if (S.moreOpen) renderMore();
    }

    function renderMore() {
        const f = S.facets;
        const withCount = (list) => list.map(([n, c]) => [n, `${n} (${fmt(c)})`]);
        el.more.innerHTML = "";
        el.more.append(
            labeled("Checkpoint", select("Checkpoint", [["", "Any checkpoint"], ...withCount(f.models)], S.model, (v) => { S.model = v; refresh(); })),
            labeled("LoRA", select("LoRA", [["", "Any LoRA"], ...withCount(f.loras)], S.lora, (v) => { S.lora = v; refresh(); })),
            labeled("Sampler", select("Sampler", [["", "Any sampler"], ...withCount(f.samplers)], S.sampler, (v) => { S.sampler = v; refresh(); })),
            labeled("Shape", select("Shape", [["", "Any shape"], ["portrait", "Portrait"], ["landscape", "Landscape"], ["square", "Square"]], S.orient, (v) => { S.orient = v; refresh(); })),
            labeled("Prompt data", select("Prompt data", [["", "With or without"], ["yes", "Has prompt data"], ["no", "No prompt data"]], S.meta, (v) => { S.meta = v; refresh(); })),
        );
    }

    const labeled = (label, control) => h("label", { class: "ig-labeled" }, h("span", {}, label), control);

    function renderSources() {
        const opts = [["", "All sources"], ...S.folders.map((f) => [f.id, f.enabled === false ? `${f.label} (hidden)` : `${f.label} (${fmt(f.count)})`])];
        setOptions(el.source, opts, S.source);
    }

    // the Character filter shows once any image has a character in it
    function renderCharacters() {
        const list = S.facets.characters || [];
        el.character.hidden = !list.length && !S.character;
        const opts = [["", "Any character"], ["*", "With a character"], ["-", "No character"], ...list.map(([n, c]) => [n, `${n} (${fmt(c)})`])];
        if (S.character && !["*", "-"].includes(S.character) && !list.some(([n]) => n === S.character)) opts.push([S.character, S.character]);
        setOptions(el.character, opts, S.character);
    }

    async function loadFacets() {
        try {
            const f = await api("/facets");
            const changed = JSON.stringify(f.characters) !== JSON.stringify(S.facets.characters);
            S.facets = f;
            renderCharacters();
            if (S.moreOpen) renderMore();
            return changed;
        } catch (e) {
            return false;
        }
    }

    const characterLabel = (v) => (v === "*" ? "With a character" : v === "-" ? "No character" : `Character: ${v}`);

    function renderCount() {
        el.count.textContent = !S.folders.length ? "" : S.total === S.all ? `${fmt(S.all)} images` : `Showing ${fmt(S.total)} of ${fmt(S.all)}`;
    }

    function renderChips() {
        el.chips.innerHTML = "";
        const chips = [];
        const chip = (text, clear) => chips.push(h("button", { type: "button", class: "ig-chip", title: "Remove this filter", onclick: () => { clear(); syncControls(); refresh(); } }, text, ic("x")));
        if (S.type) chip(`Type: ${TYPE_LABEL[S.type]}`, () => (S.type = ""));
        if (S.source) chip(`Source: ${folderLabel(S.source)}`, () => (S.source = ""));
        if (S.month) chip(`Month: ${monthLabel(S.month)}`, () => (S.month = ""));
        else if (S.from || S.to) chip(`Date: ${S.from || "…"} – ${S.to || "…"}`, () => { S.from = S.to = S.datePreset = ""; });
        if (S.fav) chip("Favourites", () => (S.fav = false));
        if (S.model) chip(`Checkpoint: ${S.model}`, () => (S.model = ""));
        if (S.lora) chip(`LoRA: ${S.lora}`, () => (S.lora = ""));
        if (S.sampler) chip(`Sampler: ${S.sampler}`, () => (S.sampler = ""));
        if (S.orient) chip(ORIENT_LABEL[S.orient], () => (S.orient = ""));
        if (S.meta) chip(S.meta === "yes" ? "Has prompt data" : "No prompt data", () => (S.meta = ""));
        if (S.character) chip(characterLabel(S.character), () => (S.character = ""));
        if (chips.length > 1 || (chips.length && S.q)) {
            chips.push(h("button", { type: "button", class: "ig-chip ig-chip-clear", onclick: clearAll }, "Clear all"));
        }
        el.chips.append(...chips);
    }

    function clearAll() {
        Object.assign(S, { q: "", type: "", source: "", datePreset: "", from: "", to: "", month: "", fav: false, model: "", lora: "", sampler: "", orient: "", meta: "", character: "" });
        el.search.value = "";
        syncControls();
        refresh();
    }

    function syncControls() {
        el.type.value = S.type;
        el.source.value = S.source;
        renderCharacters();
        el.date.value = S.datePreset;
        el.custom.hidden = S.datePreset !== "custom";
        el.favBtn.classList.toggle("ig-on", S.fav);
        if (S.moreOpen) renderMore();
    }

    function tile(it, index) {
        const img = h("img", { alt: "", loading: "lazy", draggable: "false", decoding: "async" });
        const t = h("button", { type: "button", class: "ig-tile" + (it.nsfw ? " ig-nsfw" : ""), "data-id": it.id, title: `${it.name}\n${it.date}`, onclick: () => openViewer(index) },
            img,
            it.nsfw ? h("span", { class: "ig-nsfw-badge" }, "NSFW") : null,
            h("span", { class: "ig-badge", style: `--c:${TYPE_COLOR[it.type]}` }, it.type === "extras" ? "extras" : it.type),
            it.fav ? h("span", { class: "ig-tile-fav", icon: "star" }) : null,
        );
        img.onload = () => t.classList.add("ig-ready");
        img.onerror = () => t.classList.add("ig-ready", "ig-noimg");
        img.src = `${API}/thumb/${it.id}?v=${Math.floor(it.mtime)}`;
        if (img.complete && img.naturalWidth) t.classList.add("ig-ready");
        return t;
    }

    function renderEmpty() {
        el.empty.innerHTML = "";
        if (!S.folders.length) {
            el.empty.append(welcome());
            return;
        }
        if (S.items.length || S.loading) return;
        if (S.status && S.status.running && !S.all) {
            el.empty.append(h("div", { class: "ig-empty" }, h("strong", {}, "Reading your images…"), h("span", {}, "They show up here as soon as the first scan is done.")));
            return;
        }
        el.empty.append(h("div", { class: "ig-empty" }, h("strong", {}, "No images match"), h("span", {}, "Try fewer search terms or remove a filter."),
            h("button", { type: "button", class: "ig-btn", onclick: clearAll }, "Clear search and filters")));
    }

    // ------------------------------------------------------------------ search box + suggestions

    function currentTerm() {
        const v = el.search.value;
        const start = v.lastIndexOf(",") + 1;
        let term = v.slice(start).trimStart();
        const neg = term.startsWith("-");
        if (neg) term = term.slice(1);
        return { start, term: term.replace(/^"/, ""), neg };
    }

    function setupSearch() {
        let active = -1;
        let items = [];
        const fetchSuggest = debounce(async () => {
            const { term } = currentTerm();
            const charTerm = /^(character|char):/i.test(term);
            if (term.length < 2 || (term.includes(":") && !charTerm)) { el.suggest.hidden = true; return; }
            try {
                const res = await api(`/tags?prefix=${encodeURIComponent(term)}`);
                items = res.tags;
                active = -1;
                renderSuggest();
            } catch (e) {}
        }, 120);
        const renderSuggest = () => {
            el.suggest.innerHTML = "";
            if (!items.length || document.activeElement !== el.search) { el.suggest.hidden = true; return; }
            items.forEach(([tag, n], i) => el.suggest.append(
                h("div", { class: "ig-sg" + (i === active ? " ig-on" : ""), role: "option", onmousedown: (e) => { e.preventDefault(); accept(tag); } }, h("span", {}, tag), h("span", { class: "ig-sg-n" }, fmt(n))),
            ));
            el.suggest.hidden = false;
        };
        const accept = (tag) => {
            const { start, neg } = currentTerm();
            const before = el.search.value.slice(0, start);
            el.search.value = (before ? before.replace(/\s*$/, " ") : "") + (neg ? "-" : "") + tag + ", ";
            el.suggest.hidden = true;
            items = [];
            S.q = el.search.value;
            refresh();
            el.search.focus();
        };
        el.search.addEventListener("input", () => {
            S.q = el.search.value;
            refreshSoon();
            fetchSuggest();
        });
        el.search.addEventListener("keydown", (e) => {
            if (el.suggest.hidden || !items.length) {
                if (e.key === "Escape" && el.search.value) { el.search.value = ""; S.q = ""; refresh(); }
                return;
            }
            if (e.key === "ArrowDown") { e.preventDefault(); active = (active + 1) % items.length; renderSuggest(); }
            else if (e.key === "ArrowUp") { e.preventDefault(); active = (active - 1 + items.length) % items.length; renderSuggest(); }
            else if ((e.key === "Enter" || e.key === "Tab") && active >= 0) { e.preventDefault(); accept(items[active][0]); }
            else if (e.key === "Tab" && items.length) { e.preventDefault(); accept(items[0][0]); }
            else if (e.key === "Escape") { e.preventDefault(); el.suggest.hidden = true; }
        });
        el.search.addEventListener("blur", () => setTimeout(() => (el.suggest.hidden = true), 120));
    }

    function addSearchTerm(term, exclude) {
        const parts = el.search.value.split(",").map((x) => x.trim()).filter(Boolean);
        const t = (exclude ? "-" : "") + term;
        if (!parts.some((p) => p.toLowerCase() === t.toLowerCase())) parts.push(t);
        el.search.value = parts.join(", ");
        S.q = el.search.value;
    }

    // ------------------------------------------------------------------ stats

    const loadStats = debounce(async () => {
        el.stats.hidden = !S.statsOpen || !S.folders.length;
        if (el.stats.hidden) { el.stats.innerHTML = ""; return; }
        const gen = S.gen;
        try {
            const st = await api(`/stats?${params()}`);
            if (gen === S.gen) renderStats(st);
        } catch (e) {}
    }, 350);

    function renderStats(st) {
        el.stats.innerHTML = "";
        const section = (title, ...kids) => h("section", { class: "ig-st-sec" }, h("div", { class: "ig-st-title" }, title), ...kids);
        el.stats.append(
            h("div", { class: "ig-st-total" }, h("div", { class: "ig-st-big" }, fmt(st.total)), h("div", { class: "ig-muted" }, st.total === S.all ? "images in total" : `of ${fmt(S.all)} images match`)),
        );
        if (!st.total) return;
        const typeData = Object.entries(st.types).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, label: TYPE_LABEL[k] || k, value: v, color: TYPE_COLOR[k] || "#888" }));
        const srcData = Object.entries(st.sources).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, label: folderLabel(k), value: v, color: folderColor(k) }));
        el.stats.append(
            h("div", { class: "ig-st-pair" },
                section("Type", donut(typeData, (d) => { S.type = S.type === d.key ? "" : d.key; syncControls(); refresh(); })),
                section("Source", donut(srcData, (d) => { S.source = S.source === d.key ? "" : d.key; syncControls(); refresh(); })),
            ),
        );
        if (st.characters && st.characters.length) {
            el.stats.append(section("Characters",
                hBars(st.characters.slice(0, 8), (name) => { S.character = S.character === name ? "" : name; syncControls(); refresh(); }, "Show this character's images"),
                h("div", { class: "ig-muted ig-st-note" }, `${fmt(st.with_character)} of ${fmt(st.total)} images have a character`)));
        }
        const months = Object.entries(st.months);
        if (months.length) el.stats.append(section("Images per month", monthBars(months)));
        const or = ["portrait", "landscape", "square"].filter((k) => st.orient[k]).map((k, i) => ({ key: k, label: ORIENT_LABEL[k], value: st.orient[k], color: PALETTE[i + 4] }));
        if (or.length) el.stats.append(section("Shape", stackBar(or, (d) => { S.orient = S.orient === d.key ? "" : d.key; refresh(); })));
        if (st.tags.length) el.stats.append(section("Top tags", hBars(st.tags.slice(0, 12), (name) => { addSearchTerm(name); refresh(); }, "Click to search, Shift+click to exclude", (name) => { addSearchTerm(name, true); refresh(); })));
        if (st.models.length) el.stats.append(section("Checkpoints", hBars(st.models.slice(0, 6), (name) => { S.model = name; syncControls(); refresh(); })));
        if (st.loras.length) el.stats.append(section("LoRAs", hBars(st.loras.slice(0, 6), (name) => { S.lora = name; syncControls(); refresh(); })));
        if (st.samplers.length) el.stats.append(section("Samplers", hBars(st.samplers.slice(0, 5), (name) => { S.sampler = name; syncControls(); refresh(); })));
    }

    function donut(data, onclick) {
        const total = data.reduce((a, d) => a + d.value, 0) || 1;
        const NS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 100 100");
        svg.setAttribute("class", "ig-donut");
        const r = 38, C = 2 * Math.PI * r;
        let off = 0;
        data.forEach((d) => {
            const len = (d.value / total) * C;
            const c = document.createElementNS(NS, "circle");
            c.setAttribute("cx", "50");
            c.setAttribute("cy", "50");
            c.setAttribute("r", String(r));
            c.setAttribute("fill", "none");
            c.setAttribute("stroke", d.color);
            c.setAttribute("stroke-width", "16");
            const gap = data.length > 1 ? Math.min(1.2, len / 3) : 0;
            c.setAttribute("stroke-dasharray", `${Math.max(len - gap, 0.01)} ${C}`);
            c.setAttribute("stroke-dashoffset", String(-off));
            c.setAttribute("transform", "rotate(-90 50 50)");
            c.setAttribute("class", "ig-slice");
            const title = document.createElementNS(NS, "title");
            title.textContent = `${d.label}: ${fmt(d.value)} (${Math.round((d.value / total) * 100)}%)`;
            c.append(title);
            c.addEventListener("click", () => onclick(d));
            svg.append(c);
            off += len;
        });
        const legend = h("div", { class: "ig-legend" }, data.map((d) =>
            h("button", { type: "button", class: "ig-leg", onclick: () => onclick(d), title: `Filter by ${d.label}` },
                h("span", { class: "ig-sw", style: `background:${d.color}` }), h("span", { class: "ig-leg-l" }, d.label), h("span", { class: "ig-leg-n" }, `${Math.round((d.value / total) * 100)}%`))));
        return h("div", { class: "ig-donut-wrap" }, svg, legend);
    }

    function monthBars(months) {
        const shown = months.slice(-18);
        const max = Math.max(...shown.map((m) => m[1]));
        const wrap = h("div", { class: "ig-months" });
        shown.forEach(([ym, n], i) => {
            // label the first bar and every January with the year, the rest stay quiet (hover shows the month)
            const showLabel = i === 0 || ym.endsWith("-01");
            const active = S.month === ym;
            wrap.append(h("button", {
                type: "button", class: "ig-mbar" + (active ? " ig-on" : ""), title: `${monthLabel(ym)}: ${fmt(n)} images`,
                onclick: () => { S.month = S.month === ym ? "" : ym; S.from = S.to = S.datePreset = ""; syncControls(); refresh(); },
            }, h("span", { class: "ig-mbar-fill", style: `height:${Math.max(3, (n / max) * 100)}%` }), h("span", { class: "ig-mbar-l" }, showLabel ? `${monthLabel(ym, true).slice(0, 3)} ${ym.slice(2, 4)}` : "")));
        });
        const note = months.length > shown.length ? h("div", { class: "ig-muted ig-small" }, `Last 18 of ${months.length} months`) : null;
        return h("div", {}, wrap, note);
    }

    function stackBar(data, onclick) {
        const total = data.reduce((a, d) => a + d.value, 0) || 1;
        return h("div", {},
            h("div", { class: "ig-stack" }, data.map((d) => h("button", { type: "button", class: "ig-stack-seg", style: `flex:${d.value};background:${d.color}`, title: `${d.label}: ${fmt(d.value)}`, onclick: () => onclick(d) }))),
            h("div", { class: "ig-legend ig-legend-row" }, data.map((d) => h("button", { type: "button", class: "ig-leg", onclick: () => onclick(d) },
                h("span", { class: "ig-sw", style: `background:${d.color}` }), h("span", { class: "ig-leg-l" }, d.label), h("span", { class: "ig-leg-n" }, `${Math.round((d.value / total) * 100)}%`)))));
    }

    function hBars(list, onclick, title, onshift) {
        const max = Math.max(...list.map((x) => x[1]));
        return h("div", { class: "ig-hbars" }, list.map(([name, n]) =>
            h("button", {
                type: "button", class: "ig-hbar", title: title || `Filter by ${name}`,
                onclick: (e) => (e.shiftKey && onshift ? onshift(name) : onclick(name)),
            }, h("span", { class: "ig-hbar-fill", style: `width:${(n / max) * 100}%` }), h("span", { class: "ig-hbar-l" }, name), h("span", { class: "ig-hbar-n" }, fmt(n)))));
    }

    // ------------------------------------------------------------------ folders

    function welcome() {
        const box = h("div", { class: "ig-welcome" },
            h("div", { class: "ig-welcome-title" }, "Show your images"),
            h("p", {}, "Pick the folders where Forge saves your images. They're only read, never changed or moved."),
        );
        const found = h("div", { class: "ig-found" });
        const findBtn = h("button", { type: "button", class: "ig-btn ig-primary", onclick: async () => {
            findBtn.disabled = true;
            await detectInto(found, true);
            findBtn.disabled = false;
        } }, ic("search"), "Find my Forge folders");
        box.append(findBtn, found, h("div", { class: "ig-or" }, "or add a folder yourself"), addFolderForm());
        if (!S.asked) findBtn.click();
        return box;
    }

    async function detectInto(container, offerAll) {
        container.innerHTML = "";
        try {
            const res = await api("/folders/detect");
            S.asked = true;
            if (!res.found.length) {
                container.append(h("p", { class: "ig-muted" }, "No Forge output folders found next to this install. Add one below."));
                return;
            }
            const fresh = res.found.filter((f) => !f.added);
            container.append(h("div", { class: "ig-found-title" }, `Found ${res.found.length} folder${res.found.length > 1 ? "s" : ""}`));
            res.found.forEach((f) => {
                const btn = h("button", { type: "button", class: "ig-btn ig-small", disabled: f.added, onclick: async () => { await addFolder(f.path, f.label); btn.textContent = "Added"; btn.disabled = true; } }, f.added ? "Added" : "Add");
                container.append(h("div", { class: "ig-found-row" }, h("div", {}, h("strong", {}, f.label), h("div", { class: "ig-path" }, f.path)), btn));
            });
            if (offerAll && fresh.length > 1) {
                container.append(h("button", { type: "button", class: "ig-btn ig-primary", onclick: async () => { for (const f of fresh) await addFolder(f.path, f.label, true); await loadState(true); } }, `Add all ${fresh.length}`));
            }
        } catch (e) {
            container.append(h("p", { class: "ig-error" }, `Couldn't look for folders: ${e.message}`));
        }
    }

    function addFolderForm() {
        const path = h("input", { type: "text", class: "ig-input", placeholder: "C:\\path\\to\\outputs", spellcheck: "false", "aria-label": "Folder path" });
        const label = h("input", { type: "text", class: "ig-input ig-label-input", placeholder: "Name, e.g. Old Forge", "aria-label": "Folder name" });
        const go = async () => {
            if (!path.value.trim()) return toast("Paste a folder path first");
            if (await addFolder(path.value, label.value)) { path.value = ""; label.value = ""; }
        };
        path.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
        return h("div", { class: "ig-add-row" }, path, label, h("button", { type: "button", class: "ig-btn", onclick: go }, ic("plus"), "Add folder"));
    }

    async function addFolder(path, label, quiet) {
        try {
            await api("/folders", { method: "POST", body: { path, label } });
            if (!quiet) { toast("Folder added. Reading its images…"); await loadState(true); }
            return true;
        } catch (e) {
            toast(e.message);
            return false;
        }
    }

    // ------------------------------------------------------------------ NSFW blur

    function nsfwActive() {
        return S.nsfw.tags.length > 0 || (S.nsfw.characters && S.nsfw.characters_marked > 0);
    }

    function toggleBlurNsfw() {
        S.blurNsfw = !S.blurNsfw;
        pref("ig.blurNsfw", "0", S.blurNsfw ? "1" : "0");
        root.classList.toggle("ig-blur-nsfw", S.blurNsfw);
        el.nsfwBtn.classList.toggle("ig-on", S.blurNsfw);
        el.nsfwBtn.setAttribute("aria-pressed", String(S.blurNsfw));
        if (viewer && S.items[viewer.index]) viewer.stage.classList.toggle("ig-veiled", !!(S.blurNsfw && S.items[viewer.index].nsfw));
        if (S.blurNsfw && !nsfwActive()) {
            toast("Add some NSFW tags first");
            openNsfw();
        } else if (S.blurNsfw) {
            toast(S.nsfw.count ? `${fmt(S.nsfw.count)} NSFW ${S.nsfw.count === 1 ? "image" : "images"} blurred` : "No image matches your NSFW tags yet");
        }
    }

    function openNsfw() {
        const n = S.nsfw;
        const area = h("textarea", { class: "ig-input ig-nsfw-tags", rows: 5, spellcheck: "false", "aria-label": "NSFW tags", placeholder: "nude, topless, nipples, …" });
        area.value = n.tags.join(", ");
        const status = h("div", { class: "ig-nsfw-status" });
        const showStatus = (saving) => {
            status.innerHTML = "";
            if (saving) return status.append(h("span", { class: "ig-muted" }, "Saving…"));
            const parts = [`${fmt(S.nsfw.count)} ${S.nsfw.count === 1 ? "image counts" : "images count"} as NSFW`];
            status.append(h("strong", {}, parts[0]), h("span", { class: "ig-muted" }, S.blurNsfw ? " · blurred now" : " · turn on Blur NSFW to blur them"));
        };
        let timer = null, sent = area.value;
        const save = async (body) => {
            clearTimeout(timer);
            timer = null;
            if (!body) {
                if (area.value === sent) return;
                sent = area.value;
                body = { tags: area.value };
            }
            showStatus(true);
            try {
                S.nsfw = await api("/nsfw", { method: "PUT", body });
                if (document.activeElement !== area) area.value = S.nsfw.tags.join(", ");
                sent = area.value;
                showStatus(false);
                refresh(true);
            } catch (e) {
                status.textContent = e.message;
            }
        };
        area.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => save(), 700); });
        area.addEventListener("change", () => save());
        area.addEventListener("blur", () => { area.value = S.nsfw.tags.join(", "); sent = area.value; });
        S.beforeClose = () => { if (timer) save(); };

        const blurToggle = h("button", { type: "button", class: "ig-toggle" + (S.blurNsfw ? " ig-on" : ""), onclick: () => {
            toggleBlurNsfw();
            blurToggle.classList.toggle("ig-on", S.blurNsfw);
            showStatus(false);
        } }, h("span", { class: "ig-box", icon: "check" }), "Blur NSFW images");
        const charToggle = h("button", { type: "button", class: "ig-toggle" + (n.characters ? " ig-on" : ""), onclick: async () => {
            const v = !S.nsfw.characters;
            charToggle.classList.toggle("ig-on", v);
            await save({ characters: v });
        } }, h("span", { class: "ig-box", icon: "check" }), "Also blur characters marked NSFW in the Characters tab");
        const marked = S.nsfw.characters_marked;
        const panel = h("div", { class: "ig-panel ig-nsfw-panel", role: "dialog", "aria-modal": "true", "aria-label": "Blur NSFW" },
            h("div", { class: "ig-panel-head" }, h("div", { class: "ig-panel-title" }, "Blur NSFW"), h("div", { class: "ig-spacer" }), iconBtn("x", "Close (Esc)", closeOverlay)),
            h("div", { class: "ig-panel-body" },
                blurToggle,
                h("div", { class: "ig-sec-title" }, "NSFW tags"),
                area,
                h("p", { class: "ig-muted ig-small" },
                    "Comma separated, like a prompt. An image counts as NSFW when its positive prompt has one of these as a whole tag: ",
                    h("code", {}, "nude"), " finds nude but not nude female. Add ", h("code", {}, "*"), " for \"anything\": ", h("code", {}, "nude*"),
                    " also finds nude female. Weights, brackets and underscores don't matter. The negative prompt is ignored."),
                h("div", { class: "ig-nsfw-row" },
                    status,
                    h("div", { class: "ig-spacer" }),
                    h("button", { type: "button", class: "ig-btn ig-small", title: S.nsfw.default_tags.join(", "), onclick: () => { area.value = S.nsfw.default_tags.join(", "); save(); } }, "Starter list")),
                h("div", { class: "ig-sec-title" }, "Characters"),
                charToggle,
                h("p", { class: "ig-muted ig-small" }, marked
                    ? `${marked} ${marked === 1 ? "character is" : "characters are"} marked NSFW in the Characters tab. Their images count as NSFW too, also when the prompt has none of the tags above.`
                    : "In the Characters tab, tick NSFW on a character (or right-click it) and its images count as NSFW here too."),
            ),
        );
        showStatus(false);
        showOverlay(panel, "ig-panel-wrap");
        setTimeout(() => area.focus(), 0);
    }

    function openFolders() {
        const list = h("div", { class: "ig-folder-list" });
        const found = h("div", { class: "ig-found" });
        const renderList = () => {
            list.innerHTML = "";
            if (!S.folders.length) list.append(h("p", { class: "ig-muted" }, "No folders yet."));
            S.folders.forEach((f) => {
                const label = h("input", { type: "text", class: "ig-input ig-label-input", value: f.label, "aria-label": "Folder name" });
                label.addEventListener("change", async () => { await api(`/folders/${f.id}`, { method: "PUT", body: { label: label.value } }); await loadState(false); });
                const tog = (text, key, title) => {
                    const b = h("button", { type: "button", class: "ig-toggle" + (f[key] !== false ? " ig-on" : ""), title, onclick: async () => {
                        f[key] = f[key] === false;
                        b.classList.toggle("ig-on", f[key]);
                        await api(`/folders/${f.id}`, { method: "PUT", body: { [key]: f[key] } });
                        await loadState(true);
                    } }, h("span", { class: "ig-box", icon: "check" }), text);
                    return b;
                };
                list.append(h("div", { class: "ig-folder" },
                    h("span", { class: "ig-sw ig-sw-lg", style: `background:${folderColor(f.id)}` }),
                    h("div", { class: "ig-folder-main" },
                        h("div", { class: "ig-folder-top" }, label, h("span", { class: "ig-muted" }, `${fmt(f.count)} images`), f.online === false ? h("span", { class: "ig-warn" }, "Folder not found") : null),
                        h("div", { class: "ig-path" }, f.path),
                        h("div", { class: "ig-folder-tools" },
                            tog("Show in gallery", "enabled", "Hide this folder's images without removing it"),
                            tog("Include subfolders", "recursive", "Also read images in folders inside this one"),
                            h("div", { class: "ig-spacer" }),
                            h("button", { type: "button", class: "ig-btn ig-small", onclick: () => copyText(f.path, "Folder path") }, ic("copy"), "Copy path"),
                            h("button", { type: "button", class: "ig-btn ig-small ig-danger", onclick: async () => {
                                if (!window.confirm(`Remove "${f.label}" from the gallery? Your image files stay where they are.`)) return;
                                await api(`/folders/${f.id}`, { method: "DELETE" });
                                await loadState(true);
                                renderList();
                            } }, "Remove"),
                        ),
                    ),
                ));
            });
        };
        renderList();
        S.renderFolderList = renderList;
        const panel = h("div", { class: "ig-panel", role: "dialog", "aria-modal": "true", "aria-label": "Folders" },
            h("div", { class: "ig-panel-head" }, h("div", { class: "ig-panel-title" }, "Folders"), h("div", { class: "ig-spacer" }),
                h("button", { type: "button", class: "ig-btn ig-small", onclick: () => { api("/scan", { method: "POST" }); pollStatus(); toast("Checking folders for new images"); } }, ic("refresh"), "Rescan now"),
                iconBtn("x", "Close (Esc)", closeOverlay)),
            h("div", { class: "ig-panel-body" },
                list,
                h("div", { class: "ig-sec-title" }, "Add a folder"),
                addFolderForm(),
                h("div", { class: "ig-detect-row" }, h("button", { type: "button", class: "ig-btn ig-small", onclick: () => detectInto(found, false) }, ic("search"), "Find Forge folders"), h("span", { class: "ig-muted" }, "Looks in this Forge install and in installs next to it")),
                found,
                h("p", { class: "ig-muted ig-small" }, `The index and thumbnails are kept in ${S.dataDir}. Your images are only read.`),
            ),
        );
        showOverlay(panel, "ig-panel-wrap");
    }

    // ------------------------------------------------------------------ overlay + viewer

    function showOverlay(content, cls) {
        el.overlay.className = "ig-overlay " + (cls || "");
        el.overlay.innerHTML = "";
        el.overlay.append(content);
        el.overlay.hidden = false;
        el.overlay.onclick = (e) => { if (e.target === el.overlay) closeOverlay(); };
    }

    function closeOverlay() {
        if (S.beforeClose) { const f = S.beforeClose; S.beforeClose = null; f(); }
        el.overlay.hidden = true;
        el.overlay.innerHTML = "";
        viewer = null;
        S.renderFolderList = null;
    }

    async function openViewer(index) {
        viewer = { index };
        const img = h("img", { class: "ig-v-img", alt: "", draggable: "false" });
        const reveal = h("button", { type: "button", class: "ig-btn ig-v-reveal", onclick: (e) => { e.stopPropagation(); stage.classList.remove("ig-veiled"); } }, ic("eye"), "Show image");
        const stage = h("div", { class: "ig-v-stage" }, img, reveal);
        img.addEventListener("click", () => {
            if (stage.classList.contains("ig-veiled")) stage.classList.remove("ig-veiled");
            else stage.classList.toggle("ig-zoom");
        });
        const counter = h("span", { class: "ig-v-counter" });
        const info = h("div", { class: "ig-v-info" });
        const box = h("div", { class: "ig-viewer", role: "dialog", "aria-modal": "true", "aria-label": "Image" },
            h("div", { class: "ig-v-left" },
                h("div", { class: "ig-v-top" }, counter, h("span", { class: "ig-muted ig-small" }, "Click the image to zoom · ← → to browse · F favourite · Esc close")),
                stage,
                h("button", { type: "button", class: "ig-v-nav ig-v-prev", "aria-label": "Previous image", icon: "left", onclick: () => step(-1) }),
                h("button", { type: "button", class: "ig-v-nav ig-v-next", "aria-label": "Next image", icon: "right", onclick: () => step(1) }),
            ),
            info,
        );
        Object.assign(viewer, { img, stage, counter, info });
        showOverlay(box, "ig-viewer-wrap");
        await showImage(index);
    }

    async function step(d) {
        if (!viewer) return;
        let i = viewer.index + d;
        if (i < 0) return;
        if (i >= S.items.length) {
            if (S.done) return;
            await loadMore();
            if (i >= S.items.length) return;
        }
        await showImage(i);
    }

    async function showImage(index) {
        const it = S.items[index];
        if (!it || !viewer) return;
        viewer.index = index;
        viewer.stage.classList.remove("ig-zoom");
        viewer.stage.classList.toggle("ig-veiled", !!(S.blurNsfw && it.nsfw)); // every NSFW image starts blurred again
        viewer.img.src = `${API}/file/${it.id}?v=${Math.floor(it.mtime)}`;
        viewer.counter.textContent = `${fmt(index + 1)} / ${fmt(S.total)}`;
        let d;
        try {
            d = await api(`/image/${it.id}`);
        } catch (e) {
            viewer.info.innerHTML = "";
            viewer.info.append(h("p", { class: "ig-error" }, e.message));
            return;
        }
        if (!viewer || viewer.index !== index) return;
        viewer.detail = d;
        renderInfo(d);
        // warm up the neighbours
        [index + 1, index - 1].forEach((j) => { const n = S.items[j]; if (n) new Image().src = `${API}/file/${n.id}?v=${Math.floor(n.mtime)}`; });
    }

    function renderInfo(d) {
        const box = viewer.info;
        box.innerHTML = "";
        const favBtn = h("button", { type: "button", class: "ig-btn ig-small" + (d.fav ? " ig-on" : ""), onclick: () => toggleFav(d, favBtn) }, ic("star"), d.fav ? "Favourite" : "Add to favourites");
        const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
        box.append(
            h("div", { class: "ig-v-name", title: d.path }, d.name),
            h("div", { class: "ig-v-meta" },
                h("span", { class: "ig-badge ig-badge-inline", style: `--c:${TYPE_COLOR[d.type]}` }, TYPE_LABEL[d.type] || d.type),
                h("span", {}, d.source), h("span", {}, d.date), h("span", {}, `${d.w}×${d.h}`), h("span", {}, kb(d.size))),
            h("div", { class: "ig-v-actions" },
                favBtn,
                h("button", { type: "button", class: "ig-btn ig-small", title: "Show the file in Explorer", onclick: () => api(`/image/${d.id}/reveal`, { method: "POST" }).catch((e) => toast(e.message)) }, ic("open"), "Open folder"),
                window.characterGallery || hasCharacterApi ? h("button", { type: "button", class: "ig-btn ig-small", title: "Start a new character card from this image, its prompts and settings", onclick: () => makeCharacter(d) }, ic("user"), "Make a character") : null,
            ),
        );
        if (d.nsfw && d.nsfw.length) {
            box.append(h("div", { class: "ig-v-nsfw", title: "Change the list with the gear next to Blur NSFW" },
                h("span", { icon: "eyeoff" }), h("span", {}, "Counts as NSFW: "), h("span", { class: "ig-v-nsfw-why" }, d.nsfw.join(", "))));
        }
        if (!d.has_meta) {
            box.append(h("p", { class: "ig-muted ig-v-nometa" }, "This image has no prompt data. Upscaled images from Extras often don't."));
            return;
        }
        const block = (title, text, cls) => h("div", { class: "ig-v-block " + (cls || "") },
            h("div", { class: "ig-v-label" }, h("span", {}, title), h("button", { type: "button", class: "ig-btn ig-xs", onclick: () => copyText(text, title) }, ic("copy"), "Copy")),
            h("div", { class: "ig-v-text" }, text || "—"));
        if (d.characters && d.characters.length) {
            const canOpen = !!window.characterGallery;
            box.append(h("div", { class: "ig-v-block" },
                h("div", { class: "ig-v-label" }, h("span", {}, d.characters.length > 1 ? "Characters" : "Character"),
                    h("span", { class: "ig-muted ig-small" }, d.characters_by === "image" ? "saved in the image" : "recognised from the prompt")),
                h("div", { class: "ig-v-tags" }, d.characters.map((c) => h("span", { class: "ig-v-char" },
                    h("button", { type: "button", class: "ig-tag ig-tag-char", title: `Show all images of ${c.name}`, onclick: () => { closeOverlay(); S.character = c.name; syncControls(); refresh(); } }, ic("user"), c.name),
                    c.id && canOpen ? h("button", { type: "button", class: "ig-btn ig-xs", title: `Open ${c.name} in the Characters tab`, onclick: () => openCharacter(c.id) }, "Open card") : null)))));
        }
        box.append(block("Prompt", d.prompt, "ig-pos"));
        if (d.negative) box.append(block("Negative prompt", d.negative, "ig-neg"));
        if (d.loras.length) {
            box.append(h("div", { class: "ig-v-block" }, h("div", { class: "ig-v-label" }, h("span", {}, "LoRAs")),
                h("div", { class: "ig-v-tags" }, d.loras.map((n) => h("button", { type: "button", class: "ig-tag", title: "Show images with this LoRA", onclick: () => { closeOverlay(); S.lora = n; syncControls(); refresh(); } }, n)))));
        }
        const settings = Object.entries(d.settings).filter(([k]) => !["Model hash", "Version", "Lora hashes", "TI hashes", "Hashes", "Init image hash"].includes(k));
        if (settings.length) {
            box.append(h("div", { class: "ig-v-block" }, h("div", { class: "ig-v-label" }, h("span", {}, "Settings")),
                h("table", { class: "ig-v-table" }, settings.map(([k, v]) => h("tr", {}, h("td", {}, k), h("td", {}, v))))));
        }
        const tags = promptTags(d.prompt);
        if (tags.length) {
            box.append(h("div", { class: "ig-v-block" }, h("div", { class: "ig-v-label" }, h("span", {}, "Tags"), h("span", { class: "ig-muted ig-small" }, "click to search, Shift+click to exclude")),
                h("div", { class: "ig-v-tags" }, tags.map((t) => h("button", { type: "button", class: "ig-tag", onclick: (e) => { closeOverlay(); addSearchTerm(t, e.shiftKey); refresh(); } }, t)))));
        }
        const settingsToggle = h("button", { type: "button", class: "ig-toggle" + (S.sendSettings ? " ig-on" : ""), title: "Also send sampler, steps, CFG, seed, size and other settings", onclick: () => {
            S.sendSettings = !S.sendSettings; pref("ig.sendSettings", "1", S.sendSettings ? "1" : "0"); settingsToggle.classList.toggle("ig-on", S.sendSettings);
        } }, h("span", { class: "ig-box", icon: "check" }), "Include settings");
        const modelToggle = h("button", { type: "button", class: "ig-toggle" + (S.switchModel ? " ig-on" : ""), title: "When settings are sent, also switch to this image's checkpoint", onclick: () => {
            S.switchModel = !S.switchModel; pref("ig.switchModel", "1", S.switchModel ? "1" : "0"); modelToggle.classList.toggle("ig-on", S.switchModel);
        } }, h("span", { class: "ig-box", icon: "check" }), "Switch checkpoint");
        box.append(h("div", { class: "ig-v-send" },
            h("div", { class: "ig-v-send-row" },
                h("button", { type: "button", class: "ig-btn ig-primary", onclick: () => sendTo("txt2img", d) }, ic("send"), "Send to txt2img"),
                h("button", { type: "button", class: "ig-btn", onclick: () => sendTo("img2img", d) }, ic("send"), "Send to img2img")),
            h("div", { class: "ig-v-send-row" }, settingsToggle, modelToggle,
                h("button", { type: "button", class: "ig-btn ig-xs", title: "Copy prompt, negative and settings as infotext", onclick: () => copyText(fullInfotext(d), "Prompt and settings") }, ic("copy"), "Copy all")),
        ));
    }

    function promptTags(prompt) {
        const seen = new Set();
        return (prompt || "").replace(/<(?:lora|lyco|hypernet):[^>]+>/gi, ",").split(/[,\n]/).map((t) =>
            t.replace(/_/g, " ").replace(/\\([()])/g, "$1").replace(/[()[\]{}]/g, "").replace(/:\s*-?\d+(?:\.\d+)?\s*$/, "").replace(/\s+/g, " ").trim().toLowerCase(),
        ).filter((t) => t && t !== "break" && !seen.has(t) && seen.add(t));
    }

    async function toggleFav(d, btn) {
        try {
            const res = await api(`/image/${d.id}/fav`, { method: "POST", body: { fav: !d.fav } });
            d.fav = res.fav;
            const it = S.items.find((x) => x.id === d.id);
            if (it) it.fav = res.fav;
            btn.classList.toggle("ig-on", !!d.fav);
            btn.lastChild.textContent = d.fav ? "Favourite" : "Add to favourites";
            const t = el.grid.querySelector(`.ig-tile[data-id="${d.id}"]`);
            if (t) {
                const star = t.querySelector(".ig-tile-fav");
                if (d.fav && !star) t.append(h("span", { class: "ig-tile-fav", icon: "star" }));
                if (!d.fav && star) star.remove();
            }
            toast(d.fav ? "Added to favourites" : "Removed from favourites");
        } catch (e) {
            toast(e.message);
        }
    }

    // ------------------------------------------------------------------ send / copy / character

    function quoteParam(v) {
        v = String(v).trim();
        return /[,:\n"]/.test(v) ? JSON.stringify(v) : v;
    }

    function paramLine(settings, skip) {
        return Object.entries(settings).filter(([k]) => !skip.has(k)).map(([k, v]) => `${k}: ${quoteParam(v)}`).join(", ");
    }

    function fullInfotext(d) {
        return [d.prompt, d.negative ? `Negative prompt: ${d.negative}` : null, d.params || null].filter(Boolean).join("\n");
    }

    function setPromptBox(id, text) {
        const ta = app().querySelector(`#${id} textarea`);
        if (!ta) return false;
        ta.value = text;
        if (typeof updateInput === "function") updateInput(ta);
        else ta.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
    }

    function setSlider(id, value) {
        const wrap = app().querySelector(`#${id}`);
        if (!wrap || !value) return false;
        const inputs = wrap.querySelectorAll("input[type=range], input[type=number]");
        inputs.forEach((inp) => {
            inp.value = value;
            inp.dispatchEvent(new Event("input", { bubbles: true }));
            inp.dispatchEvent(new Event("change", { bubbles: true }));
        });
        return inputs.length > 0;
    }

    const cleanModel = (v) => (v || "").replace(/\s*\[[0-9a-f]{8,}\]\s*$/i, "").replace(/\.(safetensors|ckpt|gguf|pt|bin)$/i, "").trim();

    async function sendTo(tab, d) {
        const notes = [];
        const pasteBtn = S.sendSettings && d.params ? app().querySelector(`#tab_${tab} #paste`) : null;
        if (pasteBtn) {
            const line = paramLine(d.settings, SKIP_SEND);
            if (!setPromptBox(`${tab}_prompt`, [d.prompt, d.negative ? `Negative prompt: ${d.negative}` : null, line || null].filter(Boolean).join("\n"))) return toast(`Couldn't find the ${tab} prompt box`);
            setPromptBox(`${tab}_neg_prompt`, "");
            await sleep(60);
            pasteBtn.click();
            const clip = d.settings["Clip skip"];
            if (clip && !setSlider("setting_CLIP_stop_at_last_layers", clip)) notes.push("clip skip");
            const model = cleanModel(d.settings.Model);
            if (S.switchModel && model && typeof selectCheckpoint === "function") {
                const cur = app().querySelector("#setting_sd_model_checkpoint input");
                if (!cur || cleanModel(cur.value).toLowerCase() !== model.toLowerCase()) {
                    try { selectCheckpoint(model); } catch (e) { notes.push("checkpoint"); }
                }
            }
        } else {
            if (!(setPromptBox(`${tab}_prompt`, d.prompt) && setPromptBox(`${tab}_neg_prompt`, d.negative))) return toast(`Couldn't find the ${tab} prompt boxes`);
        }
        closeOverlay();
        const sw = tab === "txt2img" ? window.switch_to_txt2img : window.switch_to_img2img;
        if (typeof sw === "function") sw();
        toast(`Sent to ${tab}${pasteBtn ? " with settings" : ""}` + (notes.length ? `. Couldn't set: ${notes.join(", ")}` : ""));
    }

    let hasCharacterApi = false;

    function blobToDataURL(blob) {
        return new Promise((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result);
            fr.onerror = () => reject(fr.error);
            fr.readAsDataURL(blob);
        });
    }

    function openCharacter(id) {
        closeOverlay();
        const tabBtn = [...app().querySelectorAll("#tabs > .tab-nav button, #tabs button")].find((b) => b.textContent.trim() === "Characters");
        if (tabBtn) tabBtn.click();
        setTimeout(() => window.characterGallery && window.characterGallery.open(id), 60);
    }

    async function makeCharacter(d) {
        try {
            const re = /<(?:lora|lyco|hypernet):[^>]+>/gi;
            const loras = (d.prompt.match(re) || []).join(", ");
            const positive = d.prompt.replace(re, "").replace(/[ \t]*,([ \t]*,)+/g, ",").split("\n").map((l) => l.trim().replace(/^,|,$/g, "").trim()).join("\n").trim();
            const s = d.settings;
            const size = /^(\d+)x(\d+)$/.exec(s.Size || "") || [];
            const main = new Set(["Model", "Sampler", "Schedule type", "Steps", "CFG scale", "Seed", "Size", "Clip skip"]);
            const settings = {
                model: s.Model || "", sampler: s.Sampler || "", scheduler: s["Schedule type"] || "", steps: s.Steps || "", cfg: s["CFG scale"] || "",
                seed: s.Seed || "", width: size[1] || "", height: size[2] || "", clip_skip: s["Clip skip"] || "", loras,
                extra: paramLine(s, new Set([...main, ...SKIP_SEND])),
            };
            const c = await api("/characters", { method: "POST", body: { positive, negative: d.negative, settings } }, CG_API);
            const blob = await (await fetch(`${API}/file/${d.id}`)).blob();
            await api(`/characters/${c.id}/images`, { method: "POST", body: { data: await blobToDataURL(blob), role: "cover" } }, CG_API);
            closeOverlay();
            const tabBtn = [...app().querySelectorAll("#tabs > .tab-nav button, #tabs button")].find((b) => b.textContent.trim() === "Characters");
            if (tabBtn) tabBtn.click();
            if (window.characterGallery) {
                await window.characterGallery.reload();
                window.characterGallery.open(c.id, true);
            }
            toast("New character made. Give it a name.");
        } catch (e) {
            toast(`Couldn't make a character: ${e.message}`);
        }
    }

    // ------------------------------------------------------------------ state + scanning

    async function loadState(andRefresh) {
        try {
            const st = await api("/state");
            const changedCount = S.all !== st.total;
            S.folders = st.folders;
            S.asked = st.asked_autodetect;
            S.dataDir = st.data_dir;
            S.status = st.status;
            S.thumbs = st.thumbs;
            S.all = st.total;
            if (st.nsfw) S.nsfw = st.nsfw;
            renderSources();
            renderScan();
            if (S.renderFolderList) S.renderFolderList();
            if (st.status.running || (st.thumbs && st.thumbs.pending)) pollStatus();
            if (S.seenFinish === undefined) S.seenFinish = st.status.finished_at;
            if (andRefresh || changedCount) {
                loadFacets();
                await refresh(true);
            } else if (!S.folders.length) renderEmpty();
        } catch (e) {
            root.innerHTML = "";
            root.append(h("div", { class: "ig-empty ig-error-box" }, h("strong", {}, "Couldn't load the gallery"), h("span", {}, `${e.message}. Restart Forge, then reload this page.`)));
        }
    }

    function renderScan() {
        const s = S.status;
        el.scan.innerHTML = "";
        const th = S.thumbs;
        if (s && s.running) {
            const pct = s.total ? ` ${fmt(s.done)} / ${fmt(s.total)}` : "";
            el.scan.append(h("span", { class: "ig-spinner" }), `${s.phase || "Scanning"}…${pct}`);
        } else if (th && th.pending > 0) {
            el.scan.append(h("span", { class: "ig-spinner" }), h("span", { title: "Small previews are made once, so searching never has to wait for them" }, `Making previews ${fmt(th.done)} / ${fmt(th.total)}`));
        } else if (S.folders.length) {
            el.scan.append(h("button", { type: "button", class: "ig-link", title: "Check the folders for new or deleted images", onclick: () => { api("/scan", { method: "POST" }).then(pollStatus); } }, ic("refresh"), "Rescan"));
        }
    }

    let polling = false;
    async function pollStatus() {
        if (polling) return;
        polling = true;
        let lastDone = -1;
        let wasScanning = false;
        try {
            while (true) {
                await sleep(wasScanning || !S.status || S.status.running ? 800 : 2000);
                const st = await api("/state");
                S.status = st.status;
                S.thumbs = st.thumbs;
                S.folders = st.folders;
                renderScan();
                if (st.status.running) {
                    wasScanning = true;
                    // show new images while a long first scan is still running
                    if (st.status.added && st.status.done - lastDone >= 300) {
                        lastDone = st.status.done;
                        S.all = st.total;
                        if (!S.items.length || S.sort === "newest") await refresh(true);
                    }
                    continue;
                }
                const finished = st.status.finished_at && st.status.finished_at !== S.seenFinish;
                if (wasScanning || finished) {
                    wasScanning = false;
                    S.seenFinish = st.status.finished_at;
                    renderSources();
                    if (S.renderFolderList) S.renderFolderList();
                    if (st.status.added || st.status.removed || S.all !== st.total) {
                        S.all = st.total;
                        loadFacets();
                        await refresh(true);
                        if (st.status.added) toast(`${fmt(st.status.added)} new image${st.status.added > 1 ? "s" : ""}`);
                    }
                }
                if (!st.thumbs || !st.thumbs.pending) break;
            }
        } catch (e) {
        } finally {
            polling = false;
            renderScan();
        }
    }

    function isVisible() {
        return root && root.offsetParent !== null;
    }

    function onKey(e) {
        if (!isVisible() || el.overlay.hidden) {
            if (isVisible() && e.key === "/" && document.activeElement && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
                e.preventDefault();
                el.search.focus();
            }
            return;
        }
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeOverlay(); return; }
        if (!viewer || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) return;
        if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
        else if (e.key.toLowerCase() === "f" && viewer.detail) {
            const btn = viewer.info.querySelector(".ig-v-actions .ig-btn");
            toggleFav(viewer.detail, btn);
        }
    }

    async function onTabShown() {
        if (!isVisible()) return;
        api("/scan", { method: "POST" }).then(() => pollStatus()).catch(() => {});
        // characters may have been added or changed in the Characters tab
        if (S.folders.length && (await loadFacets())) refresh(true);
    }

    function init() {
        root = app().querySelector("#ig-root");
        if (!root || root.dataset.ready) return;
        root.dataset.ready = "1";
        build();
        loadState(true);
        fetch(`${CG_API}/characters`, { method: "GET" }).then((r) => (hasCharacterApi = r.ok)).catch(() => {});
        document.addEventListener("keydown", onKey, true);
        if (typeof onUiTabChange === "function") onUiTabChange(() => setTimeout(onTabShown, 50));
    }

    if (typeof onUiLoaded === "function") onUiLoaded(init);
    else document.addEventListener("DOMContentLoaded", init);
})();
