# Video16bit Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete 0đ E2E 16-bit RPG pixel-art Short video creation system (`video16bit`) controlled via an Antigravity workspace plugin (`/video16bit`) and rendered automatically on a Public GitHub repository via GitHub Actions (`seek2mp4` + `VieNeu-TTS v3 Turbo` + `Kokoro-82M` + FFmpeg) to GitHub Releases and GitHub Pages.

**Architecture:** The repository splits cleanly into a zero-dependency local workflow on Antigravity devboxes (pure Node 22 ESM validation + Chrome headless keyframe preview over an ephemeral `127.0.0.1:0` HTTP server) and a deterministic Linux CPU CI pipeline on GitHub Actions `ubuntu-24.04` (conditional ONNX TTS → pure-Node 48 kHz 16-bit audio synth & FFmpeg ducking mix → CI-isolated `seek2mp4` render of `engine/player.html` → `ffprobe` verification → GitHub Releases + `actions/deploy-pages`). All modules share one explicit multi-beat contract (`meta.json`, `scenes.mjs`, `timing.json`) and a stateless pure `window.seek(t)` engine.

**Tech Stack:** Node.js `>=22.12` (ESM, `node:test`), HTML5 Canvas 2D, `seek2mp4@0.2.9` (Apache-2.0, CI-isolated in `renderer/ci-deps/`), FFmpeg / `ffprobe`, Python `>=3.10,<3.14` (`vieneu==3.9.0` ONNX CPU `fp32`, `kokoro-onnx==0.6.1` ONNX CPU + `model-files-v1.1`), bundled SIL OFL 1.1 fonts (`Fusion Pixel 12px Proportional` + `VT323`), GitHub Actions / Releases / Pages, Antigravity Workspace Plugin (`.agents/plugins/video16bit/`).

**Spec:** [docs/superpowers/specs/2026-12-22-video16bit-engine-design.md](../specs/2026-12-22-video16bit-engine-design.md)

## Global Constraints

- **Cost:** Strictly 0đ forever — Public repo `qu4nc0d3r/super-dog`, free GitHub Actions `ubuntu-24.04` (4 vCPU), GitHub Releases, GitHub Pages (`/super-dog/`), and open-source licenses only (Apache-2.0 / MIT / SIL OFL 1.1).
- **Local vs CI isolation:** Root `package.json` has zero runtime npm dependencies; Antigravity devbox runs only static checks and Chrome headless keyframe captures (no Electron, FFmpeg, or TTS weight downloads locally). `seek2mp4@0.2.9` is pinned in `renderer/ci-deps/package.json` for CI only.
- **No `file://` CORS:** Both `preview-keyframes.mjs` and `render-episode.mjs` MUST serve `player.html`, `engine/`, `episodes/`, and generated `timing.json` via an ephemeral `http://127.0.0.1:0` server closed in `finally`.
- **Output format & pixel fidelity:** `1080×1920`, `30 fps`, H.264 + AAC 48 kHz (`-14 LUFS`, `-1.0 dBTP`); pixel art drawn on `180×320` upscaled integer `6×` (`imageSmoothingEnabled = false`), text drawn on `360×640` upscaled integer `3×` with locally bundled SIL OFL fonts (`Fusion Pixel 12px Proportional` + `VT323`).
- **Shorts Safe Zone (on `1080×1920`):** Top `>= 180px`, Bottom `>= 360px` (`y <= 1560`), Right `>= 160px` (`x <= 920`), Left `>= 48px`.
- **Stateless determinism:** `window.seek(t)` and every `engine/gfx` animation/particle helper must be a pure function of `(t, seed)` with zero cross-frame mutable state.
- **TTS stability & pinning:** `VieNeu-TTS v3 Turbo` (`lang: "vi"`) runs `precision="fp32"` on CPU; `Kokoro-82M` (`lang: "en"`) uses `kokoro-v1.0.onnx` (`sha256:beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a`) and `voices-v1.0.bin` (`sha256:bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d`) from `model-files-v1.1`, resampled 24 kHz → 48 kHz; beat padding is `padBefore = 0.25s`, `padAfter = 0.45s`.
- **Repo hygiene:** Never commit `.mp4`, `.wav`, `.m4a`, `_site/`, model weights, or private voice recordings; cache keys must hash lockfiles/model tags to stay well under GitHub's 10 GB repo cache cap.

## Review Focus

1. **Vietnamese multi-diacritic text overflow into bottom Safe Zone:** Uppercase Vietnamese lines with stacked diacritics (`NHỮNG TẾ BÀO ĐẠI THỰC BÀO...`) exceeding the JRPG dialogue box max lines must fail `validate-episode.mjs` before push (pinned in Task 4 & Task 5).
2. **Out-of-order `seek(t)` across parallel `seek2mp4` workers:** Calling timeline resolution and particle/sprite helpers in arbitrary order (`12.5s → 0.0s → 12.5s`) must return byte-identical state and positions (pinned in Task 2 & Task 3).
3. **Dialogue-free transition beats when `tts.enabled = true`:** Beats with empty/whitespace `dialogue` (e.g., `zoom_dive`, `glitch_rewind`) must bypass TTS inference, retain exact `minDuration`, emit `speechStart: null, speechEnd: null`, and avoid false ducking windows (pinned in Task 6 & Task 7).
4. **Silent, truncated, or malformed MP4 blocked before Release:** An MP4 missing audio, with `mean_volume <= -60 dB`, wrong dimensions/fps, size `<= 100 KB`, or duration drift `> 0.25s` from `timing.json` must fail `verify-mp4.mjs` non-zero (pinned in Task 8).
5. **Re-rendering existing episodes & `engine/`/`site/`-only pushes in CI:** Pushing an edit to an existing episode must update `ep-<slug>` without duplicating releases, and pushing changes only to `engine/` or `site/` must skip episode rendering while rebuilding `_site/` with all previously released episodes intact (pinned in Task 9 & Task 11).

---

## File Map

| Path | Responsibility |
|---|---|
| `package.json`, `.gitignore`, `renderer/ci-deps/package.json` | Zero-dep root Node 22 ESM manifest, ignore rules, CI-only `seek2mp4@0.2.9` pin |
| `engine/fonts/{fusion-pixel-12px-proportional-latin.woff2,VT323-Regular.ttf,fonts.css,LICENSE-OFL.txt}` | Locally bundled SIL OFL Vietnamese-capable pixel fonts |
| `engine/core/{constants.mjs,random.mjs,easing.mjs,normalize.mjs,timeline.mjs,surface.mjs}` | Shared constants (`MUSIC_MOODS`, `SFX_NAMES`, dimensions, padding), seeded PRNG, easing, scene/beat normalization, pure timeline solver, dual-grid (`180×320` + `360×640`) compositor |
| `engine/gfx/{palettes.mjs,pixel-buffer.mjs,sprites.mjs,surfaces.mjs,particles.mjs,camera.mjs,index.mjs}` | 5 SNES/GBA 3-tone palettes, Bayer 4×4 dithering, 1px dark auto-outline, hard-alpha SVG-to-pixel rasterizer, ASCII multi-frame sprites, organic textures, stateless particles, camera & `zoom_dive`/`glitch_rewind` transitions |
| `engine/ui/{safe-zone.mjs,hud.mjs,dialogue.mjs,callouts.mjs,index.mjs}` | Shorts Safe Zone bounds/overlay, top-left RPG HUD + meters, JRPG typewriter dialogue box + line-wrap/overflow guard, callouts with leader lines |
| `engine/{player.html,player.mjs}` | Shared relative-path player exposing `window.ready`, `window.seek(t)`, `window.__fx` (`render=1` hides web controls) |
| `audio/{tts.py,download_kokoro_models.py,requirements-vi.txt,requirements-en.txt,synth16bit.mjs,voices/README.md}` | Language-routed CPU/ONNX TTS (`VieNeu-TTS v3 Turbo` VI + `Kokoro-82M` EN), SHA-256 model downloader, pure-Node 3-channel 48 kHz chiptune/SFX synth + FFmpeg `-14 LUFS` ducking mixer |
| `renderer/{http-server.mjs,compute-timing.mjs,validate-episode.mjs,preview-keyframes.mjs,verify-mp4.mjs,render-episode.mjs}` | Ephemeral `127.0.0.1:0` server, default/estimated timing, episode validator, Chrome headless keyframe capturer, `ffprobe`/`volumedetect` verifier, CI E2E orchestrator |
| `site/{index.html,style.css,app.js,build-site.mjs}` | Mobile-first 16-bit gallery under `/super-dog/` (Direct MP4 Download, Same-Origin Interactive Player, Copy Caption/Hashtags, `<video>` fallback) + static staging builder |
| `.agents/plugins/video16bit/{plugin.json,rules/AGENTS.md,skills/video16bit/SKILL.md,skills/video16bit/references/art-and-audio-guide.md}` | Antigravity `/video16bit` plugin (create + edit modes, 1-step review gate, 5-point visual self-audit, `auto` flag) |
| `episodes/tattoo-ink-skin/{meta.json,scenes.mjs}`, `episodes/black-hole-evaporation/{meta.json,scenes.mjs}` | Reference Vietnamese episode (full Lifeinbits-grade multi-beat craft) + concise English episode (`Kokoro-82M`, `cosmic_space`) proving bilingual TTS, matrix CI, and multi-card Pages |
| `.github/workflows/render-episode.yml` | Push/dispatch matrix renderer, conditional TTS caches, `verify-mp4`, atomic Release upload, `actions/deploy-pages` |

