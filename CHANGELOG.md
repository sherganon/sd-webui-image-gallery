# Changelog

## 1.3.0 — 2026-12-20

### Added
- **Blur NSFW** button in the toolbar: blurs images whose positive prompt has one of your NSFW tags. Hover for a moment to peek. In the big view the image stays blurred until **Show image**; each NSFW image starts blurred again. Remembered between visits
- The gear next to it: your list of **NSFW tags** (whole tags, `*` for "anything", like a prompt, with a starter list), how many images count as NSFW, and **Also blur characters marked NSFW in the Characters tab** (needs Character Gallery 1.5.0)
- The big view says why an image counts as NSFW
- Changing the list or marking a character updates every image at once, no rescan needed

## 1.2.0 — 2026-12-20

### Added
- **Characters** from the Character Gallery:
  - images with "Character: Mira" saved in them (Character Gallery 1.3 and newer) belong to that character
  - older images are recognised by their prompt (at least 80% of the character's tags and all its LoRAs, quality tags ignored), without changing the files
  - **Character** filter next to Source: any character, with a character, no character, or one character with its number of images
  - `character:mira` in the search (also `-character:`, `char:`, and `character:"Mira"` for the exact name); typing a character's name suggests it
  - **Characters** chart in Stats (click a bar to filter), with how many images have a character
  - the big view shows who is in the image, whether that was saved in the image or recognised from the prompt, and an **Open card** button
- Renamed, edited or deleted characters are picked up the next time you open the Gallery tab (takes about 40 ms for 3,000 images)

## 1.1.0 — 2026-12-14

### Fixed
- Crash "dictionary changed size during iteration" when the gallery counted images while a scan was adding new ones. Every read of the image list now takes a snapshot first, so a running scan can't interfere. Tested with forced constant thread switching: 30 crashes before, 0 after.

### Faster search
- Results update while you type (60 ms after a key instead of 220 ms), and an older search still on its way is cancelled
- The old images stay on screen, slightly faded, until the new results are ready, then swap in at once. No more empty grid between searches
- The word you're still typing matches the start of tags, so "blue e" already shows blue eyes. A finished word still matches whole words only, so "cat" doesn't find "catgirl"
- Tag lookup on the server: a search goes straight to the images with that tag instead of checking every image (2–30 ms on 10,000 images)
- The last 12 searches and their stats are remembered, so scrolling further and going back to an earlier search are instant
- Stats update after you stop typing, not on every key
- Previews are made right after a scan by two background workers, with a progress line ("Making previews 664 / 3,000"). Images that just appeared in your search are made first
- Previews are encoded faster (quicker WEBP setting, faster downscaling)
- Tiles show a soft loading shimmer until their preview arrives, then fade in

### Changed
- Month labels in the stats only show the first month and each January ("Jul 25", "Jan 26"); hover a bar for its month
- Search suggestions come from the tag lookup too (instant even with many images)

## 1.0.0 — 2026-12-14

First version.

### Gallery
- New "Gallery" tab that opens straight onto your images, newest first, with endless scrolling (150 at a time)
- Thumbnails cropped to 3:4 tiles, sizes S / M / L (remembered), type badge on hover, star on favourites
- Thumbnails are made in the background after each scan and cached; the grid asks for missing ones on demand
- Sorting: newest, oldest, file name, random

### Search
- Tag search with commas like a prompt; weights, brackets and underscores are ignored
- `-tag` to exclude, `"exact tag"`, `wild*cards`, and `model:`, `lora:`, `sampler:`, `seed:`, `neg:`, `file:`
- Tag suggestions while typing, most used first, with counts (arrow keys + Enter, or Tab)
- Search tips under the ? button; `/` jumps to the search box, Esc clears it

### Filters
- Type (txt2img, img2img, Extras, Grids, Other), Source (each folder), Date (today, 7 days, 30 days, this year, custom range), Favourites
- More filters: checkpoint, LoRA, sampler (each with counts), shape, with or without prompt data
- Active filters as removable chips, "Clear all"

### Stats panel
- Total and "of N match", type and source donuts, images per month (last 18 months), shape bar, top tags, checkpoints, LoRAs, samplers
- Follows the current search and filters; clicking any part filters by it, Shift+click on a tag excludes it
- Common quality tags (score_9, masterpiece, best quality…) are left out of the top tags chart
- Drawn without any chart library, so nothing extra loads into Forge

### Big view
- Full image with previous/next (arrow keys), click to zoom, Esc to close, neighbours preloaded
- Info panel: file name, type, source, date, size, prompt, negative, LoRAs, settings table, clickable tags
- Favourite (button or F), Open folder (shows the file in Explorer), Copy prompt / negative / everything
- Send to txt2img / img2img with prompts only, or with settings through Forge's ↙️ button; sets clip skip and optionally switches the checkpoint
- Make a character: new card in the Characters tab with the image as cover and prompts + settings filled in

### Folders
- First run looks for Forge output folders in this install and in installs next to it (found both Forge Neo and old Forge), "Add all"
- Add by path, rename (the name is the Source), hide, include/skip subfolders, remove, copy path, image count per folder, "Folder not found" warning
- Images are recognised as txt2img / img2img / extras / grids by their folder, or by their settings if the folder doesn't say
- Dates come from the file; for copied files a dated folder (2026-12-14) wins

### Index
- SQLite index in `<forge>/image_gallery/`; first scan reads only image headers (fast), rescans only read new or changed files
- Rescans when Forge starts, when you open the tab, and with Rescan; new images show up while a long scan is still running
- Deleted files leave the index; moved or renamed files keep their favourite (recognised by size and content)
- Reads prompt data from PNG text and from JPEG/WEBP EXIF
