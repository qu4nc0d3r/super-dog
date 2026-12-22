# Video16bit Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete 0đ E2E 16-bit RPG pixel-art Short video creation system (`video16bit`) controlled via an Antigravity workspace plugin (`/video16bit`) and rendered automatically on a Public GitHub repository via GitHub Actions (`seek2mp4` + `VieNeu-TTS v3 Turbo` + `Kokoro-82M` + FFmpeg) to GitHub Releases and GitHub Pages.

**Architecture:** The repository splits cleanly into a zero-dependency local workflow on Antigravity devboxes (pure Node 22 ESM validation + Chrome headless CDP keyframe preview over an ephemeral `127.0.0.1:0` HTTP server) and a deterministic Linux CPU CI pipeline on GitHub Actions `ubuntu-24.04` (conditional ONNX TTS → pure-Node 48 kHz 16-bit audio synth & FFmpeg ducking mix → CI-isolated `seek2mp4` render of `engine/player.html` → `ffprobe` verification → GitHub Releases + `actions/deploy-pages`). All modules share one explicit multi-beat contract (`meta.json`, `scenes.mjs`, `timing.json`), one unified `PixelBuffer(180, 320)` framebuffer, and a stateless pure `window.seek(t)` engine.

**Tech Stack:** Node.js `>=22.12` (ESM, `node:test`, built-in `WebSocket`), HTML5 Canvas 2D, `seek2mp4@0.2.9` (Apache-2.0, CI-isolated in `renderer/ci-deps/`), FFmpeg / `ffprobe`, Python `>=3.10,<3.14` (`vieneu==3.9.0` ONNX CPU `fp32`, `kokoro-onnx==0.6.1` ONNX CPU + `model-files-v1.1`), bundled SIL OFL 1.1 fonts (`Fusion Pixel 12px Proportional` + `VT323`), GitHub Actions / Releases / Pages, Antigravity Workspace Plugin (`.agents/plugins/video16bit/`).

**Spec:** [docs/superpowers/specs/2026-12-22-video16bit-engine-design.md](../specs/2026-12-22-video16bit-engine-design.md)

## Global Constraints

- **Cost:** Strictly 0đ forever — Public repo `qu4nc0d3r/super-dog`, free GitHub Actions `ubuntu-24.04` (4 vCPU), GitHub Releases, GitHub Pages (`/super-dog/`), and open-source licenses only (Apache-2.0 / MIT / SIL OFL 1.1).
- **Local vs CI isolation:** Root `package.json` has zero runtime npm dependencies; Antigravity devbox runs only static checks and Chrome headless keyframe captures (no Electron, FFmpeg, or TTS weight downloads locally). `seek2mp4@0.2.9` is pinned in `renderer/ci-deps/package.json` for CI only.
- **No `file://` CORS:** Both `preview-keyframes.mjs` and `render-episode.mjs` MUST serve `player.html`, `engine/`, `episodes/`, and generated `timing.json` via an ephemeral `http://127.0.0.1:0` server closed in `finally`.
- **Output format & pixel fidelity:** `1080×1920`, `30 fps`, H.264 + AAC 48 kHz (`-14 LUFS`, `-1.0 dBTP`); pixel art drawn exclusively into a unified `180×320` `PixelBuffer` upscaled integer `6×` (`imageSmoothingEnabled = false`), text drawn on `360×640` upscaled integer `3×` with locally bundled SIL OFL fonts (`12px 'Fusion Pixel'` for dialogue → `36px` output; `'VT323'` for HUD/labels).
- **Shorts Safe Zone (on `1080×1920`):** Top `>= 180px`, Bottom `>= 360px` (`y <= 1560`), Right `>= 160px` (`x <= 920`), Left `>= 48px`.
- **Stateless determinism:** `window.seek(t)` and every `engine/gfx` animation/particle helper must be a pure function of `(t, seed)` with zero cross-frame mutable state.
- **TTS stability & pinning:** `VieNeu-TTS v3 Turbo` (`lang: "vi"`) runs `precision="fp32"` on CPU; `Kokoro-82M` (`lang: "en"`) uses `kokoro-v1.0.onnx` (`sha256:beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a`) and `voices-v1.0.bin` (`sha256:bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d`) from `model-files-v1.1`, resampled 24 kHz → 48 kHz; beat padding is `padBefore = 0.25s`, `padAfter = 0.45s`.
- **Repo hygiene:** Never commit `.mp4`, `.wav`, `.m4a`, `_site/`, model weights, or private voice recordings; cache keys must hash lockfiles/model tags to stay well under GitHub's 10 GB repo cache cap.

## Review Focus

1. **Vietnamese multi-diacritic text overflow into bottom Safe Zone & silent font fallback:** Uppercase Vietnamese lines with stacked diacritics (`NHỮNG TẾ BÀO ĐẠI THỰC BÀO...`) exceeding `MAX_DIALOGUE_LINES = 3` must fail `validate-episode.mjs`, and `preview-keyframes.mjs` must verify `document.fonts.check('12px "Fusion Pixel"') && document.fonts.check('12px "VT323"')` in Chrome (pinned in Task 4 & Task 5).
2. **Out-of-order `seek(t)` across parallel `seek2mp4` workers:** Calling timeline resolution and particle/sprite helpers in arbitrary order (`12.5s → 0.0s → 12.5s`) must return byte-identical state and positions (pinned in Task 2 & Task 3).
3. **Dialogue-free transition beats when `tts.enabled = true`:** Beats with empty/whitespace `dialogue` (e.g., `zoom_dive`, `glitch_rewind`) must bypass TTS inference, retain exact `minDuration`, emit `speechStart: null, speechEnd: null`, and avoid false ducking windows (pinned in Task 6 & Task 7).
4. **Silent, truncated, or malformed MP4 blocked before Release:** An MP4 missing audio, with `mean_volume <= -60 dB`, wrong dimensions/fps, size `<= 100 KB`, or duration drift `> 0.25s` from `timing.json` must fail `verify-mp4.mjs` non-zero (pinned in Task 8).
5. **Re-rendering existing episodes, partial matrix failures, initial pushes & `engine/`/`site/`-only pushes in CI:** Pushing an edit to an existing episode must update `ep-<slug>` without duplicating releases; pushing 2 episodes where 1 fails must still deploy Pages for the succeeded Release; initial push (`before === 0000...`) must detect all episodes; and pushing changes only to `engine/` or `site/` must skip episode rendering while rebuilding `_site/` with all previously released episodes intact (pinned in Task 9 & Task 12).

---

## File Map

| Path | Responsibility |
|---|---|
| `package.json`, `.gitignore`, `renderer/ci-deps/package.json` | Zero-dep root Node 22 ESM manifest, ignore rules, CI-only `seek2mp4@0.2.9` pin |
| `engine/fonts/{fusion-pixel-12px-proportional-latin.woff2,VT323-Regular.ttf,fonts.css,LICENSE-OFL.txt}` | Locally bundled SIL OFL Vietnamese-capable pixel fonts |
| `engine/core/{constants.mjs,random.mjs,easing.mjs,normalize.mjs,timeline.mjs,surface.mjs}` | Shared constants (`MUSIC_MOODS`, `SFX_NAMES`, dimensions, padding), seeded PRNG, easing, scene/beat normalization, pure timeline solver, `exportBeatsForTts`, dual-grid (`180×320` + `360×640`) compositor |
| `engine/gfx/{palettes.mjs,pixel-buffer.mjs,sprites.mjs,surfaces.mjs,particles.mjs,camera.mjs,index.mjs}` | 5 SNES/GBA 3-tone palettes, unified `PixelBuffer(180, 320)`, Bayer 4×4 dithering, 1px dark auto-outline, hard-alpha SVG-to-pixel rasterizer composited into `PixelBuffer`, ASCII multi-frame sprites, organic textures, stateless particles, camera & `zoom_dive`/`glitch_rewind` transitions |
| `engine/ui/{safe-zone.mjs,hud.mjs,dialogue.mjs,callouts.mjs,index.mjs}` | Shorts Safe Zone bounds/overlay, top-left RPG HUD + meters, JRPG typewriter dialogue box (`12px 'Fusion Pixel'` locked) + line-wrap/overflow guard, callouts with leader lines |
| `engine/{player.html,player.mjs}` | Shared relative-path player managing the single `PixelBuffer(180, 320)` lifecycle and exposing `window.ready`, `window.seek(t)`, `window.__fx` (`render=1` hides web controls) |
| `audio/{tts.py,download_kokoro_models.py,requirements-vi.txt,requirements-en.txt,synth16bit.mjs,voices/README.md}` | Language-routed CPU/ONNX TTS (`VieNeu-TTS v3 Turbo` VI + `Kokoro-82M` EN), SHA-256 model downloader, pure-Node 3-channel 48 kHz chiptune/SFX synth + FFmpeg `-14 LUFS` frame-evaluated ducking mixer |
| `renderer/{http-server.mjs,compute-timing.mjs,validate-episode.mjs,preview-keyframes.mjs,verify-mp4.mjs,render-episode.mjs,detect-changes.mjs}` | Ephemeral `127.0.0.1:0` server, default/estimated timing, episode validator, Chrome CDP keyframe capturer (`1080×1920` viewport + font check), `ffprobe`/`volumedetect` verifier, CI E2E orchestrator, git/dispatch change classifier |
| `site/{index.html,style.css,app.js,build-site.mjs}` | Mobile-first 16-bit gallery under `/super-dog/` (Direct MP4 Download, Same-Origin Interactive Player, Copy Caption/Hashtags, `<video>` fallback) + static staging builder |
| `.agents/plugins/video16bit/{plugin.json,rules/AGENTS.md,skills/video16bit/SKILL.md,skills/video16bit/references/art-and-audio-guide.md}` | Antigravity `/video16bit` plugin (create + edit modes, 1-step review gate, 5-point visual self-audit, `auto` flag) |
| `episodes/tattoo-ink-skin/{meta.json,scenes.mjs}`, `episodes/black-hole-evaporation/{meta.json,scenes.mjs}` | Reference Vietnamese episode (full Lifeinbits-grade multi-beat craft) + concise English episode (`Kokoro-82M`, `cosmic_space`) proving bilingual TTS, matrix CI, and multi-card Pages |
| `.github/workflows/render-episode.yml` | Push/dispatch matrix renderer (`contents: write`, `fetch-depth: 0`, `libsndfile1`), conditional TTS caches, `verify-mp4`, atomic Release upload, resilient `actions/deploy-pages` |