---

### Task 1: Project Scaffolding, CI-Isolated `seek2mp4` Pin & Local Vietnamese Pixel Fonts

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `renderer/ci-deps/package.json`
- Create: `engine/fonts/fusion-pixel-12px-proportional-latin.woff2`
- Create: `engine/fonts/VT323-Regular.ttf`
- Create: `engine/fonts/fonts.css`
- Create: `engine/fonts/LICENSE-OFL.txt`
- Test: `test/setup.test.mjs`

**Interfaces:**
- Produces:
  - Root `npm test` (`node --test "test/*.test.mjs"`), `npm run validate`, `npm run preview`, `npm run render`, `npm run build:site`
  - CSS font families `'Fusion Pixel'` (dialogue/titles) and `'VT323'` (HUD/labels) loaded via relative paths in `engine/fonts/fonts.css`
  - CI dependency manifest `renderer/ci-deps/package.json` pinning `"seek2mp4": "0.2.9"` (zero root `dependencies`)

- [ ] **Step 1: Write the failing setup test (`test/setup.test.mjs`)**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('root package.json is Node >=22.12 ESM with zero runtime dependencies', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.engines?.node, '>=22.12.0');
  assert.deepEqual(pkg.dependencies ?? {}, {});
  assert.ok(pkg.scripts?.test);
});

test('CI-only renderer/ci-deps pins exact seek2mp4@0.2.9', () => {
  const ciPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'renderer/ci-deps/package.json'), 'utf8'));
  assert.equal(ciPkg.dependencies?.seek2mp4, '0.2.9');
});

