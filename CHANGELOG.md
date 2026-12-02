# Changelog

All notable changes to Bubble Studio. The web app and the desktop app always have the same
version: `VERSION` (major.minor) plus the number of commits since it changed, so `1.3.0`,
`1.3.1`… Each patch release is published on [GitHub Releases](https://github.com/harindujayakody/bubble-studio/releases).

This file is generated from `changelog.json` with `npm run changelog`.
## 1.3 · 2026-11-08

**Templates, brand kit and pro design tools**

### Added

- Captions: a Border slider, All capitals on or off, and an exact height for all captions at once
- Karaoke captions: the word being said lights up as the reel plays (black text with a white border, the spoken word yellow with a black border by default); pick the text, border, spoken-word colours and a spoken-word font
- Typewriter captions: words appear one by one as they're said; with automatic captions they follow the real word timings
- More fonts: search the font menu to use any of 1,700+ Google Fonts; a font downloads only when you pick it
- Caption font and padding (Text → Captions), set for all captions at once
- Auto captions for reels (Text → Captions): speech becomes Canva-style captions in English or Spanish, 1 to 3 words at a time, made on this device; the speech model (77 MB) downloads the first time
- Caption styles Pop (bold capitals with a thick outline) and Pill (dark on a white rounded box), and a Top, Middle or Bottom position for all captions
- Noise (Adjust): film grain for photos and reels, from a light touch to heavy grain; in reels it moves like real film
- Blur areas: resize from the top, bottom and sides as well as the corners, and turn them with Rotation
- Background removal downloads its model on first use (4.5 MB, checked), with a note before and a progress bar; Best edges adds 179 MB only if you turn it on
- Best edges for background removal (desktop): downloads the IS-Net model once (179 MB, checked) for cleaner hair and edges; removal runs on the GPU with WebGPU when available
- Sinhala interface: switch the app between English and සිංහල from the start page or Settings; menus, tools, panel titles and controls follow
- Refine edges after removing a background: paint to erase leftover background or restore parts that were cut off, for the photo and for image stickers
- Carousels: add pages to a photo post (up to 10) from the strip under the canvas, duplicate, reorder or delete them, and export all pages as numbered images in a ZIP
- Charts, tables and QR codes (Elements → Charts): bar, line and pie charts from typed numbers, a table with a header row, and QR codes for a link, phone or WhatsApp number, made on this computer
- Save as file and Open file: a .bubble file with the design and its photos, videos and music, to back up or move to another computer (also drop it on the canvas)
- Smart guides: layers snap to the page edges, centre and margins and to other layers, with pink guide lines and distances
- Select several layers (Shift-click or drag a box): move, resize, align, space evenly, group, lock, duplicate (Ctrl+D) or delete them together
- Photo slideshow (start page): turn photos into a reel with a slow zoom and transitions, in 9:16, 4:5, 1:1 or 16:9, then add music, text and captions in the editor
- Captions for reels (Text → Captions): add at the playhead, paste a script to spread over the reel, or import an .srt; box, outline or highlight style; download an .srt for Facebook
- Reel cuts and speed: split a clip at the playhead, delete the parts you don't want, and play it at 0.5x to 2x; preview and export skip the deleted parts
- Merge videos: choose a transition between clips (cut, crossfade, fade to black or white, slide, zoom) with its length; the sound crossfades too
- 38 new templates (69 in all), including 9:16 stories: photo posters, quote cards, social-post mockups, polaroids and photo dumps, product podiums, price lists, "new drop" and holiday cards, with new Events, Quotes and Social categories
- AI writer (Text → Write with AI): headline, design text or a caption with hashtags in English, Sinhala or Tamil, with your own OpenRouter key kept on this computer
- Signature watermark: type your name in a handwriting font, or sign with the mouse, finger or pen
- Templates library: 31 templates in 7 categories (grand opening, sale, new arrival, food, opening hours, thank you, festivals) in English and Sinhala, with a switch to restyle them with your brand
- Save your own designs as templates (New → Save as template)
- Brand kit (Settings): logos, brand colours and heading/body fonts, offered first everywhere; export and import as a .bubblebrand file
- Text effects: curve, glow, neon, hollow, gradient and echo
- Photo frames: 12 shapes to put a photo in, with zoom, move and border
- Draw tool: pen, marker, highlighter and eraser
- Magic resize: see the design at 1:1, 4:5, 3:4, 9:16 and 16:9, open one or export them all as a ZIP
- Background remover that runs on your computer (Photo → Remove background, also for image stickers), with Restore
- Text animations for reels: fade, pop, slide up, typewriter, wobble, bounce and pulse, with speed
- Bulk variations: random gentle look, nudged text, one text line per item, and random background music for bulk reels
- Edit each photo or clip separately in bulk edit; drag and drop files onto the Bulk panel
- Enhance filter (close to the original, a little crisper) and a 4:5 size (1080 × 1350)
- What's new in Settings, and this changelog

### Improved

- Start page: new More tools cards; the templates section is gone (New → Save as template too)
- Copy and paste several layers at once (Ctrl/Cmd+C and V), keeping their order and groups
- More of the interface in Sinhala: panel help, photo and caption tips, sizes
- Smaller page thumbnails on phones, so the canvas keeps more room
- Releases are published on purpose (npm run release or Run workflow) instead of on every push; dependency updates arrive as weekly pull requests
- Template photo slots show fitting sample photos (bundled, from Unsplash) instead of grey boxes; click Use my photo to replace one
- Template gallery shows one size at a time (1:1, 4:5 or 9:16) so the grid is even, and every template is available in every size
- Merged videos are named after the first clip, e.g. beach_merge.mp4, and never overwrite an existing file
- Copy and paste text and image layers between designs with Ctrl/Cmd+C and Ctrl/Cmd+V
- Twenty additional offline fonts and a searchable, grouped font picker
- Sixteen subtle filters in Natural, Food, Product and Portrait groups
- Background removal is available in the offline desktop app; the web app no longer ships its model and runtime
- Every export gets a fresh file name, so saves never overwrite each other
- The save folder is asked once, then exports save straight into it (change it in Settings)
- New music tracks start at the music volume you used last

### Fixed

- Double-click a photo to move it inside the post works again (it stopped after multi-select arrived), e.g. to slide a tall photo up or down in a square post
- Switching caption style no longer keeps the previous style's outline
- The tool bar no longer jumps back to the active tool while you scroll it on short screens
- A newly uploaded watermark logo now shows in the preview straight away
- The previous clip's sound no longer keeps playing after switching clips

## 1.2 · 2026-10-19

**Elements, shapes, collages and watermark**

### Added

- Elements browser with Stickers, Shapes (31, with fill, border, radius and stretch), Animated stickers, GIFs, Grids (collages), Emoji and Uploads
- Watermark: "Shot on…", badge or minimal, with text and/or logo, auto colour, for reels, photos or both
- 15 new filters inspired by Instagram, TikTok and Snapchat, organised by group
- Custom sizes on the start page and Resize to custom size
- More emoji (popular, hands, hearts, faces, celebrate, shop and food)
- More Sinhala fonts: Google Sans, Maname and extra Noto Sans Sinhala weights

### Improved

- Redesigned colour picker with brand-style swatches, custom colour and palettes
- Consistent buttons, toggles, inputs and sliders in light and dark
- The updater shows the latest published version next to the installed one

### Fixed

- Header controls stayed dark in light mode

## 1.1 · 2026-10-19

**New look, recent designs, merge and audio tools**

### Added

- Canva-style redesign with light and dark mode (instant switch, follows the system)
- Continue designing: your last 5 designs on the start page
- Merge videos and Extract audio (MP3, M4A, WAV); use a video's sound as reel music
- Export folder with Reels, Photos, Audios and Merged Videos subfolders
- 16:9 landscape reels; drag layers to reorder them

### Improved

- Notifications in the bottom-right corner
- Version numbers are the same on web and desktop

## 1.0 · 2026-10-19

**First stable release**

### Added

- Photo posts with filters, adjustments, crop, text, stickers, blur and layers; JPG/PNG export
- Video reels with timeline, background music and fast MP4 export
- Bulk editing for photos and reels
- Windows and Mac desktop apps that update themselves
- Sinhala fonts and saved phrases, auto-save, colour palettes, MIT licence