---

### Task 1: Project Scaffolding, CI-Isolated `seek2mp4` Pin & Local Vietnamese Pixel Fonts

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `renderer/ci-deps/package.json`
- Create: `renderer/ci-deps/package-lock.json`
- Create: `engine/fonts/fusion-pixel-12px-proportional-latin.woff2`
- Create: `engine/fonts/VT323-Regular.ttf`
- Create: `engine/fonts/fonts.css`
- Create: `engine/fonts/LICENSE-OFL.txt`
- Test: `test/setup.test.mjs`

**Interfaces:**
- Produces:
  - Root `npm test` (`node --test "test/*.test.mjs"`), `npm run validate`, `npm run preview`, `npm run render`, `npm run build:site`
  - CSS font families `'Fusion Pixel'` (dialogue/titles) and `'VT323'` (HUD/labels) loaded via relative paths in `engine/fonts/fonts.css`
  - CI dependency manifest `renderer/ci-deps/package.json` + `package-lock.json` pinning `"seek2mp4": "0.2.9"` (zero root `dependencies`)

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

test('CI-only renderer/ci-deps pins exact seek2mp4@0.2.9 with lockfile', () => {
  const ciPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'renderer/ci-deps/package.json'), 'utf8'));
  assert.equal(ciPkg.dependencies?.seek2mp4, '0.2.9');
  assert.ok(fs.statSync(path.join(ROOT, 'renderer/ci-deps/package-lock.json')).size > 100);
});