test('SIL OFL Vietnamese pixel fonts and fonts.css are bundled locally', () => {
  for (const rel of [
    'engine/fonts/fusion-pixel-12px-proportional-latin.woff2',
    'engine/fonts/VT323-Regular.ttf',
    'engine/fonts/fonts.css',
    'engine/fonts/LICENSE-OFL.txt',
  ]) {
    const stat = fs.statSync(path.join(ROOT, rel));
    assert.ok(stat.size > 100, `${rel} must exist and be non-empty`);
  }
  const css = fs.readFileSync(path.join(ROOT, 'engine/fonts/fonts.css'), 'utf8');
  assert.match(css, /font-family:\s*['"]Fusion Pixel['"]/);
  assert.match(css, /font-family:\s*['"]VT323['"]/);
  assert.doesNotMatch(css, /https?:\/\//, 'fonts.css must not depend on external URLs');
});

test('.gitignore blocks media binaries, build outputs, caches, and Python venvs', () => {
  const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  for (const pattern of ['*.mp4', '*.wav', '*.m4a', '_site/', '.venv/', 'node_modules/', 'tmp/']) {
    assert.ok(gi.includes(pattern), `.gitignore missing ${pattern}`);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/setup.test.mjs`
Expected: FAIL with `ENOENT` for `package.json`, `renderer/ci-deps/package.json`, fonts, and `.gitignore`.

- [ ] **Step 3: Create `package.json`, `.gitignore`, and `renderer/ci-deps/package.json`**

- `package.json`: `"name": "video16bit-studio"`, `"type": "module"`, `"engines": { "node": ">=22.12.0" }`, `"dependencies": {}`, `"scripts"`: `"test": "node --test \"test/*.test.mjs\""`, `"validate": "node renderer/validate-episode.mjs"`, `"preview": "node renderer/preview-keyframes.mjs"`, `"render": "node renderer/render-episode.mjs"`, `"build:site": "node site/build-site.mjs"`.
- `.gitignore`: ignore `node_modules/`, `tmp/`, `dist/`, `_site/`, `.venv/`, `*.mp4`, `*.wav`, `*.m4a`, `*.onnx`, `*.bin`, `*.pyc`, `__pycache__/`, `.pytest_cache/`, `timing.json` inside temp build dirs.
- `renderer/ci-deps/package.json`: `"private": true`, `"dependencies": { "seek2mp4": "0.2.9" }`. Generate `renderer/ci-deps/package-lock.json` via `npm install --prefix renderer/ci-deps --package-lock-only` (does NOT download Electron locally!).

- [ ] **Step 4: Download and bundle the verified SIL OFL fonts into `engine/fonts/`**

- Download `fusion-pixel-font-12px-proportional-ttf.woff2-v2026.11.10.zip` from `TakWolf/fusion-pixel-font` release `2026.11.10`, extract `fusion-pixel-12px-proportional-latin.woff2` and `LICENSE-OFL` into `engine/fonts/`.
- Download `VT323-Regular.ttf` from `google/fonts` (`ofl/vt323/VT323-Regular.ttf`).
- Write `engine/fonts/fonts.css` declaring `@font-face` for `'Fusion Pixel'` (`./fusion-pixel-12px-proportional-latin.woff2`, `font-display: block`) and `'VT323'` (`./VT323-Regular.ttf`, `font-display: block`).

- [ ] **Step 5: Run tests to verify pass**

Run: `node --test test/setup.test.mjs`
Expected: PASS (4/4 tests passing; no `node_modules/` downloaded locally).

- [ ] **Step 6: Commit**

```bash
git add package.json .gitignore renderer/ci-deps/package.json renderer/ci-deps/package-lock.json engine/fonts/ test/setup.test.mjs
git commit -m "chore: scaffold project, pin CI seek2mp4, and bundle Vietnamese pixel fonts"
```

---

### Task 2: Engine Core — Shared Constants, Deterministic PRNG, Easing, Episode Normalization & Multi-Beat Timing Resolver

**Files:**
- Create: `engine/core/constants.mjs`
- Create: `engine/core/random.mjs`
- Create: `engine/core/easing.mjs`
- Create: `engine/core/normalize.mjs`
- Create: `engine/core/timeline.mjs`
- Create: `renderer/compute-timing.mjs`
- Test: `test/core-timeline.test.mjs`

**Interfaces:**
- Produces:
  - `engine/core/constants.mjs`: `OUTPUT_WIDTH = 1080`, `OUTPUT_HEIGHT = 1920`, `PIXEL_WIDTH = 180`, `PIXEL_HEIGHT = 320`, `TEXT_WIDTH = 360`, `TEXT_HEIGHT = 640`, `DEFAULT_FPS = 30`, `PAD_BEFORE = 0.25`, `PAD_AFTER = 0.45`, `MAX_READ_CPS = 18`, `MUSIC_MOODS = ['curious_science', 'tense_medical', 'cosmic_wonder', 'retro_action']`, `SFX_NAMES = ['jab', 'spark', 'pulse', 'zoom_whoosh', 'pop', 'crack', 'glitch_rewind', 'alert', 'ding']`
  - `engine/core/random.mjs`: `hashString(str) -> uint32`, `mulberry32(seed) -> () => number`, `seededValue(seed, index) -> number` (pure `[0, 1)`)
  - `engine/core/easing.mjs`: `clamp(v, min, max)`, `lerp(a, b, t)`, `easeInOut(t)`, `easeOutCubic(t)`, `easeInCubic(t)`, `stepProgress(t, steps)`
  - `engine/core/normalize.mjs`: `normalizeEpisode(episode) -> { scenes: NormalizedScene[] }` (normalizes 1-beat shorthand scenes into `beats: [{ id, hudTime, meters, dialogue, ttsText, minDuration, sfxCues }]`)
  - `engine/core/timeline.mjs`: `computeDefaultTiming(meta, episode) -> TimingManifest`, `estimateSpeechDuration(text, lang, speed = 1.0) -> number`, `resolveTimelineState(episode, timing, t) -> TimelineState`
  - `renderer/compute-timing.mjs`: CLI `node renderer/compute-timing.mjs <episodeDir> --out <timing.json> [--estimate-tts]`

- [ ] **Step 1: Write the failing tests (`test/core-timeline.test.mjs`)**

Include tests verifying:
1. `seededValue('tattoo', 7)` is deterministic across calls and `mulberry32(hashString('abc'))` generates identical sequences.
2. `normalizeEpisode` converts a 1-beat shorthand scene (`{ id, hudTime, dialogue, minDuration, draw }`) into `beats: [singleBeat]` while preserving multi-beat scenes (`beats: [b1, b2]`).
3. `computeDefaultTiming` enforces the reading-speed floor (`dialogue.length / 18 + 0.7` seconds when `dialogue` is non-empty so viewers can read comfortably) and preserves exact `minDuration` for empty-dialogue transition beats.
4. `estimateSpeechDuration` estimates VI (~180 syllables/min ≈ 3.0 words/s) and EN (~150 words/min ≈ 2.5 words/s) scaled by `1 / speed`.
5. **[Review Focus #2]** `resolveTimelineState(episode, timing, t)` called out-of-order (`12.5 → 0.0 → 12.5`) returns deep-equal objects, accurately interpolates `meters` (`from → to` across `beatProgress`), computes `speechProgress` strictly inside `[speechStart, speechEnd]`, and sets `isSpeaking = false` and `speechProgress = beatProgress` when `speechStart === null`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/core-timeline.test.mjs`
Expected: FAIL with module-not-found errors for `engine/core/*.mjs`.

- [ ] **Step 3: Implement `constants.mjs`, `random.mjs`, `easing.mjs`, `normalize.mjs`, `timeline.mjs`, and `renderer/compute-timing.mjs`**

- `constants.mjs`: exports frozen dimension, timing, `MUSIC_MOODS`, and `SFX_NAMES` constants shared across `engine`, `audio`, and `renderer`.
- `random.mjs`: FNV-1a 32-bit `hashString`, stateless `seededValue(seed, index)` mixing `(hash + index * 0x9e3779b1)` through splitmix32 finalizer.
- `timeline.mjs`:
  - Consumes `PAD_BEFORE`, `PAD_AFTER`, `MAX_READ_CPS` from `constants.mjs`.
  - `computeDefaultTiming(meta, episode, { estimateTts = false } = {})` produces exact `timing.json` contract (`episodeSlug`, `fps`, `ttsEnabled`, `totalDuration`, `scenes[].{ id, start, end, beats[].{ id, start, end, speechStart, speechEnd, wavFile } }`).
  - `resolveTimelineState(episode, timing, t)` clamps `t` into `[0, max(0, totalDuration - 1e-6)]`, locates active scene and beat purely from `timing.scenes`, interpolates each meter `lerp(m.from, m.to, beatProgress)`, and computes `speechProgress` (`0` before `speechStart`, linear `0..1` during `[speechStart, speechEnd]`, `1` after `speechEnd`; falls back to `clamp(beatProgress / 0.78, 0, 1)` when TTS is disabled).
- `renderer/compute-timing.mjs`: loads `meta.json` + dynamic `import()` of `scenes.mjs`, writes JSON to `--out` (or prints summary table with `--estimate-tts`).

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/core-timeline.test.mjs`
Expected: PASS (all assertions green).

- [ ] **Step 5: Commit**

```bash
git add engine/core/constants.mjs engine/core/random.mjs engine/core/easing.mjs engine/core/normalize.mjs engine/core/timeline.mjs renderer/compute-timing.mjs test/core-timeline.test.mjs
git commit -m "feat(engine): add shared constants, pure PRNG, multi-beat normalizer, and timeline resolver"
```

---

### Task 3: 16-bit Pixel-Art Graphics Toolkit (`engine/gfx/`)

**Files:**
- Create: `engine/gfx/palettes.mjs`
- Create: `engine/gfx/pixel-buffer.mjs`
- Create: `engine/gfx/sprites.mjs`
- Create: `engine/gfx/surfaces.mjs`
- Create: `engine/gfx/particles.mjs`
- Create: `engine/gfx/camera.mjs`
- Create: `engine/gfx/index.mjs`
- Test: `test/gfx.test.mjs`

**Interfaces:**
- Consumes: `engine/core/random.mjs`, `engine/core/easing.mjs`
- Produces (`engine/gfx/index.mjs` re-exports + creates bound `gfx` toolkit for `180×320`):
  - `PALETTES`: 5 named 3-tone SNES/GBA palettes (`medical_anatomy`, `cosmic_space`, `tech_circuit`, `chemistry_heat`, `nature_earth`), each providing `bg`, `bgDark`, `outline`, `accent`, `hudBg`, `hudBorder`, `tones: { primary, secondary, skin, highlight, danger }` where each tone has `{ shadow, mid, highlight }`.
  - `getPalette(nameOrObj) -> Palette`
  - `BAYER_4X4`, `ditherFill(buf, x, y, w, h, colorA, colorB, ratio)`
  - `PixelBuffer(width = 180, height = 320)`: `setPixel`, `fillRect`, `drawLine`, `fillCircle`, `drawPolygon`, `applyAutoOutline(outlineHex)`, `applyThreeToneShading({ lightDir, shadowHex, midHex, highlightHex })`, `rasterizePath({ drawPathFn, fillHex, outlineHex, shadeTone })` (hard-alpha threshold `>= 128`, zero anti-aliasing, auto-outline + directional 3-tone shading), `blitToContext(ctx)`
  - `drawSpriteGrid(buf, gridRows, paletteMap, x, y, { scale = 1, flipX = false, outlineHex })` and `selectSpriteFrame(frames, t, fps = 6)`
  - `drawOrganicSurface(buf, kind, rect, palette, t, seed)` supporting `'epidermis_bricks'`, `'collagen_waves'`, `'blood_vessel'`, `'skin_pores'`, `'circuit_grid'`, `'starfield_dither'`
  - Stateless particles: `sampleParticleBurst({ seed, t, originX, originY, count, speed, gravity, life }) -> Particle[]`, `sampleFlowAlongPath({ seed, t, points, count, speed }) -> Point[]`, `sampleFloatingFlakes({ seed, t, bounds, count, vy }) -> Flake[]`, `drawRadarPulse(buf, cx, cy, maxR, progress, color)`
  - Camera & transitions: `computeCameraTransform({ zoom, panX, panY, shakeAmp, t, seed }) -> { scale, tx, ty }`, `drawZoomDiveTransition(buf, progress, palette, seed)`, `applyGlitchRewind(buf, frame0Pixels, progress, seed)`

- [ ] **Step 1: Write the failing tests (`test/gfx.test.mjs`)**

Include tests verifying:
1. All 5 preset palettes exist and every tone object defines valid `#rrggbb` `shadow`, `mid`, `highlight` plus `outline`.
2. `PixelBuffer`: `applyAutoOutline` adds 1px outline pixels strictly around opaque neighbors without mutating interior pixels; `ditherFill` with `ratio = 0.5` produces exact 50% checkerboard pixel counts across `8×8`.
3. `rasterizeHardAlpha(rgbaBytes, width, height)` thresholds semi-transparent pixels (`alpha < 128 → 0`, `alpha >= 128 → 255`) so zero blurred anti-aliased edges remain.
4. `drawSpriteGrid` renders a 4×4 ASCII matrix with `flipX: true` horizontally mirrored and maps `'.'` as transparent.
5. **[Review Focus #2]** `sampleParticleBurst`, `sampleFlowAlongPath`, `sampleFloatingFlakes`, and `computeCameraTransform` return deep-identical results when queried out of order (`t = 3.2 → 0.5 → 3.2`), proving zero stateful drift across parallel `seek2mp4` workers.
6. `applyGlitchRewind` converges cleanly to `frame0Pixels` at `progress = 1.0` for seamless looping.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/gfx.test.mjs`
Expected: FAIL with module-not-found errors for `engine/gfx/*.mjs`.

- [ ] **Step 3: Implement `palettes.mjs`, `pixel-buffer.mjs`, `sprites.mjs`, `surfaces.mjs`, `particles.mjs`, `camera.mjs`, and `index.mjs`**

- Implement `PixelBuffer` on `Uint8ClampedArray(width * height * 4)` so every pixel-level operation (`ditherFill`, `applyAutoOutline`, `applyThreeToneShading`, `applyGlitchRewind`, `drawSpriteGrid`, `drawOrganicSurface`) works identically in both Node unit tests (no browser DOM needed!) and browser HTML5 Canvas (`ctx.putImageData`).
- Provide `rasterizeHardAlpha` as a pure Uint8ClampedArray pass used by `rasterizePath` (which draws vector paths on an offscreen `180×320` Canvas2D context in browser, reads `ImageData`, strips anti-aliasing via hard alpha threshold `128`, applies directional 3-tone shading from top-left `(-1, -1)` distance-to-edge, and adds a 1px dark outline).

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/gfx.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add engine/gfx/ test/gfx.test.mjs
git commit -m "feat(gfx): add 16-bit palettes, pixel buffer, dithering, sprites, organic surfaces, and stateless particles"
```

---

### Task 4: 16-bit RPG UI Layer, Safe Zone & `player.html` (`seek2mp4` + Interactive Web Player)

**Files:**
- Create: `engine/ui/safe-zone.mjs`
- Create: `engine/ui/hud.mjs`
- Create: `engine/ui/dialogue.mjs`
- Create: `engine/ui/callouts.mjs`
- Create: `engine/ui/index.mjs`
- Create: `engine/core/surface.mjs`
- Create: `engine/player.mjs`
- Create: `engine/player.html`
- Test: `test/ui-and-player.test.mjs`

**Interfaces:**
- Consumes: `engine/core/{constants.mjs,normalize.mjs,timeline.mjs}`, `engine/gfx/index.mjs`
- Produces:
  - `engine/ui/safe-zone.mjs`: re-exports dimension constants from `constants.mjs`, `SAFE_ZONE = { left: 48, top: 180, right: 920, bottom: 1560 }` (in `1080×1920` coords) and `SAFE_ZONE_TEXT = { left: 16, top: 60, right: 306, bottom: 520 }` (in `360×640` coords), `isRectInsideSafeZone(rect, space = 'output') -> boolean`, `drawSafeZoneOverlay(textCtx)`
  - `engine/ui/dialogue.mjs`: `DIALOGUE_BOX_TEXT_RECT` (inside `SAFE_ZONE_TEXT`), `MAX_DIALOGUE_LINES = 3`, `wrapDialogueText(text, maxCharsPerLine = 26) -> { lines: string[], overflows: boolean }`, `sliceTypewriterText(text, progress) -> { visibleText: string, complete: boolean }`, `drawDialogueBox(textCtx, { text, progress, t, palette })`
  - `engine/ui/hud.mjs`: `drawHud(textCtx, { hudTime, meters, palette })` (anchored strictly inside `SAFE_ZONE_TEXT` top-left: `x = 18, y = 64`)
  - `engine/ui/callouts.mjs`: `drawCallouts(textCtx, callouts, palette)` (converts `180×320` target coords to `360×640`, clamps label placement inside `SAFE_ZONE_TEXT`, draws 1px leader line + dot + outlined label)
  - `engine/core/surface.mjs`: `createStageCompositor(canvas)` combining `180×320` pixel canvas (`6×` nearest-neighbor) + `360×640` text canvas (`3×` nearest-neighbor) onto `1080×1920`
  - `engine/player.html` + `engine/player.mjs`: loads `?episode=<slug>&timing=<url>&render=1&safeZone=1` via relative paths (`timing` resolved via `new URL(timingParam, window.location.href)`, supporting both `/__timing.json` on local HTTP server and `../assets/<slug>-timing.json` under `/super-dog/` GitHub Pages); exposes `window.ready`, `window.seek(t)`, and `window.__fx = { bridge: 1, ready, duration, fps, seek, play, pause }`

- [ ] **Step 1: Write the failing tests (`test/ui-and-player.test.mjs`)**

Include tests verifying:
1. Exact Safe Zone coordinates: `SAFE_ZONE` equals `{ left: 48, top: 180, right: 920, bottom: 1560 }` on `1080×1920`, and `DIALOGUE_BOX_TEXT_RECT` converted `×3` lies strictly inside `SAFE_ZONE` (`bottom * 3 <= 1560`).
2. **[Review Focus #1]** `wrapDialogueText` with normal Vietnamese multi-diacritic text (`"TẾ BÀO DỌN DẸP ĂN MỰC NHƯNG KHÔNG PHÁ ĐƯỢC."`) fits within `<= 3` lines (`overflows === false`), while an overly long Vietnamese string (`"NHỮNG TẾ BÀO ĐẠI THỰC BÀO ĐANG LIÊN TỤC BẢO VỆ LỚP BIỂU BÌ VÀ HẠ BÌ CỦA BẠN SUỐT HÀNG CHỤC NĂM TRỜI KHÔNG NGỪNG NGHỈ"`) returns `overflows === true` so `validate-episode.mjs` catches it before push.
3. `sliceTypewriterText` slices by Unicode code points/graphemes cleanly without splitting surrogate pairs and flips `complete: true` at `progress >= 0.999`.
4. `engine/player.html` links `./fonts/fonts.css` and `./player.mjs` via relative paths (compatible with `/super-dog/` GitHub Pages base path) and hides `#controls` when `render=1` is present.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/ui-and-player.test.mjs`
Expected: FAIL with missing `engine/ui/*` and `engine/player.html`.

- [ ] **Step 3: Implement `engine/ui/*.mjs`, `engine/core/surface.mjs`, `engine/player.mjs`, and `engine/player.html`**

- `dialogue.mjs`: uses `'Fusion Pixel'` at integer `12px` (or `18px` / `24px` exact multiples of 12px on `360×640` grid — `12px` on `360×640` scales `3×` to crisp `36px` on `1080×1920`!), double pixel border (white outer + cyan inner), dark navy-teal gradient fill, pixel drop shadow, blinking golden `▼` indicator when `complete === true`.
- `hud.mjs`: uses `'VT323'` on `360×640`, renders pixel icon (`▶` / `▶▶` / `◀◀`) + chronological label + 1–2 animated RPG status bars.
- `player.mjs`: initializes `window.__fx = { bridge: 1, ready: false, duration: 0, fps: 30 }`; loads `../episodes/${slug}/meta.json`, `../episodes/${slug}/scenes.mjs`, optional `timing` URL resolved via `new URL(timingParam, window.location.href)` (or computes default timing via `computeDefaultTiming`), awaits `document.fonts.ready`, pre-renders frame `0` pixel snapshot for `glitch_rewind` loops, defines pure `seek(t)`, marks `window.__fx.ready = true`, resolves `window.ready`. In non-render mode (`render !== '1'`), enables interactive Play/Pause/Scrubber controls with `requestAnimationFrame`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/ui-and-player.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add engine/ui/ engine/core/surface.mjs engine/player.mjs engine/player.html test/ui-and-player.test.mjs
git commit -m "feat(ui): add RPG HUD, Vietnamese JRPG dialogue box, safe zone, and seek2mp4 player"
```

---

### Task 5: Local Ephemeral HTTP Server, Episode Validator & Keyframe Previewer (Chrome Headless)

**Files:**
- Create: `renderer/http-server.mjs`
- Create: `renderer/validate-episode.mjs`
- Create: `renderer/preview-keyframes.mjs`
- Test: `test/validator-and-preview.test.mjs`

**Interfaces:**
- Consumes: `engine/core/{constants.mjs,normalize.mjs,timeline.mjs}`, `engine/gfx/palettes.mjs`, `engine/ui/{dialogue.mjs,safe-zone.mjs}`
- Produces:
  - `renderer/http-server.mjs`: `startStaticServer({ rootDir, extraFiles = {} }) -> Promise<{ url: string, port: number, close: () => Promise<void> }>` (serves ESM `.mjs` with `application/javascript`, `.woff2`, `.ttf`, `.json`, `.html` on `127.0.0.1:0`, blocks path traversal `..`)
  - `renderer/validate-episode.mjs`: `validateEpisode(episodeDir) -> Promise<{ ok: boolean, errors: string[], warnings: string[], summary: { totalDuration: number, estimatedTtsDuration: number, beats: Array } }>` + CLI `node renderer/validate-episode.mjs <episodeDir>`
  - `renderer/preview-keyframes.mjs`: `findChromeBinary(env = process.env) -> string`, `captureKeyframes({ episodeDir, outDir, count = 6, safeZone = false, timingPath = null }) -> Promise<string[]>` + CLI `node renderer/preview-keyframes.mjs <episodeDir> [--out <dir>] [--count 6] [--safe-zone]`

- [ ] **Step 1: Write the failing tests (`test/validator-and-preview.test.mjs`)**

Include tests verifying:
1. `startStaticServer` binds `127.0.0.1` on an ephemeral port, serves `.mjs` with `application/javascript`, serves virtual `extraFiles` (`/tmp-timing.json`), rejects `/../etc/passwd` with `403`, and cleanly closes.
2. `validateEpisode` passes a valid temp fixture episode and fails loudly on: missing `meta.json` fields, invalid `lang` (not `'vi'|'en'`), unknown `palette` or `musicMood`, unknown `sfxCues[].name`, **[Review Focus #1]** Vietnamese dialogue exceeding `MAX_DIALOGUE_LINES`, missing `draw()` function, or non-numeric `minDuration <= 0`.
3. `findChromeBinary` respects `CHROME_BIN`, falls back to `/usr/bin/google-chrome`, and throws an actionable message when none exist.
4. Integration smoke test on devbox: `captureKeyframes` renders 2 real PNG screenshots (`1080×1920`, valid PNG signature `\x89PNG`) from a minimal temp episode via `startStaticServer` + `/usr/bin/google-chrome` (skipping gracefully only if Chrome is absent).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/validator-and-preview.test.mjs`
Expected: FAIL with missing `renderer/http-server.mjs`, `renderer/validate-episode.mjs`, `renderer/preview-keyframes.mjs`.

- [ ] **Step 3: Implement `http-server.mjs`, `validate-episode.mjs`, and `preview-keyframes.mjs`**

- `http-server.mjs`: pure Node `node:http` + `node:fs/promises`, explicit MIME map (`.html`, `.mjs`, `.js`, `.css`, `.json`, `.woff2`, `.ttf`, `.png`, `.svg`).
- `validate-episode.mjs`: validates `meta.json` against exact contract (`slug`, `title`, `topic`, `lang`, `fps`, `palette`, `musicMood`, `tts`, `shortCopy`), checks `musicMood` against `MUSIC_MOODS` and `sfxCues[].name` against `SFX_NAMES` from `constants.mjs`, normalizes `scenes.mjs`, checks every beat's dialogue wrap overflow via `wrapDialogueText`, checks `sfxCues[].at` in `[0, 1]`, checks `meters[].from/to` in `[0, 1]`, checks pure `resolveTimelineState` across reversed timestamps, prints beat-by-beat table including `ttsText` and estimated speech duration.
- `preview-keyframes.mjs`: spawns headless Chrome with `--headless=new --disable-gpu --no-sandbox --remote-debugging-port=0` and uses Node 22 built-in `WebSocket` CDP client to call `Runtime.evaluate('window.ready')`, then loops `window.seek(t)` + `Page.captureScreenshot` at `1080×1920` viewport with `deviceScaleFactor: 1` — zero Playwright/Puppeteer npm packages required! Always closes Chrome and ephemeral HTTP server in `finally`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/validator-and-preview.test.mjs`
Expected: PASS (including real PNG capture via `/usr/bin/google-chrome`!).

- [ ] **Step 5: Commit**

```bash
git add renderer/http-server.mjs renderer/validate-episode.mjs renderer/preview-keyframes.mjs test/validator-and-preview.test.mjs
git commit -m "feat(renderer): add ephemeral HTTP server, episode validator, and Chrome CDP keyframe previewer"
```

---

### Task 6: Procedural 16-bit Chiptune & SFX Audio Engine + FFmpeg Mixer (`audio/synth16bit.mjs`)

**Files:**
- Create: `audio/synth16bit.mjs`
- Test: `test/synth16bit.test.mjs`

**Interfaces:**
- Consumes: `engine/core/{constants.mjs,random.mjs}`, `timing.json` contract (`scenes[].beats[].{ start, end, speechStart, speechEnd, wavFile }`), `meta.json` (`musicMood`, `tts.enabled`), `scenes.mjs` (`sfxCues`, `dialogue`)
- Produces (`audio/synth16bit.mjs`):
  - `SAMPLE_RATE = 48000`, re-exports `MUSIC_MOODS`, `SFX_NAMES` from `engine/core/constants.mjs`
  - `synthesizeBedAndSfx({ episode, timing, musicMood, ttsEnabled }) -> { musicPcm: Float32Array, sfxPcm: Float32Array, sampleRate: 48000 }`
  - `encodeWavMono16(samples: Float32Array, sampleRate = 48000) -> Buffer`
  - `buildDuckingVolumeExpr(speechWindows: Array<{ start: number, end: number }>, duckDb = -9) -> string`
  - `buildMixFfmpegArgs({ musicWav, sfxWav, speechClips, outM4a, ttsEnabled }) -> string[]`
  - CLI: `node audio/synth16bit.mjs --episode <dir> --timing <timing.json> --out <soundtrack.m4a> [--tts-dir <dir>] [--wav-only]`

- [ ] **Step 1: Write the failing tests (`test/synth16bit.test.mjs`)**

Include tests verifying:
1. `synthesizeBedAndSfx` produces exact `Math.ceil(timing.totalDuration * 48000)` samples for all 4 `MUSIC_MOODS` with finite peak in `(0.02, 0.95]` (non-silent, non-clipping).
2. Every SFX name in `SFX_NAMES` generates non-zero audio around its `beat.start + cue.at * beatDuration` cue window.
3. Typewriter blips are generated when `ttsEnabled === false` and completely suppressed when `ttsEnabled === true`.
4. **[Review Focus #3]** `buildDuckingVolumeExpr` ignores beats where `speechStart === null` (transition beats) and emits FFmpeg `volume` expression lowering music by `9 dB` (`~0.355` linear gain) strictly inside valid `[speechStart, speechEnd]` windows.
5. `encodeWavMono16` outputs a valid 44-byte RIFF/WAVE header (`RIFF`, `WAVE`, `fmt `, `48000` Hz, `16`-bit PCM, mono) matching exact byte length.
6. `buildMixFfmpegArgs` includes `loudnorm=I=-14:TP=-1.0:LRA=11`, AAC `192k`, `48000` Hz, and proper `adelay` offsets for each speech clip.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/synth16bit.test.mjs`
Expected: FAIL with missing `audio/synth16bit.mjs`.

- [ ] **Step 3: Implement `audio/synth16bit.mjs`**

- Implement clean 1-pole IIR low-pass filter (`applyLowPass(buf, cutoffHz, sr)`):
  - Channel 1 (Warm Triangle Bass): filtered at `600 Hz`, gentle 4–8 bar chord progression per mood.
  - Channel 2 (Soft Pulse 25% Pad/Arpeggio): soft ADSR envelope, filtered at `2600 Hz` (leaving 1–4 kHz clear for TTS speech clarity).
  - Channel 3 (Lo-Fi SNES Percussion): soft sine-drop kick + short filtered noise hi-hat.
- Implement deterministic seeded noise for SFX (using `hashString`/`mulberry32`) so audio synthesis is 100% reproducible.
- Mix `music.wav` + `sfx.wav` + positioned TTS clips via FFmpeg `filter_complex` with `buildDuckingVolumeExpr` (`-9 dB` during speech) and final `loudnorm=I=-14:TP=-1.0:LRA=11` to `soundtrack.m4a`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/synth16bit.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add audio/synth16bit.mjs test/synth16bit.test.mjs
git commit -m "feat(audio): add 3-channel 16-bit PCM synth, SFX library, and FFmpeg ducking mixer"
```

---

### Task 7: Bilingual CPU/ONNX TTS Pipeline — `VieNeu-TTS v3 Turbo` (VI) + `Kokoro-82M` (EN)

**Files:**
- Create: `audio/requirements-vi.txt`
- Create: `audio/requirements-en.txt`
- Create: `audio/download_kokoro_models.py`
- Create: `audio/tts.py`
- Create: `audio/voices/README.md`
- Test: `test/test_tts.py`

**Interfaces:**
- Consumes: `episodes/<slug>/meta.json`, normalized beat export JSON (`beats[].{ sceneId, beatId, text, minDuration }`)
- Produces:
  - `audio/requirements-vi.txt`: pins `vieneu==3.9.0`, `onnxruntime>=1.20.1,<2.0`, `soundfile>=0.12.1`
  - `audio/requirements-en.txt`: pins `kokoro-onnx==0.6.1`, `onnxruntime>=1.20.1,<2.0`, `soundfile>=0.12.1`, `scipy>=1.13.0`
  - `audio/download_kokoro_models.py`: `KOKORO_FILES` with exact URLs + SHA-256 digests (`beb0d184...`, `bca610b8...`), `verify_sha256(path, expected) -> bool`, `ensure_kokoro_models(cache_dir) -> tuple[Path, Path]` + CLI `--cache-dir <dir>`
  - `audio/tts.py`: `select_engine(lang) -> "vieneu" | "kokoro"`, `resample_to_48k(samples, orig_sr) -> list[float] | np.ndarray`, `synthesize_episode_tts(meta, scenes_spec, out_dir, synth_fn=None) -> dict` (writes 48 kHz WAVs + `timing.json`), CLI `python3 audio/tts.py --episode-json <path> --meta <meta.json> --out-dir <dir> --timing-out <timing.json> [--kokoro-cache <dir>]`

- [ ] **Step 1: Write the failing Python tests (`test/test_tts.py`)**

Using Python built-in `unittest` (zero external test dependency on devbox!):
1. `test_select_engine_routes_by_lang`: `'vi' -> 'vieneu'`, `'en' -> 'kokoro'`, unknown language raises `ValueError`.
2. `test_verify_sha256_accepts_match_and_rejects_corruption`: writes a temp file, checks valid SHA-256 passes and tampered byte fails.
3. `test_synthesize_episode_stretches_beat_with_exact_padding`: passes a mock `synth_fn` returning 4.0s of 48 kHz audio for a beat with `minDuration = 3.0`; asserts `beat.end - beat.start == 4.7` (`4.0 + 0.25 + 0.45`), `speechStart == beat.start + 0.25`, `speechEnd == beat.start + 4.25`.
4. **[Review Focus #3]** `test_empty_dialogue_transition_beat_skips_tts`: passes a scene containing a transition beat with `text: "   "` and `minDuration: 1.8`; asserts `synth_fn` is NOT called for that beat, beat duration stays `1.8`, and `speechStart is None`, `speechEnd is None`, `wavFile is None`.
5. `test_vieneu_enforces_fp32_precision`: verifies the `VieNeuAdapter` constructs `Vieneu(mode="v3turbo", precision="fp32")` (never `int8`).
6. `test_kokoro_resamples_24k_to_48k`: verifies `resample_to_48k` doubles length accurately for 24 kHz → 48 kHz mono float arrays (using `scipy.signal.resample_poly` when available and pure-Python linear interpolation fallback so local devbox tests need zero pip installs).

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m unittest discover -s test -p "test_*.py" -v`
Expected: FAIL with `ModuleNotFoundError` for `audio.tts` and `audio.download_kokoro_models`.

- [ ] **Step 3: Implement `requirements-vi.txt`, `requirements-en.txt`, `download_kokoro_models.py`, `tts.py`, and `audio/voices/README.md`**

- `download_kokoro_models.py`: downloads to temp `.part`, verifies SHA-256 before atomic `os.replace`, retries up to 3 times with backoff on transient network failures, skips download if existing cached file passes SHA-256.
- `tts.py`:
  - Lazy-imports `vieneu` only inside `VieNeuAdapter` (`mode="v3turbo"`, `precision="fp32"`, defaults to `voice="Hải Đăng"`, supports `ref_audio` when provided) and lazy-imports `kokoro_onnx` only inside `KokoroAdapter` (defaults to `voice="af_heart"`, `lang="en-us"`, resamples 24 kHz → 48 kHz via `resample_to_48k`).
  - Writes clean 16-bit 48 kHz WAV via stdlib `wave` + `array('h')` so unit tests run with pure stdlib Python on the devbox!
- `audio/voices/README.md`: explicitly documents that `super-dog` is a Public repo and only CC0 / explicitly public voice samples may ever be placed here.

- [ ] **Step 4: Run tests to verify pass**

Run: `python3 -m unittest discover -s test -p "test_*.py" -v`
Expected: PASS (all 6+ tests green).

- [ ] **Step 5: Commit**

```bash
git add audio/requirements-vi.txt audio/requirements-en.txt audio/download_kokoro_models.py audio/tts.py audio/voices/README.md test/test_tts.py
git commit -m "feat(audio): add bilingual VieNeu-TTS v3 Turbo and Kokoro-82M ONNX CPU pipeline"
```

---

### Task 8: CI E2E Render Orchestrator & `ffprobe` Output Verifier

**Files:**
- Create: `renderer/verify-mp4.mjs`
- Create: `renderer/render-episode.mjs`
- Test: `test/render-and-verify.test.mjs`

**Interfaces:**
- Consumes: `renderer/http-server.mjs`, `renderer/compute-timing.mjs`, `renderer/validate-episode.mjs`, `audio/synth16bit.mjs`, `audio/tts.py`, `renderer/ci-deps/node_modules/.bin/seek2mp4`
- Produces:
  - `renderer/verify-mp4.mjs`: `parseVolumeDetect(stderr) -> { meanVolumeDb: number | null, maxVolumeDb: number | null }`, `evaluateMp4Probe({ probeJson, fileSizeBytes, meanVolumeDb, expectedDuration, expectedFps = 30 }) -> { ok: boolean, errors: string[] }`, `verifyMp4File({ mp4Path, timingPath }) -> Promise<{ ok: boolean, errors: string[] }>` + CLI `node renderer/verify-mp4.mjs <mp4> --timing <timing.json>`
  - `renderer/render-episode.mjs`: `buildRenderPlan({ episodeDir, outDir, meta, ciDepsDir }) -> RenderPlan`, `renderEpisode({ episodeDir, outDir, ttsOverride, langOverride, voiceOverride }) -> Promise<{ mp4Path, thumbPath, timingPath }>` + CLI `node renderer/render-episode.mjs <episodeDir> --out-dir <dir> [--tts on|off] [--lang vi|en] [--voice <name>]`

- [ ] **Step 1: Write the failing tests (`test/render-and-verify.test.mjs`)**

Include tests verifying:
1. `parseVolumeDetect` extracts `-14.2` from FFmpeg `mean_volume: -14.2 dB` output and returns `null` when absent.
2. **[Review Focus #4]** `evaluateMp4Probe` passes a valid `1080×1920`, `h264`, `30/1` fps, `aac`, `48000` Hz, `36.4s` (within `±0.25s`), `2.5 MB`, `-15.0 dB` payload, and fails with explicit errors for each failure mode:
   - Missing audio stream
   - Silent audio (`meanVolumeDb: -75.0 <= -60`)
   - Wrong resolution (`720×1280`)
   - Wrong FPS (`60/1` when expecting `30`)
   - Duration drift `> 0.25s` (`37.0s` vs `36.4s`)
   - File too small (`<= 100 KB`)
3. `buildRenderPlan` resolves `seek2mp4` binary inside `renderer/ci-deps/node_modules/.bin/seek2mp4`, passes `--width 1080 --height 1920 --fps 30 --query render=1`, and routes to `audio/tts.py` iff effective `tts.enabled === true`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/render-and-verify.test.mjs`
Expected: FAIL with missing `renderer/verify-mp4.mjs` and `renderer/render-episode.mjs`.

- [ ] **Step 3: Implement `renderer/verify-mp4.mjs` and `renderer/render-episode.mjs`**

- `verify-mp4.mjs`: runs `ffprobe -v error -show_format -show_streams -of json <mp4>` and `ffmpeg -i <mp4> -af volumedetect -f null -`, feeds results into pure `evaluateMp4Probe`, exits non-zero with itemized failure reasons if `!ok`.
- `render-episode.mjs`:
  1. Validates episode (`validateEpisode`), supports `--tts on|off`, `--lang`, `--voice` runtime overrides (so CI can verify all 3 modes cleanly via `workflow_dispatch` without editing git files!).
  2. Runs either `audio/tts.py` (passing exported beat manifest JSON) or `computeDefaultTiming` → writes `<outDir>/<slug>-timing.json`.
  3. Runs `audio/synth16bit.mjs` → `<tmpDir>/soundtrack.m4a`.
  4. Starts `startStaticServer({ rootDir, extraFiles: { '/__timing.json': timingJsonText } })` on `127.0.0.1:0` inside `try/finally`.
  5. Runs `seek2mp4 render "http://127.0.0.1:${port}/engine/player.html?episode=${slug}&timing=/__timing.json&render=1" -o <tmpDir>/video-only.mp4 --width 1080 --height 1920 --fps 30 --duration <totalDuration>`.
  6. Muxes video + audio via `ffmpeg -y -i video-only.mp4 -i soundtrack.m4a -c:v copy -c:a copy -movflags +faststart <outDir>/<slug>.mp4`.
  7. Extracts thumbnail `<outDir>/<slug>-thumb.png` at ~25% of `totalDuration` (`-frames:v 1`).
  8. Runs `verifyMp4File` and throws if verification fails.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/render-and-verify.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add renderer/verify-mp4.mjs renderer/render-episode.mjs test/render-and-verify.test.mjs
git commit -m "feat(renderer): add ffprobe MP4 verifier and CI E2E render orchestrator"
```

---

### Task 9: Mobile-First 16-bit GitHub Pages Gallery (`site/`) & Static Site Builder

**Files:**
- Create: `site/index.html`
- Create: `site/style.css`
- Create: `site/app.js`
- Create: `site/build-site.mjs`
- Test: `test/site-builder.test.mjs`

**Interfaces:**
- Consumes: `episodes/*/meta.json`, `engine/`, GitHub Releases metadata JSON (via `gh api` or injectable `releases` array for tests)
- Produces:
  - `site/build-site.mjs`: `buildEpisodesCatalog({ episodes, releases, repoSlug, basePath = '/super-dog' }) -> CatalogEntry[]`, `buildStaticSite({ rootDir, outDir, releases, repoSlug, basePath }) -> Promise<{ count: number, catalogPath: string }>` + CLI `node site/build-site.mjs --out _site --repo qu4nc0d3r/super-dog [--base-path /super-dog] [--releases-json <file>]`
  - `_site/` staged directory containing `index.html`, `style.css`, `app.js`, `episodes.json`, `engine/`, `episodes/`, and any downloaded `assets/<slug>-thumb.png` + `assets/<slug>-timing.json`

- [ ] **Step 1: Write the failing tests (`test/site-builder.test.mjs`)**

Include tests verifying:
1. `buildEpisodesCatalog` merges `episodes/*/meta.json` with matching `ep-<slug>` Releases (attaching direct `mp4Url`, `thumbUrl`, `timingUrl`, `publishedAt`, `shortCopy`), sorts newest first, and handles episodes with no Release yet gracefully (`mp4Url: null`, interactive player still linked!).
2. **[Review Focus #5]** `buildStaticSite` preserves all previously released episodes when rebuilding `_site/` (e.g., on an `engine/`-only or `site/`-only push) and writes valid relative/basePath URLs under `/super-dog/` (never hardcoded `localhost` or broken root `/` links).
3. `site/index.html` & `site/app.js` render the 3 explicit mobile actions per episode (**Tải MP4 trực tiếp**, **Xem tương tác ngay**, **Copy Caption & Hashtags**) plus an explicit `<video>` inline-playback fallback message for iOS Safari.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/site-builder.test.mjs`
Expected: FAIL with missing `site/*`.

- [ ] **Step 3: Implement `site/build-site.mjs`, `site/index.html`, `site/style.css`, and `site/app.js`**

- `build-site.mjs`: copies `site/{index.html,style.css,app.js}`, `engine/`, and `episodes/` into `_site/`, fetches/copies `<slug>-thumb.png` and `<slug>-timing.json` from Releases into `_site/assets/` when running in CI (so `player.html` loads `timing.json` same-origin with zero GitHub Release CORS issues!), and writes `_site/episodes.json`.
- `site/index.html` + `style.css` + `app.js`: crisp 16-bit dark-navy retro RPG card layout designed for 1-handed mobile use (`>= 44px` tap targets), loads bundled `engine/fonts/fonts.css`, renders thumbnail, language & TTS badges, **Tải MP4 trực tiếp** (`<a href="${ep.mp4Url}" target="_blank" rel="noopener">`), **Xem tương tác ngay** (`./engine/player.html?episode=${ep.slug}${ep.timingRelFromEngine ? `&timing=${encodeURIComponent(ep.timingRelFromEngine)}` : ''}` where `timingRelFromEngine` is `../assets/${ep.slug}-timing.json`), **Copy Caption & Hashtags** (`navigator.clipboard.writeText` with toast feedback), and expandable `<video playsinline controls preload="none">` with `onerror` fallback hint directing iOS Safari users to Interactive View / Direct Download.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/site-builder.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add site/ test/site-builder.test.mjs
git commit -m "feat(site): add mobile-first 16-bit GitHub Pages gallery and static site builder"
```

---

### Task 10: Antigravity `/video16bit` Plugin/Skill & Reference Verification Episodes

**Files:**
- Create: `.agents/plugins/video16bit/plugin.json`
- Create: `.agents/plugins/video16bit/rules/AGENTS.md`
- Create: `.agents/plugins/video16bit/skills/video16bit/SKILL.md`
- Create: `.agents/plugins/video16bit/skills/video16bit/references/art-and-audio-guide.md`
- Create: `episodes/tattoo-ink-skin/meta.json`
- Create: `episodes/tattoo-ink-skin/scenes.mjs`
- Create: `episodes/black-hole-evaporation/meta.json`
- Create: `episodes/black-hole-evaporation/scenes.mjs`
- Test: `test/plugin-and-demo.test.mjs`

**Interfaces:**
- Consumes: `engine/`, `renderer/validate-episode.mjs`, `renderer/preview-keyframes.mjs`
- Produces:
  - Discoverable Antigravity plugin `.agents/plugins/video16bit/` providing slash skill `/video16bit` (supports both new-topic creation and editing an existing `<slug>`)
  - Complete 6-scene multi-beat Vietnamese reference episode `episodes/tattoo-ink-skin/` matching *Lifeinbits* complexity (`tts.enabled: false` default, `medical_anatomy`, `curious_science`, 3-tone shading + dark outlines + Bayer dithering + organic surfaces + gloved hand SVG-to-pixel + multi-frame macrophage sprites + `SƯNG` meter + callouts + `zoom_dive` + `glitch_rewind`)
  - Concise 4-scene English verification episode `episodes/black-hole-evaporation/` (`lang: "en"`, `tts.enabled: true`, `voice: "af_heart"`, `palette: "cosmic_space"`, `musicMood: "cosmic_wonder"`, including English digits/units like `"100%"` and `"60 billion years"` plus a dialogue-free `zoom_dive` beat to verify Kokoro-82M & Review Focus #3 end-to-end)

- [ ] **Step 1: Write the failing tests (`test/plugin-and-demo.test.mjs`)**

Include tests verifying:
1. `.agents/plugins/video16bit/plugin.json` is valid JSON with `"name": "video16bit"`, and `SKILL.md` has valid YAML frontmatter with `name: video16bit` and non-empty `description`.
2. `SKILL.md` explicitly documents: create mode + edit mode (`sửa tập <slug>`), defaults (`tts: false`, `Hải Đăng` VI / `af_heart` EN), 5-point visual self-audit checklist, 1-step review gate displaying `ttsText` + estimated durations + 4–6 keyframe PNGs, and `auto` flag.
3. `validateEpisode('episodes/tattoo-ink-skin')` returns `ok === true` with `errors: []`, has `>= 6` scenes including at least one multi-beat scene (`beats.length >= 2`), uses `zoom_dive` and `glitch_rewind`, and passes pure out-of-order `seek(t)` evaluation.
4. `validateEpisode('episodes/black-hole-evaporation')` returns `ok === true` with `errors: []`, has `lang === 'en'`, `tts.enabled === true`, and includes a dialogue-free transition beat.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/plugin-and-demo.test.mjs`
Expected: FAIL with missing plugin files and verification episodes.

- [ ] **Step 3: Author the Antigravity plugin `.agents/plugins/video16bit/`**

- `plugin.json`: declares `video16bit` plugin.
- `rules/AGENTS.md`: concise always-on constraints when working in this repo (pure stateless `seek(t)`, 3-tone + dark pixel outline + Bayer dither, Safe Zone, public repo hygiene, zero binary commits).
- `skills/video16bit/SKILL.md`: concise, actionable step-by-step runbook for `/video16bit` (parse args, research topic, author `meta.json` + `scenes.mjs`, run `npm run validate` + `npm run preview -- --safe-zone`, inspect PNGs via `view_file` against the 5-point art checklist, run 1-step user approval unless `auto`, commit & push `episodes/<slug>/`, report Actions/Release/Pages URLs; plus edit-existing-episode flow).
- `references/art-and-audio-guide.md`: concrete recipes & examples for `PALETTES`, `PixelBuffer`, `rasterizePath`, multi-frame ASCII sprites, `drawOrganicSurface`, `SFX_NAMES`, and `MUSIC_MOODS`.

- [ ] **Step 4: Build both verification episodes and visually inspect real keyframe PNGs**

- Write `episodes/tattoo-ink-skin/{meta.json,scenes.mjs}` (full 6-scene Vietnamese multi-beat craft) and `episodes/black-hole-evaporation/{meta.json,scenes.mjs}` (4-scene English cosmic pixel-art episode with `cosmic_space` dithered starfield, accretion disk, Hawking radiation particle pairs, `zoom_dive` & `glitch_rewind`).
- Run `node renderer/validate-episode.mjs episodes/tattoo-ink-skin` and `node renderer/validate-episode.mjs episodes/black-hole-evaporation`.
- Run `node renderer/preview-keyframes.mjs episodes/tattoo-ink-skin --out tmp/preview-tattoo --count 6 --safe-zone` and `node renderer/preview-keyframes.mjs episodes/black-hole-evaporation --out tmp/preview-bh --count 4 --safe-zone`.
- Inspect the generated PNGs visually via `view_file` to verify crisp 6× pixel art, zero broken Vietnamese diacritics, rich shading/texture (no flat programmer art), and 100% Safe Zone compliance — iterate `scenes.mjs` until visually sharp!

- [ ] **Step 5: Run full local test suite to verify pass**

Run: `npm test && python3 -m unittest discover -s test -p "test_*.py" -v`
Expected: PASS (100% of Node + Python tests green).

- [ ] **Step 6: Commit**

```bash
git add .agents/ episodes/tattoo-ink-skin/ episodes/black-hole-evaporation/ test/plugin-and-demo.test.mjs
git commit -m "feat: add /video16bit plugin and bilingual reference verification episodes"
```

---

### Task 11: GitHub Actions CI/CD Workflow & Live Public Repo E2E Verification

**Files:**
- Create: `.github/workflows/render-episode.yml`
- Create: `renderer/detect-changes.mjs` (pure helper determining which episodes to render & whether to deploy Pages on push/dispatch)
- Test: `test/workflow.test.mjs`

**Interfaces:**
- Consumes: `renderer/render-episode.mjs`, `renderer/verify-mp4.mjs`, `site/build-site.mjs`, `audio/download_kokoro_models.py`, `renderer/ci-deps/package-lock.json`, `audio/requirements-{vi,en}.txt`
- Produces:
  - `renderer/detect-changes.mjs`: `classifyChangedFiles(changedPaths: string[]) -> { episodes: string[], deployPages: boolean }` + CLI reading `git diff --name-only` or `--dispatch-slugs` and emitting GitHub Actions outputs (`episodes_json`, `has_episodes`, `deploy_pages`)
  - `.github/workflows/render-episode.yml`: 3-job workflow (`plan` → `render` matrix → `deploy-pages`)

- [ ] **Step 1: Write the failing tests (`test/workflow.test.mjs`)**

Include tests verifying:
1. **[Review Focus #5]** `classifyChangedFiles`:
   - `['episodes/tattoo-ink-skin/scenes.mjs']` → `{ episodes: ['tattoo-ink-skin'], deployPages: true }`
   - `['episodes/ep-a/meta.json', 'episodes/ep-b/scenes.mjs']` → `{ episodes: ['ep-a', 'ep-b'], deployPages: true }`
   - `['engine/gfx/palettes.mjs']` or `['site/app.js']` → `{ episodes: [], deployPages: true }` (skips re-rendering old episodes!)
   - `['README.md']` → `{ episodes: [], deployPages: false }`
2. `.github/workflows/render-episode.yml` contains: `ubuntu-24.04`, `max-parallel: 2`, `fail-fast: false`, `concurrency` with `group: pages-deploy` and `cancel-in-progress: false`, conditional Python/TTS install steps gated on `tts_enabled == 'true'` and `lang == 'vi'` / `lang == 'en'`, `actions/upload-pages-artifact` + `actions/deploy-pages`, `gh release` using tag `ep-${{ matrix.slug }}`, and `workflow_dispatch` inputs (`episode_slug`, `tts_override`, `lang_override`, `voice_override`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/workflow.test.mjs`
Expected: FAIL with missing `renderer/detect-changes.mjs` and `.github/workflows/render-episode.yml`.

- [ ] **Step 3: Implement `renderer/detect-changes.mjs` and `.github/workflows/render-episode.yml`**

- `render-episode.yml` jobs:
  - `plan`: runs `renderer/detect-changes.mjs` to emit JSON array of slugs (`episodes_json`), `has_episodes`, `deploy_pages` (note: on initial root push with no prior commit, treat all `episodes/*/` folders as changed).
  - `render` (`if: needs.plan.outputs.has_episodes == 'true'`, `strategy: { matrix: { slug: fromJson(...) }, max-parallel: 2, fail-fast: false }`):
    - Reads effective `tts_enabled` and `lang` from `episodes/${slug}/meta.json` + any `workflow_dispatch` overrides.
    - Installs `ffmpeg libnss3 libgtk-3-0t64 libgbm1 libasound2t64 libxkbcommon0 libdrm2`.
    - Sets up Node 22 + caches `renderer/ci-deps/package-lock.json` + `~/.cache/electron`, runs `npm ci --prefix renderer/ci-deps` and `renderer/ci-deps/node_modules/.bin/seek2mp4 setup`.
    - If `tts_enabled == 'true' && lang == 'vi'`: sets up Python 3.12, caches `.venv-vi` + `~/.cache/huggingface` keyed by `hashFiles('audio/requirements-vi.txt')`, installs `audio/requirements-vi.txt`.
    - If `tts_enabled == 'true' && lang == 'en'`: sets up Python 3.12, caches `.venv-en` + `~/.cache/kokoro-v1.1` keyed by `hashFiles('audio/requirements-en.txt')`, installs `audio/requirements-en.txt`, runs `python3 audio/download_kokoro_models.py --cache-dir ~/.cache/kokoro-v1.1`.
    - Runs `node renderer/render-episode.mjs episodes/${slug} --out-dir dist/${slug}` (which internally runs `verify-mp4.mjs` before succeeding!).
    - Atomically creates or updates GitHub Release `ep-${slug}` (`gh release view` → upload `--clobber` or `gh release create`) attaching `<slug>.mp4`, `<slug>-thumb.png`, `<slug>-timing.json`, and setting Release notes from `shortCopy`.
  - `deploy-pages` (`needs: [plan, render]`, `if: always() && needs.plan.outputs.deploy_pages == 'true' && (needs.render.result == 'success' || needs.render.result == 'skipped')`, `concurrency: { group: pages-deploy, cancel-in-progress: false }`, `permissions: { contents: read, pages: write, id-token: write }`):
    - Fetches all Releases via `gh api repos/${{ github.repository }}/releases --paginate`, runs `node site/build-site.mjs --out _site --repo ${{ github.repository }} --base-path /${{ github.event.repository.name }}`, deploys via `actions/upload-pages-artifact@v3` + `actions/deploy-pages@v4`.

- [ ] **Step 4: Run all tests locally**

Run: `npm test && python3 -m unittest discover -s test -p "test_*.py" -v`
Expected: PASS (100% green).

- [ ] **Step 5: Commit workflow & helper**

```bash
git add renderer/detect-changes.mjs .github/workflows/render-episode.yml test/workflow.test.mjs
git commit -m "ci: add GitHub Actions workflow for multi-mode render, verification, Releases, and Pages"
```

- [ ] **Step 6: Live Public Repo & 3-Mode E2E CI Verification (final gate)**

- Switch `qu4nc0d3r/super-dog` visibility to **Public** (`gh repo edit qu4nc0d3r/super-dog --visibility public --accept-visibility-change-consequences`) and enable GitHub Pages with `build_type: workflow` (`gh api -X POST repos/qu4nc0d3r/super-dog/pages -f build_type=workflow`).
- Push `main` to `origin` → automatic matrix run verifies BOTH **Mode 1 (`tattoo-ink-skin`, VI pure 16-bit no-TTS)** AND **Mode 3 (`black-hole-evaporation`, EN `Kokoro-82M` ONNX CPU)** in parallel, publishing Releases `ep-tattoo-ink-skin` & `ep-black-hole-evaporation` and deploying the 2-card gallery at `https://qu4nc0d3r.github.io/super-dog/`.
- Trigger `workflow_dispatch` for **Mode 2 (`tattoo-ink-skin`, `tts_override=on` → VI `VieNeu-TTS v3 Turbo` ONNX CPU `fp32`)** → verify `verify-mp4.mjs` passes and Release `ep-tattoo-ink-skin` overwrites cleanly (`--clobber`) without duplicate tags, then verify live `https://qu4nc0d3r.github.io/super-dog/` renders both episodes and interactive players cleanly.
