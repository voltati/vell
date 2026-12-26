---
name: blood-video-media
description: Programmatic video creation with bloodyframes (bf) in Blood, plus procedural Canvas/SVG visuals, audio/beat sync, visual QA (bf strip/still/onion/inspect), and Bloodline Media Studio workflows. Use when creating or editing videos, motion graphics, animated SVGs, or generative media in Blood.
---

# Blood Video & Procedural Media Engineering (`bloodyframes` + Media Studio)

Use **`bloodyframes` (`bf`)** for real programmatic video rendering in Blood (MP4, MOV, WebM, GIF, WebP, transparent alpha, GPU/CPU workers, audio mixing, captions, shaders, Lottie, 3D), and **Bloodline Media Studio** / **animated SVGs** for lightweight interactive Canvas or GitHub README visuals.

## Bloodyframes (`bf`) Workflow
1. **Check tools**: `bf help`, `blood --version`, `ffmpeg -version`.
2. **Scaffold outside the `bloodyframes` repo** (keeping films outside avoids recompiling them during engine builds):
   ```sh
   bf new my-film                                  # starter scene.blood + media/
   bf new my-film --template story --size 1080x1920 # multi-scene + captions + music
   ```
   Place fonts, images, footage, and audio in `my-film/media/` and reference them by filename (`href='logo.png'`).
3. **Scene Structure (`scene.blood`)**:
   - Define `pub fn film() -> bf.Film` (dimensions, `fps`, `ntsc: true` for 29.97/23.976/59.94, `background`, `audio: [bf.Track]`, `scenes: [bf.Scene]`) and `pub fn draw(f: bf.Frame) -> bf.Svg` (add `needs { bf.Renderer }` whenever measuring text, loading media/captions/shaders/Lottie/3D).
   - Optional `pub fn around(f: bf.Frame, scenes: bf.Svg) -> bf.Svg` wraps all scenes (e.g. progress bars, persistent frames).
   - Parameterized variants: `bf.option("title", "Take one")` overridden via `--with title="Take two"`.
4. **Key Scene Rules**:
   - **Pure frame function**: frames render in parallel out of order — use `bf.random_of("star $n")`, never mutable cross-frame state.
   - **Valid SVG**: close every tag (`<rect .../>`), never pass raw booleans into `bf.svg"..."`, use `bf.unique_id("name")` for repeated `<clipPath>`/`<mask>`/`<linearGradient>` IDs and distinct IDs across overlapping transitions.
   - **Text measurement**: SVG text does not auto-wrap — use `font.paragraph`, `font.fit`, or `font.width`.
   - **Audio & music sync**: `bf beats music.mp3` detects tempo/bars; drive cuts from `bf.beats` and pulse motion with `f.beat(file).pulse()`. Mix music `12–18 dB` under voice (`gain_db: -14.0, duck: true`, `voice: true` on narration).
   - **Shaders & glass**: Use SVG for crisp vector shapes, shaders for textures/liquids/noise, and `bf.Glass` (or `uBackdrop` in custom shaders) for frosted panes and refraction.
5. **Live Preview & Interactive Comments**:
   - `bf preview my-film --web --json` opens the browser editor and emits user right-click frame annotations (`frame`, `scenes`, `text`, `image_path`) as JSONL lines. Re-read `scene.blood` before editing so user edits in the web editor are preserved.

## Visual QA Checklist Before `bf render`
Never ship a film blind — always inspect rendered pictures and diagnostics:
```sh
bf inspect my-film                                  # 0 errors; review every warning
bf inspect my-film --pops                           # catch unintended jumps
bf timeline my-film                                 # verify scene lengths & order
bf strip my-film 0s..4s --count 12 --out sheet.png  # verify flow on one contact sheet
bf still my-film 1.5s shot.png --ids                # inspect key frames & element IDs
bf still my-film 1.5s crop.png --around hero --zoom 4
bf onion my-film 0.5s..1.5s                         # check easing velocity spacing
bf audio my-film                                    # ~ -14 LUFS web, <= -1 dBTP peak
bf render my-film film.mp4                          # add --draft --range 1s..2s for fast checks
```
- If a frame is blank, debug with `bf svg my-film 1.5s` and `bf.say("x=$x")`.
- For GitHub README visuals, emit self-contained SVG + CSS `@keyframes` (zero JS), include `@media (prefers-reduced-motion: reduce)` and `<picture>` static PNG fallbacks, and validate XML syntax.