test('SIL OFL Vietnamese pixel fonts and fonts.css are bundled locally within size budget', () => {
  for (const rel of [
    'engine/fonts/fusion-pixel-12px-proportional-latin.woff2',
    'engine/fonts/VT323-Regular.ttf',
    'engine/fonts/fonts.css',
    'engine/fonts/LICENSE-OFL.txt',
  ]) {
    const stat = fs.statSync(path.join(ROOT, rel));
    assert.ok(stat.size > 100, `${rel} must exist and be non-empty`);
  }
  const fusionSize = fs.statSync(path.join(ROOT, 'engine/fonts/fusion-pixel-12px-proportional-latin.woff2')).size;
  assert.ok(fusionSize < 2 * 1024 * 1024, `Fusion Pixel woff2 (${fusionSize} B) must stay under 2 MB`);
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

- [ ] **Step 3: Create `package.json`, `.gitignore`, and `renderer/ci-deps/package.json` + lockfile**

- `package.json`: `"name": "video16bit-studio"`, `"type": "module"`, `"engines": { "node": ">=22.12.0" }`, `"dependencies": {}`, `"scripts"`: `"test": "node --test \"test/*.test.mjs\""`, `"validate": "node renderer/validate-episode.mjs"`, `"preview": "node renderer/preview-keyframes.mjs"`, `"render": "node renderer/render-episode.mjs"`, `"build:site": "node site/build-site.mjs"`.
- `.gitignore`: ignore `node_modules/`, `tmp/`, `dist/`, `_site/`, `.venv/`, `.venv-*/`, `*.mp4`, `*.wav`, `*.m4a`, `*.onnx`, `*.bin`, `*.pyc`, `__pycache__/`, `.pytest_cache/`.
- `renderer/ci-deps/package.json`: `"private": true`, `"dependencies": { "seek2mp4": "0.2.9" }`. Generate `renderer/ci-deps/package-lock.json` via `npm install --prefix renderer/ci-deps --package-lock-only` (downloads zero binaries locally).

- [ ] **Step 4: Download and bundle the verified SIL OFL fonts into `engine/fonts/`**

- Download `fusion-pixel-font-12px-proportional-ttf.woff2-v2026.11.10.zip` from `TakWolf/fusion-pixel-font` release `2026.11.10`, extract `fusion-pixel-12px-proportional-latin.woff2` (verify size `< 2 MB`; if larger, extract `ark-pixel-12px-proportional-latin.woff2` from `TakWolf/ark-pixel-font` `2026.11.10` `otf.woff2` instead and record it cleanly) and `LICENSE-OFL` into `engine/fonts/`.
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

### Task 2: Engine Core — Shared Constants, Deterministic PRNG, Easing, Normalization, Timing & TTS Manifest Exporter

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
  - `engine/core/timeline.mjs`:
    - `computeDefaultTiming(meta, episode, { estimateTts = false } = {}) -> TimingManifest`
    - `estimateSpeechDuration(text, lang, speed = 1.0) -> number`
    - `exportBeatsForTts(meta, episode) -> { episodeSlug, lang, fps, tts, scenes: [{ id, beats: [{ id, text, minDuration }] }] }`
    - `resolveTimelineState(episode, timing, t) -> TimelineState`
  - `renderer/compute-timing.mjs`: CLI `node renderer/compute-timing.mjs <episodeDir> --out <timing.json> [--estimate-tts]`

- [ ] **Step 1: Write the failing tests (`test/core-timeline.test.mjs`)**

Include tests verifying:
1. `seededValue('tattoo', 7)` is deterministic across calls and `mulberry32(hashString('abc'))` generates identical sequences.
2. `normalizeEpisode` converts a 1-beat shorthand scene (`{ id, hudTime, dialogue, minDuration, draw }`) into `beats: [singleBeat]` while preserving multi-beat scenes (`beats: [b1, b2]`).
3. `computeDefaultTiming` enforces the reading-speed floor (`dialogue.length / 18 + 0.7` seconds when `dialogue` is non-empty) and preserves exact `minDuration` for empty-dialogue transition beats.
4. `estimateSpeechDuration` estimates VI (~180 syllables/min ≈ 3.0 words/s) and EN (~150 words/min ≈ 2.5 words/s) scaled by `1 / speed`.
5. `exportBeatsForTts(meta, episode)` produces `{ episodeSlug, lang, fps, tts, scenes: [{ id, beats: [{ id, text, minDuration }] }] }` using `beat.ttsText ?? beat.dialogue ?? ''`.
6. **[Review Focus #2]** `resolveTimelineState(episode, timing, t)` called out-of-order (`12.5 → 0.0 → 12.5`) returns deep-equal objects, accurately interpolates `meters` (`from → to` across `beatProgress`), computes `speechProgress` strictly inside `[speechStart, speechEnd]`, and sets `isSpeaking = false` when `speechStart === null`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/core-timeline.test.mjs`
Expected: FAIL with module-not-found errors for `engine/core/*.mjs`.

- [ ] **Step 3: Implement `constants.mjs`, `random.mjs`, `easing.mjs`, `normalize.mjs`, `timeline.mjs`, and `renderer/compute-timing.mjs`**

- `constants.mjs`: exports frozen dimension, timing, `MUSIC_MOODS`, and `SFX_NAMES` constants shared across `engine`, `audio`, and `renderer`.
- `random.mjs`: FNV-1a 32-bit `hashString`, stateless `seededValue(seed, index)` mixing `(hash + index * 0x9e3779b1)` through splitmix32 finalizer.
- `timeline.mjs`:
  - Consumes `PAD_BEFORE`, `PAD_AFTER`, `MAX_READ_CPS`, `DEFAULT_FPS` from `constants.mjs`.
  - `computeDefaultTiming` builds exact `timing.json` contract (`episodeSlug`, `fps`, `ttsEnabled`, `totalDuration`, `scenes[].{ id, start, end, beats[].{ id, start, end, speechStart, speechEnd, wavFile } }`).
  - `exportBeatsForTts` builds the exact JSON contract consumed by `audio/tts.py --episode-json`.
  - `resolveTimelineState(episode, timing, t)` clamps `t` into `[0, max(0, totalDuration - 1e-6)]`, locates active scene and beat purely from `timing.scenes`, interpolates each meter `lerp(m.from, m.to, beatProgress)`, and computes `speechProgress` (`0` before `speechStart`, linear `0..1` during `[speechStart, speechEnd]`, `1` after `speechEnd`; falls back to `clamp(beatProgress / 0.78, 0, 1)` when `speechStart === null`).
- `renderer/compute-timing.mjs`: loads `meta.json` + dynamic `import()` of `scenes.mjs`, writes JSON to `--out` (or prints summary table with `--estimate-tts`).

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/core-timeline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add engine/core/constants.mjs engine/core/random.mjs engine/core/easing.mjs engine/core/normalize.mjs engine/core/timeline.mjs renderer/compute-timing.mjs test/core-timeline.test.mjs
git commit -m "feat(engine): add shared constants, pure PRNG, normalizer, timeline solver, and TTS beat exporter"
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
- Consumes: `engine/core/{constants.mjs,random.mjs,easing.mjs}`
- Produces (`engine/gfx/index.mjs` re-exports + `createGfxToolkit(buf, scratchCtx)`):
  - **Unified Framebuffer Contract:** All `engine/gfx` drawing writes directly into a `PixelBuffer(180, 320)` (`Uint8ClampedArray`). Sub-layers (`createLayer()` → child `PixelBuffer`) composite non-destructively onto `buf` via `buf.compositeFrom(subBuf, dx, dy)` (alpha-over blending, never wiping earlier draws). `rasterizePath` draws onto an internal offscreen scratch `CanvasRenderingContext2D` (`scratchCtx`), runs hard-alpha thresholding (`alpha >= 128 ? 255 : 0`), directional 3-tone shading, and 1px auto-outline inside a child `PixelBuffer`, then alpha-blends that child buffer onto `buf`. `player.mjs` performs ONE final `buf.blitToContext(pixelCtx)` after `scene.draw(buf, state)` and scene transitions finish.
  - `PALETTES`: 5 named 3-tone SNES/GBA palettes (`medical_anatomy`, `cosmic_space`, `tech_circuit`, `chemistry_heat`, `nature_earth`), each defining `bg`, `bgDark`, `outline`, `accent`, `hudBg`, `hudBorder`, `tones: { primary, secondary, skin, highlight, danger }` where each tone has `{ shadow, mid, highlight }`.
  - `getPalette(nameOrObj) -> Palette`
  - `BAYER_4X4`, `ditherFill(buf, x, y, w, h, colorA, colorB, ratio)`
  - `PixelBuffer(width = 180, height = 320)`: `clear`, `setPixel`, `blendPixel`, `fillRect`, `drawLine`, `fillCircle`, `fillPolygon`, `compositeFrom(srcBuf, dx, dy)`, `applyAutoOutline(outlineHex)`, `applyThreeToneShading({ shadowHex, midHex, highlightHex })`, `snapshot() -> Uint8ClampedArray`, `blitToContext(ctx)`
  - `rasterizeHardAlpha(rgbaBytes, width, height, fillHex) -> PixelBuffer` (pure testable core) and `rasterizePath(targetBuf, scratchCtx, { drawPathFn, fillHex, outlineHex, tone })`
  - `drawSpriteGrid(buf, gridRows, paletteMap, x, y, { scale = 1, flipX = false, outlineHex })` and `selectSpriteFrame(frames, t, fps = 6)`
  - `drawOrganicSurface(buf, kind, rect, palette, t, seed)` supporting `'epidermis_bricks'`, `'collagen_waves'`, `'blood_vessel'`, `'skin_pores'`, `'circuit_grid'`, `'starfield_dither'`
  - Stateless particles: `sampleParticleBurst({ seed, t, originX, originY, count, speed, gravity, life }) -> Particle[]`, `sampleFlowAlongPath({ seed, t, points, count, speed }) -> Point[]`, `sampleFloatingFlakes({ seed, t, bounds, count, vy }) -> Flake[]`, `drawRadarPulse(buf, cx, cy, maxR, progress, color)`
  - Camera & transitions: `computeCameraTransform({ zoom, panX, panY, shakeAmp, t, seed }) -> { scale, tx, ty }`, `applyCameraToBuffer(buf, transform, bgHex)`, `drawZoomDiveTransition(buf, progress, palette, seed)`, `applyGlitchRewind(buf, frame0Pixels, progress, seed)`

- [ ] **Step 1: Write the failing tests (`test/gfx.test.mjs`)**

Include tests verifying:
1. All 5 preset palettes exist and every tone object defines valid `#rrggbb` `shadow`, `mid`, `highlight` plus `outline`.
2. `PixelBuffer`: `applyAutoOutline` adds 1px outline pixels strictly around opaque neighbors without mutating interior pixels; `compositeFrom` alpha-blends a child buffer onto a background buffer WITHOUT wiping uncovered background pixels; `ditherFill` with `ratio = 0.5` yields exact 50% checkerboard counts across `8×8`.
3. `rasterizeHardAlpha(rgbaBytes, width, height, '#ff8844')` thresholds semi-transparent pixels (`alpha < 128 → 0`, `alpha >= 128 → 255`) so zero blurred anti-aliased edges remain.
4. `drawSpriteGrid` renders a 4×4 ASCII matrix with `flipX: true` horizontally mirrored and maps `'.'` as transparent.
5. **[Review Focus #2]** `sampleParticleBurst`, `sampleFlowAlongPath`, `sampleFloatingFlakes`, and `computeCameraTransform` return deep-identical results when queried out of order (`t = 3.2 → 0.5 → 3.2`).
6. `applyGlitchRewind` converges byte-identically to `frame0Pixels` at `progress = 1.0`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/gfx.test.mjs`
Expected: FAIL with module-not-found errors for `engine/gfx/*.mjs`.

- [ ] **Step 3: Implement `palettes.mjs`, `pixel-buffer.mjs`, `sprites.mjs`, `surfaces.mjs`, `particles.mjs`, `camera.mjs`, and `index.mjs`**

- Implement all pixel operations purely on `Uint8ClampedArray` inside `PixelBuffer` so every gfx helper works identically in Node unit tests and browser HTML5 Canvas.
- Implement `createGfxToolkit(buf, scratchCtx)` exposing bound convenience helpers (`ditherFill`, `sprite`, `surface`, `rasterizePath`, `particleBurst`, `flow`, `flakes`, `radarPulse`, `createLayer`, `composite`) plus raw `buf` access so episodes never touch `CanvasRenderingContext2D` directly for pixel art and cannot suffer `putImageData` overwrites.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/gfx.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add engine/gfx/ test/gfx.test.mjs
git commit -m "feat(gfx): add unified PixelBuffer, 16-bit palettes, dithering, sprites, surfaces, and stateless particles"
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
  - `engine/ui/safe-zone.mjs`: re-exports dimension constants from `constants.mjs`, `SAFE_ZONE = { left: 48, top: 180, right: 920, bottom: 1560 }` (`1080×1920`), `SAFE_ZONE_TEXT = { left: 16, top: 60, right: 306, bottom: 520 }` (`360×640`), `isRectInsideSafeZone(rect, space = 'output') -> boolean`, `drawSafeZoneOverlay(textCtx)`
  - `engine/ui/dialogue.mjs`: locked constants `DIALOGUE_FONT_PX = 12`, `DIALOGUE_LINE_HEIGHT = 16`, `MAX_DIALOGUE_CHARS_PER_LINE = 26`, `MAX_DIALOGUE_LINES = 3`, `DIALOGUE_BOX_TEXT_RECT = { x: 18, y: 438, w: 286, h: 78 }` (inside `SAFE_ZONE_TEXT`, bottom `516 <= 520`), `wrapDialogueText(text, maxCharsPerLine = 26) -> { lines: string[], overflows: boolean }`, `sliceTypewriterText(text, progress) -> { visibleText: string, complete: boolean }`, `drawDialogueBox(textCtx, { text, progress, t, palette })`
  - `engine/ui/hud.mjs`: `drawHud(textCtx, { hudTime, meters, palette })` (anchored strictly inside `SAFE_ZONE_TEXT` top-left: `x = 18, y = 64`, font `16px 'VT323'`)
  - `engine/ui/callouts.mjs`: `drawCallouts(textCtx, callouts, palette)` (converts `180×320` target coords ×2 to `360×640`, clamps label boxes strictly inside `SAFE_ZONE_TEXT`, draws 1px leader line + dot + outlined `12px 'VT323'` label)
  - `engine/core/surface.mjs`: `createStageCompositor(outputCanvas)` creating internal `pixelCanvas(180×320)`, `scratchCanvas(180×320)` (for `rasterizePath`), and `textCanvas(360×640)`, compositing `pixelCanvas` `6×` + `textCanvas` `3×` onto `outputCanvas(1080×1920)` with `imageSmoothingEnabled = false`
  - `engine/player.html` + `engine/player.mjs`: loads `?episode=<slug>&timing=<url>&render=1&safeZone=1` (`timing` resolved via `new URL(timingParam, window.location.href)`), creates a fresh `PixelBuffer(180, 320)` per `seek(t)`, calls `scene.draw(buf, state)` (providing `state.buf`, `state.gfx`, `state.ui`), applies `zoom_dive`/`glitch_rewind` transitions onto `buf`, blits `buf` ONCE onto `pixelCtx`, draws HUD/callouts/dialogue/optional safe-zone onto `textCtx`, composites onto `1080×1920`, and exposes `window.ready`, `window.seek(t)`, `window.__fx = { bridge: 1, ready, duration, fps, seek, play, pause }`

- [ ] **Step 1: Write the failing tests (`test/ui-and-player.test.mjs`)**

Include tests verifying:
1. Exact Safe Zone coordinates: `SAFE_ZONE` equals `{ left: 48, top: 180, right: 920, bottom: 1560 }` on `1080×1920`, and `DIALOGUE_BOX_TEXT_RECT` scaled `×3` lies strictly inside `SAFE_ZONE` (`x*3 >= 48`, `(x+w)*3 <= 920`, `(y+h)*3 <= 1560`).
2. Locked typography constants: `DIALOGUE_FONT_PX === 12`, `MAX_DIALOGUE_LINES === 3`, `MAX_DIALOGUE_CHARS_PER_LINE === 26`.
3. **[Review Focus #1]** `wrapDialogueText` fits `"TẾ BÀO DỌN DẸP ĂN MỰC NHƯNG KHÔNG PHÁ ĐƯỢC."` within `<= 3` lines (`overflows === false`), while an overly long Vietnamese string (`"NHỮNG TẾ BÀO ĐẠI THỰC BÀO ĐANG LIÊN TỤC BẢO VỆ LỚP BIỂU BÌ VÀ HẠ BÌ CỦA BẠN SUỐT HÀNG CHỤC NĂM TRỜI KHÔNG NGỪNG NGHỈ"`) returns `overflows === true`.
4. `sliceTypewriterText` slices by Unicode code points cleanly without splitting surrogate pairs and sets `complete: true` at `progress >= 0.999`.
5. `engine/player.html` links `./fonts/fonts.css` and `./player.mjs` via relative paths (compatible with `/super-dog/` GitHub Pages base path) and hides `#controls` when `render=1` is present.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/ui-and-player.test.mjs`
Expected: FAIL with missing `engine/ui/*`, `engine/core/surface.mjs`, and `engine/player.html`.

- [ ] **Step 3: Implement `engine/ui/*.mjs`, `engine/core/surface.mjs`, `engine/player.mjs`, and `engine/player.html`**

- `dialogue.mjs`: strictly uses locked `12px 'Fusion Pixel'` on `360×640` (`36px` output), `lineHeight = 16`, double pixel border (white outer + cyan inner), dark navy-teal gradient fill, pixel drop shadow, blinking golden `▼` indicator when `complete === true`.
- `player.mjs`:
  - Initializes `window.__fx = { bridge: 1, ready: false, duration: 0, fps: 30 }`.
  - Loads `../episodes/${slug}/meta.json`, `../episodes/${slug}/scenes.mjs`, optional `timing` URL resolved via `new URL(timingParam, window.location.href)` (or `computeDefaultTiming`), awaits `document.fonts.ready`.
  - Pre-renders frame `0` into a fresh `PixelBuffer(180, 320)` and stores `frame0Snapshot = buf.snapshot()` for `glitch_rewind` transitions.
  - Pure `seek(t)`: resolves `TimelineState`, builds fresh `PixelBuffer(180, 320)` + `createGfxToolkit(buf, scratchCtx)` + callout queue `ui.callout(...)`, calls `scene.draw(buf, state)`, applies `zoom_dive` / `glitch_rewind` on `buf` if active, blits `buf` once onto `pixelCtx`, clears and draws `textCtx` (callouts + HUD + dialogue + optional safeZone overlay), composites to `1080×1920`.
  - Sets `window.seek = seek`, `window.__fx = { bridge: 1, ready: true, duration: timing.totalDuration, fps: timing.fps, seek, play, pause }`, resolves `window.ready`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/ui-and-player.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add engine/ui/ engine/core/surface.mjs engine/player.mjs engine/player.html test/ui-and-player.test.mjs
git commit -m "feat(ui): add RPG HUD, locked 12px Vietnamese dialogue box, safe zone, and PixelBuffer player"
```

---

### Task 5: Local Ephemeral HTTP Server, Episode Validator & Chrome CDP Keyframe Previewer

**Files:**
- Create: `renderer/http-server.mjs`
- Create: `renderer/validate-episode.mjs`
- Create: `renderer/preview-keyframes.mjs`
- Test: `test/validator-and-preview.test.mjs`

**Interfaces:**
- Consumes: `engine/core/{constants.mjs,normalize.mjs,timeline.mjs}`, `engine/gfx/palettes.mjs`, `engine/ui/{dialogue.mjs,safe-zone.mjs}`
- Produces:
  - `renderer/http-server.mjs`: `startStaticServer({ rootDir, extraFiles = {} }) -> Promise<{ url: string, port: number, close: () => Promise<void> }>` (serves `.mjs`, `.woff2`, `.ttf`, `.json`, `.html` on `127.0.0.1:0`, blocks `..` traversal)
  - `renderer/validate-episode.mjs`: `validateEpisode(episodeDir) -> Promise<{ ok: boolean, errors: string[], warnings: string[], summary: { totalDuration: number, estimatedTtsDuration: number, beats: Array } }>` + CLI `node renderer/validate-episode.mjs <episodeDir>`
  - `renderer/preview-keyframes.mjs`: `findChromeBinary(env = process.env) -> string`, `captureKeyframes({ episodeDir, outDir, count = 6, safeZone = false, timingPath = null }) -> Promise<{ files: string[], fontsLoaded: boolean }>` + CLI `node renderer/preview-keyframes.mjs <episodeDir> [--out <dir>] [--count 6] [--safe-zone]`

- [ ] **Step 1: Write the failing tests (`test/validator-and-preview.test.mjs`)**

Include tests verifying:
1. `startStaticServer` binds `127.0.0.1` on an ephemeral port, serves `.mjs` with `application/javascript`, serves virtual `extraFiles` (`/__timing.json`), rejects `/../etc/passwd` with `403`, and cleanly closes.
2. `validateEpisode` passes a valid temp fixture episode and fails loudly on: missing `meta.json` fields, invalid `lang` (not `'vi'|'en'`), unknown `palette` or `musicMood`, unknown `sfxCues[].name`, **[Review Focus #1]** Vietnamese dialogue exceeding `MAX_DIALOGUE_LINES`, missing `draw()` function, or non-numeric `minDuration <= 0`.
3. `findChromeBinary` respects `CHROME_BIN`, falls back to `/usr/bin/google-chrome`, and throws an actionable message when none exist.
4. **[Review Focus #1]** Integration test on devbox: `captureKeyframes` renders 2 real PNG screenshots from a minimal temp episode via `startStaticServer` + `/usr/bin/google-chrome`, asserting:
   - `fontsLoaded === true` (`document.fonts.check('12px "Fusion Pixel"') && document.fonts.check('12px "VT323"')` verified in Chrome!)
   - PNG IHDR width === `1080` and height === `1920` (confirming `Emulation.setDeviceMetricsOverride` prevented `800×600` clipping!).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/validator-and-preview.test.mjs`
Expected: FAIL with missing `renderer/http-server.mjs`, `renderer/validate-episode.mjs`, `renderer/preview-keyframes.mjs`.

- [ ] **Step 3: Implement `http-server.mjs`, `validate-episode.mjs`, and `preview-keyframes.mjs`**

- `http-server.mjs`: pure Node `node:http` + `node:fs/promises`, explicit MIME map (`.html`, `.mjs`, `.js`, `.css`, `.json`, `.woff2`, `.ttf`, `.png`, `.svg`).
- `validate-episode.mjs`: validates `meta.json` against exact contract (`slug`, `title`, `topic`, `lang`, `fps`, `palette`, `musicMood`, `tts`, `shortCopy`), checks `musicMood` against `MUSIC_MOODS` and `sfxCues[].name` against `SFX_NAMES`, checks `wrapDialogueText` overflow, checks `sfxCues[].at` and `meters[].from/to` in `[0, 1]`, verifies pure out-of-order `resolveTimelineState`, prints beat-by-beat table including `ttsText` and estimated speech duration.
- `preview-keyframes.mjs` (exact Chrome CDP protocol, zero npm deps):
  1. Spawn Chrome with `--headless=new --disable-gpu --no-sandbox --remote-debugging-port=0 --user-data-dir=<tmpProfile> about:blank`.
  2. Parse `DevTools listening on ws://127.0.0.1:(\d+)/` from Chrome `stderr`, fetch `http://127.0.0.1:${port}/json/list`, connect Node 22 built-in `WebSocket` to the first `type === 'page'` target's `webSocketDebuggerUrl`.
  3. Enable `Page` and `Runtime`; call `Emulation.setDeviceMetricsOverride({ width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false })`.
  4. Navigate via `Page.navigate` to `http://127.0.0.1:${httpPort}/engine/player.html?episode=${slug}&render=1${safeZone ? '&safeZone=1' : ''}` and await `Runtime.evaluate({ expression: 'window.ready', awaitPromise: true })`.
  5. Evaluate `document.fonts.check('12px "Fusion Pixel"') && document.fonts.check('12px "VT323"')`; throw if `false`.
  6. For each sampled timestamp `t`, evaluate `window.seek(t)` (`awaitPromise: true`), wait one `requestAnimationFrame`, and capture full `1080×1920` PNG via `Page.captureScreenshot({ format: 'png' })`.
  7. Close WebSocket, kill Chrome process, remove temp profile dir, and close HTTP server inside `finally`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/validator-and-preview.test.mjs`
Expected: PASS (with verified `1080×1920` PNG dimensions and `fontsLoaded === true`!).

- [ ] **Step 5: Commit**

```bash
git add renderer/http-server.mjs renderer/validate-episode.mjs renderer/preview-keyframes.mjs test/validator-and-preview.test.mjs
git commit -m "feat(renderer): add ephemeral HTTP server, validator, and Chrome CDP 1080x1920 previewer"
```

---

### Task 6: Procedural 16-bit Chiptune & SFX Audio Engine + FFmpeg Mixer (`audio/synth16bit.mjs`)

**Files:**
- Create: `audio/synth16bit.mjs`
- Test: `test/synth16bit.test.mjs`

**Interfaces:**
- Consumes: `engine/core/{constants.mjs,random.mjs}`, `timing.json`, `meta.json` (`musicMood`, `tts.enabled`), `scenes.mjs` (`sfxCues`, `dialogue`)
- Produces (`audio/synth16bit.mjs`):
  - `SAMPLE_RATE = 48000`, re-exports `MUSIC_MOODS`, `SFX_NAMES` from `engine/core/constants.mjs`
  - `synthesizeBedAndSfx({ episode, timing, musicMood, ttsEnabled }) -> { musicPcm: Float32Array, sfxPcm: Float32Array, sampleRate: 48000 }`
  - `encodeWavMono16(samples: Float32Array, sampleRate = 48000) -> Buffer`
  - `buildDuckingVolumeFilter(speechWindows: Array<{ start: number, end: number }>, duckDb = -9) -> string` (returns `volume='...':eval=frame`)
  - `buildMixFfmpegArgs({ musicWav, sfxWav, speechClips, outM4a, ttsEnabled }) -> string[]`
  - CLI: `node audio/synth16bit.mjs --episode <dir> --timing <timing.json> --out <soundtrack.m4a> [--tts-dir <dir>] [--wav-only]`

- [ ] **Step 1: Write the failing tests (`test/synth16bit.test.mjs`)**

Include tests verifying:
1. `synthesizeBedAndSfx` produces exact `Math.ceil(timing.totalDuration * 48000)` samples for all 4 `MUSIC_MOODS` with finite peak in `(0.02, 0.95]`.
2. Every SFX name in `SFX_NAMES` generates non-zero audio around its `beat.start + cue.at * beatDuration` cue window.
3. Typewriter blips are generated when `ttsEnabled === false` and completely suppressed when `ttsEnabled === true`.
4. **[Review Focus #3]** `buildDuckingVolumeFilter` ignores beats with `speechStart === null`, outputs FFmpeg **`volume='...':eval=frame`** syntax (mandatory `:eval=frame` for time-varying `t`!), and drops music gain by `-9 dB` (`~0.355`) strictly inside valid `[speechStart, speechEnd]` windows.
5. `encodeWavMono16` outputs a valid 44-byte RIFF/WAVE header (`48000` Hz, `16`-bit PCM, mono).
6. `buildMixFfmpegArgs` emits:
   - **`adelay=<ms>:all=1`** for every speech clip
   - **`amix=inputs=<N>:duration=first:dropout_transition=0:normalize=0`** (mandatory `normalize=0` so multi-clip TTS does not attenuate the mix!)
   - **`loudnorm=I=-14:TP=-1.0:LRA=11`**, AAC `192k`, `48000` Hz.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/synth16bit.test.mjs`
Expected: FAIL with missing `audio/synth16bit.mjs`.

- [ ] **Step 3: Implement `audio/synth16bit.mjs`**

- Implement 1-pole IIR low-pass filter (`applyLowPass(buf, cutoffHz, sr)`):
  - Channel 1 (Warm Triangle Bass): filtered at `600 Hz`, gentle 4–8 bar chord progression per mood.
  - Channel 2 (Soft Pulse 25% Pad/Arpeggio): soft ADSR envelope, filtered at `2600 Hz` (leaving 1–4 kHz open for speech).
  - Channel 3 (Lo-Fi SNES Percussion): soft sine-drop kick + short filtered noise hi-hat.
- Implement deterministic seeded SFX (`jab`, `spark`, `pulse`, `zoom_whoosh`, `pop`, `crack`, `glitch_rewind`, `alert`, `ding`) and gentle typewriter blip every 3rd character (muted when `ttsEnabled === true`).
- Build FFmpeg `filter_complex` with `volume='...':eval=frame` ducking on music, `adelay=<ms>:all=1` per TTS clip, `amix=inputs=<N>:duration=first:dropout_transition=0:normalize=0`, and final `loudnorm=I=-14:TP=-1.0:LRA=11` to `soundtrack.m4a`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/synth16bit.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add audio/synth16bit.mjs test/synth16bit.test.mjs
git commit -m "feat(audio): add 3-channel 16-bit synth and FFmpeg frame-ducked unnormalized mixer"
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
- Consumes: `episodes/<slug>/meta.json`, beat manifest JSON produced by `exportBeatsForTts` (`{ episodeSlug, lang, fps, tts, scenes: [{ id, beats: [{ id, text, minDuration }] }] }`)
- Produces:
  - `audio/requirements-vi.txt`: pins `vieneu==3.9.0`, `onnxruntime>=1.20.1,<2.0`, `soundfile>=0.12.1`
  - `audio/requirements-en.txt`: pins `kokoro-onnx==0.6.1`, `onnxruntime>=1.20.1,<2.0`, `soundfile>=0.12.1`, `scipy>=1.13.0`
  - `audio/download_kokoro_models.py`: `KOKORO_FILES` with exact URLs + SHA-256 digests (`beb0d184...`, `bca610b8...`), `verify_sha256(path, expected) -> bool`, `ensure_kokoro_models(cache_dir) -> tuple[Path, Path]` + CLI `--cache-dir <dir>`
  - `audio/tts.py`: `select_engine(lang) -> "vieneu" | "kokoro"`, `resample_to_48k(samples, orig_sr) -> list[float]`, `synthesize_episode_tts(meta, episode_spec, out_dir, synth_fn=None) -> dict` (writes 48 kHz WAVs + `timing.json`), CLI `python3 audio/tts.py --episode-json <path> --meta <meta.json> --out-dir <dir> --timing-out <timing.json> [--kokoro-cache <dir>]`

- [ ] **Step 1: Write the failing Python tests (`test/test_tts.py`)**

Using Python stdlib `unittest`:
1. `test_select_engine_routes_by_lang`: `'vi' -> 'vieneu'`, `'en' -> 'kokoro'`, unknown language raises `ValueError`.
2. `test_verify_sha256_accepts_match_and_rejects_corruption`: valid digest passes, tampered file fails.
3. `test_synthesize_episode_stretches_beat_with_exact_padding`: mock `synth_fn` returning 4.0s @ 48 kHz for `minDuration = 3.0` → `end - start == 4.7` (`4.0 + 0.25 + 0.45`), `speechStart == start + 0.25`, `speechEnd == start + 4.25`.
4. **[Review Focus #3]** `test_empty_dialogue_transition_beat_skips_tts`: beat with `text: "   "` and `minDuration: 1.8` does NOT call `synth_fn`, keeps duration `1.8`, emits `speechStart: None`, `speechEnd: None`, `wavFile: None`.
5. `test_vieneu_enforces_fp32_precision`: `VieNeuAdapter` initializes `Vieneu(mode="v3turbo", precision="fp32")`.
6. `test_kokoro_resamples_24k_to_48k`: `resample_to_48k` doubles length accurately for 24 kHz → 48 kHz (uses `scipy.signal.resample_poly` when installed and pure-Python linear interpolation fallback so local devbox tests run with stdlib only).

- [ ] **Step 2: Run test to verify it fails**

Run: `python3 -m unittest discover -s test -p "test_*.py" -v`
Expected: FAIL with `ModuleNotFoundError`.

- [ ] **Step 3: Implement `requirements-vi.txt`, `requirements-en.txt`, `download_kokoro_models.py`, `tts.py`, and `audio/voices/README.md`**

- `download_kokoro_models.py`: downloads to `.part`, checks SHA-256 before `os.replace`, retries up to 3× with backoff, skips already-verified cached files.
- `tts.py`: lazy-imports `vieneu` inside `VieNeuAdapter` (`mode="v3turbo"`, `precision="fp32"`, default `voice="Hải Đăng"`, optional `ref_audio`) and `kokoro_onnx` inside `KokoroAdapter` (default `voice="af_heart"`, `lang="en-us"`, resamples 24 → 48 kHz); writes 16-bit 48 kHz WAV via stdlib `wave` + `array('h')`.
- `audio/voices/README.md`: public-repo hygiene rules (only CC0 / public voice clips allowed).

- [ ] **Step 4: Run tests to verify pass**

Run: `python3 -m unittest discover -s test -p "test_*.py" -v`
Expected: PASS.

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
- Consumes: `engine/core/timeline.mjs` (`computeDefaultTiming`, `exportBeatsForTts`), `renderer/http-server.mjs`, `renderer/validate-episode.mjs`, `audio/synth16bit.mjs`, `audio/tts.py`, `renderer/ci-deps/node_modules/.bin/seek2mp4`
- Produces:
  - `renderer/verify-mp4.mjs`: `parseVolumeDetect(stderr) -> { meanVolumeDb: number | null, maxVolumeDb: number | null }`, `evaluateMp4Probe({ probeJson, fileSizeBytes, meanVolumeDb, expectedDuration, expectedFps = 30 }) -> { ok: boolean, errors: string[] }`, `verifyMp4File({ mp4Path, timingPath }) -> Promise<{ ok: boolean, errors: string[] }>` + CLI `node renderer/verify-mp4.mjs <mp4> --timing <timing.json>`
  - `renderer/render-episode.mjs`: `buildRenderPlan({ episodeDir, outDir, meta, port, totalDuration, ciDepsDir }) -> RenderPlan`, `renderEpisode({ episodeDir, outDir, ttsOverride, langOverride, voiceOverride, kokoroCacheDir }) -> Promise<{ mp4Path, thumbPath, timingPath }>` + CLI `node renderer/render-episode.mjs <episodeDir> --out-dir <dir> [--tts on|off] [--lang vi|en] [--voice <name>] [--kokoro-cache <dir>]`

- [ ] **Step 1: Write the failing tests (`test/render-and-verify.test.mjs`)**

Include tests verifying:
1. `parseVolumeDetect` extracts `-14.2` from FFmpeg `mean_volume: -14.2 dB` output and returns `null` when absent.
2. **[Review Focus #4]** `evaluateMp4Probe` passes valid `1080×1920`, `h264`, `30/1` fps, `aac`, `48000` Hz, `36.4s` (within `±0.25s`), `2.5 MB`, `-15.0 dB`, and rejects every failure mode: missing audio stream, silent audio (`-75.0 <= -60`), wrong resolution (`720×1280`), wrong FPS (`60/1`), duration drift `> 0.25s`, and file `<= 100 KB`.
3. `buildRenderPlan` resolves `seek2mp4` inside `renderer/ci-deps/node_modules/.bin/seek2mp4`, passes clean entry URL `http://127.0.0.1:${port}/engine/player.html?episode=${slug}&timing=/__timing.json` (no duplicate `&render=1` in URL!), passes exact CLI args `['render', entryUrl, '-o', videoOnlyPath, '--width', '1080', '--height', '1920', '--fps', '30', '--duration', String(totalDuration), '--query', 'render=1', '--seek', 'custom']`, and enables `audio/tts.py` iff effective `tts.enabled === true`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/render-and-verify.test.mjs`
Expected: FAIL with missing `renderer/verify-mp4.mjs` and `renderer/render-episode.mjs`.

- [ ] **Step 3: Implement `renderer/verify-mp4.mjs` and `renderer/render-episode.mjs`**

- `verify-mp4.mjs`: invokes `ffprobe -v error -show_format -show_streams -of json <mp4>` and `ffmpeg -i <mp4> -af volumedetect -f null -`, runs `evaluateMp4Probe`, exits non-zero with itemized reasons if `!ok`.
- `render-episode.mjs`:
  1. Loads `meta.json` + applies `--tts`/`--lang`/`--voice` overrides + runs `validateEpisode`.
  2. If effective `tts.enabled === true`: writes `exportBeatsForTts(effectiveMeta, episode)` to `<tmpDir>/beats.json`, invokes `python3 audio/tts.py --episode-json <tmpDir>/beats.json --meta <tmpDir>/meta-effective.json --out-dir <tmpDir>/tts --timing-out <outDir>/<slug>-timing.json [--kokoro-cache <dir>]`. Else computes default timing via `computeDefaultTiming` → `<outDir>/<slug>-timing.json`.
  3. Runs `audio/synth16bit.mjs` → `<tmpDir>/soundtrack.m4a`.
  4. Starts `startStaticServer({ rootDir, extraFiles: { '/__timing.json': timingJsonText } })` inside `try/finally`.
  5. Runs `buildRenderPlan(...).seek2mp4Cmd` (`--query render=1 --seek custom --width 1080 --height 1920 --fps 30 --duration <totalDuration>`).
  6. Muxes `video-only.mp4` + `soundtrack.m4a` via `ffmpeg -y -i video-only.mp4 -i soundtrack.m4a -c:v copy -c:a copy -movflags +faststart <outDir>/<slug>.mp4`.
  7. Extracts `<outDir>/<slug>-thumb.png` at ~25% of `totalDuration`.
  8. Runs `verifyMp4File` and throws if `!ok`.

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
- Consumes: `episodes/*/meta.json`, `engine/`, GitHub Releases metadata JSON
- Produces:
  - `site/build-site.mjs`: `buildEpisodesCatalog({ episodes, releases, repoSlug, basePath = '/super-dog' }) -> CatalogEntry[]`, `buildStaticSite({ rootDir, outDir, releases, repoSlug, basePath }) -> Promise<{ count: number, catalogPath: string }>` + CLI `node site/build-site.mjs --out _site --repo qu4nc0d3r/super-dog [--base-path /super-dog] [--releases-json <file>]`
  - `_site/` staged directory containing `index.html`, `style.css`, `app.js`, `episodes.json`, `engine/`, `episodes/`, and downloaded `assets/<slug>-thumb.png` + `assets/<slug>-timing.json`

- [ ] **Step 1: Write the failing tests (`test/site-builder.test.mjs`)**

Include tests verifying:
1. `buildEpisodesCatalog` merges `episodes/*/meta.json` with matching `ep-<slug>` Releases (attaching `mp4Url`, `thumbRel`, `timingRelFromEngine: '../assets/<slug>-timing.json'`, `publishedAt`, `shortCopy`), sorts newest first, and handles unreleased episodes cleanly (`mp4Url: null`, interactive player still linked).
2. **[Review Focus #5]** `buildStaticSite` preserves all previously released episodes when rebuilding `_site/` (e.g., on an `engine/`-only or `site/`-only push) and writes valid relative URLs compatible with `/super-dog/`.
3. `site/index.html` & `site/app.js` render the 3 mobile actions per episode (**Tải MP4 trực tiếp**, **Xem tương tác ngay**, **Copy Caption & Hashtags**) plus an explicit `<video>` inline-playback fallback message for iOS Safari.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/site-builder.test.mjs`
Expected: FAIL with missing `site/*`.

- [ ] **Step 3: Implement `site/build-site.mjs`, `site/index.html`, `site/style.css`, and `site/app.js`**

- `build-site.mjs`: copies `site/{index.html,style.css,app.js}`, `engine/`, and `episodes/` into `_site/`, downloads `<slug>-thumb.png` and `<slug>-timing.json` from Releases into `_site/assets/` in CI (so `player.html` loads `../assets/<slug>-timing.json` same-origin with zero CORS issues), writes `_site/episodes.json`.
- `site/index.html` + `style.css` + `app.js`: crisp 16-bit dark-navy retro RPG card layout designed for 1-handed mobile use (`>= 44px` tap targets), loads bundled `./engine/fonts/fonts.css`, renders thumbnail, language & TTS badges, **Tải MP4 trực tiếp**, **Xem tương tác ngay** (`./engine/player.html?episode=${ep.slug}${ep.timingRelFromEngine ? `&timing=${encodeURIComponent(ep.timingRelFromEngine)}` : ''}`), **Copy Caption & Hashtags**, and expandable `<video playsinline controls preload="none">` with `onerror` fallback hint for iOS Safari.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/site-builder.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add site/ test/site-builder.test.mjs
git commit -m "feat(site): add mobile-first 16-bit GitHub Pages gallery and static site builder"
```

---

### Task 10: Antigravity `/video16bit` Workspace Plugin & Art/Audio Guide

**Files:**
- Create: `.agents/plugins/video16bit/plugin.json`
- Create: `.agents/plugins/video16bit/rules/AGENTS.md`
- Create: `.agents/plugins/video16bit/skills/video16bit/SKILL.md`
- Create: `.agents/plugins/video16bit/skills/video16bit/references/art-and-audio-guide.md`
- Test: `test/plugin.test.mjs`

**Interfaces:**
- Consumes: `engine/`, `renderer/validate-episode.mjs`, `renderer/preview-keyframes.mjs`, `engine/core/constants.mjs`
- Produces: Discoverable Antigravity workspace plugin `.agents/plugins/video16bit/` exposing slash skill `/video16bit` (create mode + edit mode `sửa tập <slug>`)

- [ ] **Step 1: Write the failing plugin tests (`test/plugin.test.mjs`)**

Include tests verifying:
1. `.agents/plugins/video16bit/plugin.json` parses with `"name": "video16bit"`.
2. `.agents/plugins/video16bit/skills/video16bit/SKILL.md` has valid YAML frontmatter with `name: video16bit` and non-empty `description`.
3. `SKILL.md` explicitly covers: create mode + edit mode (`sửa tập <slug>`), defaults (`tts: false`, `Hải Đăng` VI / `af_heart` EN), unified `PixelBuffer` pure `seek(t)` contract, 5-point visual self-audit checklist, 1-step review gate displaying `ttsText` + estimated durations + 4–6 keyframe PNGs (`--safe-zone`), and `auto` flag.
4. `references/art-and-audio-guide.md` documents all 5 `PALETTES`, all 4 `MUSIC_MOODS`, and all 9 `SFX_NAMES`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/plugin.test.mjs`
Expected: FAIL with missing `.agents/plugins/video16bit/` files.

- [ ] **Step 3: Author `.agents/plugins/video16bit/` files**

- `plugin.json`: plugin manifest (`"name": "video16bit"`).
- `rules/AGENTS.md`: concise always-on constraints (pure stateless `draw(buf, state)`, 3-tone shading + 1px dark outline + Bayer dither, Safe Zone, public-repo hygiene, zero binary commits).
- `skills/video16bit/SKILL.md`: actionable runbook for `/video16bit` covering both new-episode creation and editing existing `<slug>`, invoking `npm run validate` + `npm run preview -- --safe-zone`, inspecting PNGs via `view_file` against the 5-point checklist, presenting the 1-step approval package unless `auto`, pushing `episodes/<slug>/`, and reporting Actions/Release/Pages URLs.
- `references/art-and-audio-guide.md`: concise examples for `PALETTES`, `PixelBuffer`, `rasterizePath`, multi-frame ASCII sprites, `drawOrganicSurface`, `MUSIC_MOODS`, and `SFX_NAMES`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test test/plugin.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add .agents/ test/plugin.test.mjs
git commit -m "feat(plugin): add /video16bit Antigravity workspace plugin and art/audio guide"
```

---

### Task 11: Bilingual Reference Verification Episodes & Chrome Keyframe Visual QA

**Files:**
- Create: `episodes/tattoo-ink-skin/meta.json`
- Create: `episodes/tattoo-ink-skin/scenes.mjs`
- Create: `episodes/black-hole-evaporation/meta.json`
- Create: `episodes/black-hole-evaporation/scenes.mjs`
- Test: `test/demo-episodes.test.mjs`

**Interfaces:**
- Consumes: `engine/`, `renderer/validate-episode.mjs`, `renderer/preview-keyframes.mjs`
- Produces:
  - `episodes/tattoo-ink-skin/`: 6-scene multi-beat Vietnamese reference episode (`tts.enabled: false` default, `medical_anatomy`, `curious_science`) matching *Lifeinbits* visual craft
  - `episodes/black-hole-evaporation/`: 4-scene English cosmic episode (`lang: "en"`, `tts.enabled: true`, `voice: "af_heart"`, `palette: "cosmic_space"`, `musicMood: "cosmic_wonder"`, real English digits/units `"100%"` / `"60 billion years"`, and a dialogue-free `zoom_dive` transition beat)

- [ ] **Step 1: Write the failing episode tests (`test/demo-episodes.test.mjs`)**

Include tests verifying:
1. `validateEpisode('episodes/tattoo-ink-skin')` returns `ok === true`, `errors: []`, `>= 6` scenes, at least one multi-beat scene (`beats.length >= 2`), uses `zoom_dive` and `glitch_rewind`, and passes pure out-of-order `seek(t)` evaluation.
2. `validateEpisode('episodes/black-hole-evaporation')` returns `ok === true`, `errors: []`, `lang === 'en'`, `tts.enabled === true`, includes a dialogue-free transition beat, and includes English digits/units for authentic Kokoro-82M verification.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/demo-episodes.test.mjs`
Expected: FAIL with missing `episodes/tattoo-ink-skin/` and `episodes/black-hole-evaporation/`.

- [ ] **Step 3: Build `episodes/tattoo-ink-skin/` and `episodes/black-hole-evaporation/`**

- `episodes/tattoo-ink-skin/{meta.json,scenes.mjs}`: top-down skin pore grid + purple heart stencil + gloved hand & tattoo machine (`rasterizePath` with 3-tone shading & 1px outline) + needle sparks, `zoom_dive` speed-lines, `GIỜ 1` cross-section epidermis bricks/collagen/crimson-blue blood vessels/needle/ink cloud, multi-beat `GIỜ 2 → GIỜ 6` pulsing rings + multi-frame macrophage ASCII sprites engulfing ink + rising `SƯNG` bar (`0.2 → 0.92`) + callouts (`BIỂU BÌ`, `MỰC XĂM`, `ĐẠI THỰC BÀO`), `NGÀY 1 → NGÀY 7` top-down & cross-section scab flaking, `NHIỀU NĂM SAU` cellular relay + translucent purple heart silhouette, and `TUA LẠI` `glitch_rewind` seamless loop.
- `episodes/black-hole-evaporation/{meta.json,scenes.mjs}`: dithered `cosmic_space` starfield + glowing accretion disk + `zoom_dive` (dialogue-free transition beat!) + Hawking radiation virtual particle pair splitting at event horizon (`callouts: EVENT HORIZON, PHOTON, ANTI-PARTICLE`) + shrinking black hole `MASS` meter (`1.0 → 0.05`) + `REWIND` seamless loop.

- [ ] **Step 4: Run local validator & Chrome CDP keyframe preview and visually inspect PNGs**

- Run: `node renderer/validate-episode.mjs episodes/tattoo-ink-skin && node renderer/validate-episode.mjs episodes/black-hole-evaporation`
- Run: `node renderer/preview-keyframes.mjs episodes/tattoo-ink-skin --out tmp/preview-tattoo --count 6 --safe-zone && node renderer/preview-keyframes.mjs episodes/black-hole-evaporation --out tmp/preview-bh --count 4 --safe-zone`
- Visually inspect the generated PNGs via `view_file` against the 5-point art checklist (crisp 6× pixel art, 3-tone shading + dark outlines + dithering, zero broken Vietnamese diacritics, 100% Safe Zone compliance). Refine `scenes.mjs` if any frame looks flat or misaligned.

- [ ] **Step 5: Run full local test suite to verify pass**

Run: `npm test && python3 -m unittest discover -s test -p "test_*.py" -v`
Expected: PASS (100% of Node + Python tests green).

- [ ] **Step 6: Commit**

```bash
git add episodes/tattoo-ink-skin/ episodes/black-hole-evaporation/ test/demo-episodes.test.mjs
git commit -m "feat(episodes): add bilingual Vietnamese and English 16-bit verification episodes"
```

---

### Task 12: GitHub Actions CI/CD Workflow & Live Public Repo E2E Verification

**Files:**
- Create: `renderer/detect-changes.mjs`
- Create: `.github/workflows/render-episode.yml`
- Test: `test/workflow.test.mjs`

**Interfaces:**
- Consumes: `renderer/render-episode.mjs`, `renderer/verify-mp4.mjs`, `site/build-site.mjs`, `audio/download_kokoro_models.py`, `renderer/ci-deps/package-lock.json`, `audio/requirements-{vi,en}.txt`
- Produces:
  - `renderer/detect-changes.mjs`: `classifyChangedFiles(changedPaths: string[]) -> { episodes: string[], deployPages: boolean }`, `parseDispatchSlugs(raw: string) -> string[]`, `discoverAllEpisodes(rootDir) -> string[]` + CLI supporting `--before <sha> --after <sha>` (handling initial push `0000...0000` cleanly!) and `--dispatch-slugs "<s1, s2>"`
  - `.github/workflows/render-episode.yml`: 3-job workflow (`plan` → `render` matrix → `deploy-pages`)

- [ ] **Step 1: Write the failing tests (`test/workflow.test.mjs`)**

Include tests verifying:
1. **[Review Focus #5]** `classifyChangedFiles`:
   - `['episodes/tattoo-ink-skin/scenes.mjs']` → `{ episodes: ['tattoo-ink-skin'], deployPages: true }`
   - `['episodes/ep-a/meta.json', 'episodes/ep-b/scenes.mjs']` → `{ episodes: ['ep-a', 'ep-b'], deployPages: true }`
   - `['engine/gfx/palettes.mjs']` or `['site/app.js']` → `{ episodes: [], deployPages: true }`
   - `['README.md']` → `{ episodes: [], deployPages: false }`
2. `parseDispatchSlugs('tattoo-ink-skin, black-hole-evaporation , ')` → `['tattoo-ink-skin', 'black-hole-evaporation']`.
3. Initial push (`before === '0000000000000000000000000000000000000000'`) discovers all valid `episodes/*/` folders and sets `deployPages: true`.
4. `.github/workflows/render-episode.yml` contains all critical CI guardrails:
   - `ubuntu-24.04`, `fetch-depth: 0` in `plan`, `libsndfile1` in `apt-get`
   - `permissions:` with `contents: write` on `render` job, and `pages: write` + `id-token: write` on `deploy-pages`
   - `max-parallel: 2`, `fail-fast: false`
   - `concurrency:` with `group: pages-deploy` and `cancel-in-progress: false`
   - `deploy-pages` runs even on partial render matrix failure (`needs.plan.outputs.deploy_pages == 'true' && needs.plan.result == 'success'`, NOT gating on `needs.render.result == 'success'`)
   - Conditional Python/TTS install & cache gated on resolved `tts_enabled == 'true'` and `lang == 'vi'` / `lang == 'en'`
   - `actions/upload-pages-artifact` + `actions/deploy-pages`, `gh release` using `ep-${{ matrix.slug }}` + `--clobber`, and `workflow_dispatch` inputs (`episode_slug`, `tts_override`, `lang_override`, `voice_override`).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/workflow.test.mjs`
Expected: FAIL with missing `renderer/detect-changes.mjs` and `.github/workflows/render-episode.yml`.

- [ ] **Step 3: Implement `renderer/detect-changes.mjs` and `.github/workflows/render-episode.yml`**

- `render-episode.yml` jobs:
  - `plan`: `actions/checkout@v4` with **`fetch-depth: 0`**, runs `renderer/detect-changes.mjs` handling `workflow_dispatch`, initial push (`before == 0000...0000`), and regular `git diff --name-only <before> <after>`.
  - `render`: `permissions: { contents: write }`, `if: needs.plan.outputs.has_episodes == 'true'`, `strategy: { matrix: { slug: fromJson(needs.plan.outputs.episodes_json) }, max-parallel: 2, fail-fast: false }`:
    - Step `resolve-meta`: Node one-liner reading `episodes/${slug}/meta.json` + `workflow_dispatch` overrides (`tts_override`, `lang_override`, `voice_override`) to emit outputs `tts_enabled`, `lang`, `voice`.
    - Installs `ffmpeg libsndfile1 libnss3 libgtk-3-0t64 libgbm1 libasound2t64 libxkbcommon0 libdrm2`.
    - Sets up Node 22 + caches `renderer/ci-deps/package-lock.json` + `~/.cache/electron`, runs `npm ci --prefix renderer/ci-deps` and `renderer/ci-deps/node_modules/.bin/seek2mp4 setup`.
    - If `tts_enabled == 'true' && lang == 'vi'`: sets up Python 3.12, caches `.venv-vi` + `~/.cache/huggingface` keyed by `hashFiles('audio/requirements-vi.txt')`, installs `audio/requirements-vi.txt`.
    - If `tts_enabled == 'true' && lang == 'en'`: sets up Python 3.12, caches `.venv-en` + `~/.cache/kokoro-v1.1` keyed by `hashFiles('audio/requirements-en.txt')`, installs `audio/requirements-en.txt`, runs `python3 audio/download_kokoro_models.py --cache-dir ~/.cache/kokoro-v1.1`.
    - Runs `node renderer/render-episode.mjs episodes/${slug} --out-dir dist/${slug}` with resolved overrides and `--kokoro-cache ~/.cache/kokoro-v1.1` (internally runs `verify-mp4.mjs`).
    - Atomically creates or updates Release `ep-${slug}` (`gh release view` → `gh release upload --clobber` + `gh release edit --notes-file` OR `gh release create`).
  - `deploy-pages`: `needs: [plan, render]`, `if: always() && needs.plan.outputs.deploy_pages == 'true' && needs.plan.result == 'success'`, `concurrency: { group: pages-deploy, cancel-in-progress: false }`, `permissions: { contents: read, pages: write, id-token: write }`:
    - Fetches all existing Releases via `gh api repos/${{ github.repository }}/releases --paginate`, runs `node site/build-site.mjs --out _site --repo ${{ github.repository }} --base-path /${{ github.event.repository.name }}`, deploys via `actions/upload-pages-artifact@v3` + `actions/deploy-pages@v4`.

- [ ] **Step 4: Run all tests locally**

Run: `npm test && python3 -m unittest discover -s test -p "test_*.py" -v`
Expected: PASS (100% green).

- [ ] **Step 5: Commit workflow & helper**

```bash
git add renderer/detect-changes.mjs .github/workflows/render-episode.yml test/workflow.test.mjs
git commit -m "ci: add hardened GitHub Actions workflow for multi-mode render, Releases, and Pages"
```

- [ ] **Step 6: Explicit Confirmation Gate → Live Public Repo & 3-Mode E2E CI Verification**

- **Confirmation checkpoint:** Confirm with the user one final time before running `gh repo edit qu4nc0d3r/super-dog --visibility public --accept-visibility-change-consequences` and pushing `main`.
- Enable GitHub Pages with `build_type: workflow` (`gh api -X POST repos/qu4nc0d3r/super-dog/pages -f build_type=workflow`).
- Push `main` → automatic matrix run verifies BOTH **Mode 1 (`tattoo-ink-skin`, VI pure 16-bit no-TTS)** AND **Mode 3 (`black-hole-evaporation`, EN `Kokoro-82M` ONNX CPU)** in parallel, publishing Releases `ep-tattoo-ink-skin` & `ep-black-hole-evaporation` and deploying the 2-card gallery at `https://qu4nc0d3r.github.io/super-dog/`.
- Trigger `workflow_dispatch` for **Mode 2 (`tattoo-ink-skin`, `tts_override=on` → VI `VieNeu-TTS v3 Turbo` ONNX CPU `fp32`)** → verify `verify-mp4.mjs` passes and Release `ep-tattoo-ink-skin` overwrites cleanly (`--clobber`) without duplicate tags, then verify live `https://qu4nc0d3r.github.io/super-dog/` renders both episodes and interactive players cleanly.
