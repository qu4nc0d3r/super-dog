# video16bit Workspace Rules

Always-on constraints for authoring and editing 16-bit RPG vertical Short episodes (`9:16`, `1080×1920 @ 30 fps`) in this repository.

## 1. Unified PixelBuffer & Pure Stateless `seek(t)` Contract

- Every scene's `draw(buf, state)` must write exclusively into `buf` (`PixelBuffer(180, 320)`, where `state.buf === buf`) via `state.gfx` helpers and queue diagram labels via `state.ui.callout(...)`.
- One exception: talking close-ups go through `kit.portrait(...)` and full figures in the same style through `kit.figure(...)` (xianxia kit), which draw on the engine-owned `360×640` portrait layer between the pixel art and the UI. Never write to `state.fineLayer()` directly from episode code.
- Never write directly to a raw `CanvasRenderingContext2D` or call `putImageData` from episode code.
- `window.seek(t)` is invoked out of order across parallel `seek2mp4` workers. Every visual element, animation phase, particle position, and camera shake must be a pure, deterministic function of `(t, sceneTime, beatTime, beatProgress, seed)` — never use `Math.random()` or cross-frame mutable state (`x += vx * dt`).
- Use deterministic helpers from `engine/core/random.mjs` (`seededValue`, `mulberry32`) and `engine/core/easing.mjs`.

## 2. 16-Bit SNES/GBA Art Direction

- Pick one of the 6 calibrated presets from `PALETTES` (`medical_anatomy`, `cosmic_space`, `tech_circuit`, `chemistry_heat`, `nature_earth`, `xianxia_jade`).
- Foreground subjects must use **3-tone shading** (`shadow`, `mid`, `highlight` via `applyThreeToneShading` or hand-shaded sprites), or the shared 5-step helpers built on it (`state.gfx.character`, `molecule`, `cell`, `solid`, ...), and a **1px dark outline** (`palette.outline` via `applyAutoOutline` or `outlineHex`).
- Draw people with `state.gfx.character(...)` so every episode shares one cast, or, in cultivation episodes, `kit.portrait(...)` for a talking close-up and `kit.sprite(...)` for action. Reuse people already in `engine/gfx/xianxia/sprites/cast.mjs` unchanged; describe anyone new there (no source art, no review of the drawing) so later episodes show the same person. Do not hand-draw a new human per episode.
- For cultivation (tu tiên) episodes, use the kit in `engine/gfx/xianxia/` before drawing your own, and never copy frames, costumes, or logos from the donghua.
- Backgrounds and large regions must use **Bayer 4×4 dithering** (`state.gfx.ditherFill(...)`) or procedural organic surfaces (`state.gfx.surface(...)`). Never ship large flat unshaded rectangles or bare circles ("programmer art").
- Pixel art, including `kit.sprite`, is authored at `180×320` (`6×` nearest-neighbor upscale to `1080×1920`); portraits and figures (`kit.portrait`, `kit.figure`) and UI/text render on separate `360×640` layers (`3×` integer upscale).

## 3. Shorts Safe Zone & Locked Vietnamese Pixel Typography

- Keep all HUD, dialogue, callouts, and focal visual subjects inside the Shorts Safe Zone on `1080×1920`:
  - **Output (`1080×1920`):** `left >= 48`, `top >= 180`, `right <= 920`, `bottom <= 1500`.
  - **Text layer (`360×640`):** `x: 16..306`, `y: 60..500`.
  - **Pixel buffer (`180×320`):** `x: 8..153`, `y: 30..250` (keep primary focal art around `y: 65..215` so top HUD and bottom dialogue box never obscure it).
  - Keep text left of the Reel button column (`x < 852` once `y >= 1152` on `1080×1920`).
- The engine draws the channel copyright mark (`engine/ui/watermark.mjs`) top-right on every frame. Set `"channel": "donghua"` in `meta.json` for the donghua channel; the default is `giai_ma_quanh_ta`. Do not draw another one or cover it (text layer `x: 200..304`, `y: 64..78`).
- JRPG dialogue uses the locally bundled `12px 'Fusion Pixel'` font (`engine/fonts/`) and is capped at **`<= 3` lines** and **`<= 26` characters per line** (NFC-normalized). Never load external web fonts.

## 4. Local Devbox vs GitHub Actions Split

- On devbox, run only lightweight checks: `npm run validate -- episodes/<slug>` and `npm run preview -- episodes/<slug> --out tmp/preview-<slug> --count 6 --safe-zone`.
- Do not install Electron/`seek2mp4`, FFmpeg, or Python TTS model weights on devbox; full TTS, audio synthesis, `seek2mp4` rendering, `ffprobe` verification, Release upload, and GitHub Pages deployment run in GitHub Actions.

## 5. Public-Repo Hygiene & Zero Binary Commits

- `tonny-yah/super-dog` is a **public** repository. Never commit secrets, tokens, or private/unconsented voice recordings.
- Never commit binary media or build artifacts (`.mp4`, `.wav`, `.m4a`, `.onnx`, `.bin`, preview `.png` files under `tmp/`, `_site/`, `.venv/`).
- Only commit text source files under `episodes/<slug>/` (`meta.json` and `scenes.mjs`). Reference voice clips under `audio/voices/` are forbidden unless explicitly CC0/Public Domain and documented in `audio/voices/README.md`.
