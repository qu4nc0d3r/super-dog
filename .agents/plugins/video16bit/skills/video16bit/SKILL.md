---
name: video16bit
description: "Create or edit 16-bit RPG educational 9:16 Short episodes for the super-dog repository from any folder, run local validation and Chrome CDP --safe-zone keyframe previews with a 5-point visual self-audit, pause for a 1-step user review gate unless auto is requested, and push to GitHub Actions for zero-cost MP4 rendering, Release publishing, and GitHub Pages deployment."
---

# `/video16bit` — 16-Bit RPG Short Production Runbook

Use this skill whenever the user invokes `/video16bit` to create a new 16-bit RPG educational Short or edit and re-render an existing episode.

Consult [`references/art-and-audio-guide.md`](./references/art-and-audio-guide.md) before authoring `scenes.mjs` for exact `PALETTES`, `PixelBuffer` / `state.gfx` helpers, organic surface kinds, `MUSIC_MOODS`, and `SFX_NAMES`.

For Phàm Nhân Tu Tiên (Hàn Lập, tu tiên, the donghua channel), also follow [`../pham-nhan-tu-tien/SKILL.md`](../pham-nhan-tu-tien/SKILL.md): it sets the cast, tone, story facts and channel for those episodes.

---

## 0. Find the super-dog Workspace

This skill may be installed globally and invoked from any folder, but episodes only build inside the `tonny-yah/super-dog` repository. Before anything else, settle on `<repo>`, the first of these that contains both `engine/player.mjs` and `renderer/validate-episode.mjs`:

1. The current git repository root (`git rev-parse --show-toplevel`).
2. `~/super-dog`.
3. Otherwise, tell the user in one line, then get a copy: in a Claude Code cloud session, attach `tonny-yah/super-dog` with the `add_repo` tool and clone it as that tool says; elsewhere, run `git clone https://github.com/tonny-yah/super-dog.git ~/super-dog`.

Then:

- Run every command below from `<repo>` and write files only under `<repo>`. Never create `episodes/` in the folder the user happened to be in.
- Read `<repo>/AGENTS.md`. It is not loaded automatically when the session started elsewhere.
- If the copy already existed, on a clean `main` run `git pull --ff-only`. If it has uncommitted changes or another branch checked out, leave them alone and tell the user.
- The files in `<repo>` win over this installed copy of the skill. If `<repo>/.agents/plugins/video16bit/skills/video16bit/SKILL.md` differs, follow the repository's version.
- Node.js 22.12+ is required. No `npm install` is needed.

---

## 1. Parse Command Mode & Options

### Supported Modes

1. **Create mode:**
   `/video16bit <topic> [lang, tts, voice, speed, duration, palette, mood, auto]`
   - Example: `/video16bit cách lò vi sóng làm nóng thức ăn, tiếng việt, có giọng đọc Mai Anh, 40s`
   - Example: `/video16bit how black holes evaporate, english, tts on, auto`
   - Derive a clean lowercase ASCII slug (`[a-z0-9-]+`, matching `/^[a-zA-Z0-9_-]+$/`) for `episodes/<slug>/`.
2. **Edit mode (`sửa tập <slug>`):**
   `/video16bit sửa tập <slug>: <requested changes>` (or English `edit episode <slug>: ...`)
   - Read existing `episodes/<slug>/meta.json` and `episodes/<slug>/scenes.mjs`.
   - Keep `<slug>` unchanged so pushing to `main` re-renders and atomically updates the existing GitHub Release `ep-<slug>`.

### Defaults

| Option | Default | Notes |
| --- | --- | --- |
| `lang` | `"vi"` (or `"en"` if prompt is English) | Valid values: `"vi"`, `"en"` |
| `fps` | `30` | Standard `1080×1920 @ 30 fps` Short |
| `tts` | `tts: false` (`tts.enabled: false`) | Opt-in via `tts on`, `có giọng đọc`, or naming a voice |
| `tts.voice` | `"Hải Đăng"` (`vi`) / `"af_heart"` (`en`) | `vi` → VieNeu-TTS v3 Turbo (`fp32`, 48 kHz); `en` → Kokoro-82M (24 → 48 kHz) |
| `tts.speed` | `1.0` | Typical range `0.85..1.25` |
| `tts.refAudio` | `null` | Never commit private audio; CC0/Public Domain only |
| Target duration | `30–45s` | Hard Short warning threshold: `<= 60s` |
| `auto` flag | `false` | When `auto` is specified, skip the 1-step user review gate after passing validation & the 5-point self-audit |

---

## 2. Research, Script & Data Contracts

1. Verify key facts for the topic so explanations are accurate, concrete, and memorable.
2. Design a tight **30–45s** arc:
   - **0–3s Hook:** Instant visual curiosity + punchy opening beat.
   - **5–7 Scenes (multi-beat supported):** Group consecutive HUD/meter/dialogue beats that share a backdrop inside one scene's `beats[]` array instead of jarring hard cuts.
   - **Seamless Loop Ending:** End with a brief rewind scene (`transitionIn: "glitch_rewind"`, `hudTime: { icon: "rewind", label: "TUA LẠI" }` or `"REWIND"`, `sfxCues: [{ at: 0.1, name: "glitch_rewind" }]`) that converges byte-identically to frame 0.
3. Write `episodes/<slug>/meta.json`:
   ```json
   {
     "slug": "<slug>",
     "title": "<short title>",
     "topic": "<topic description>",
     "lang": "vi",
     "fps": 30,
     "palette": "medical_anatomy",
     "musicMood": "curious_science",
     "tts": { "enabled": false, "voice": "Hải Đăng", "speed": 1.0, "refAudio": null },
     "shortCopy": {
       "caption": "<engaging 1–2 sentence caption>",
       "hashtags": ["#16bit", "#pixelart", "#khoahoc"]
     },
     "thumbnail": { "scene": "<scene id>", "beat": "<beat id>", "at": 0.95 },
     "createdAt": "YYYY-MM-DD"
   }
   ```
   - **`thumbnail`** picks the video moment used as the cover image. `at` is the `0..1` progress through the beat; `beat` may be omitted for the scene's first beat. Choose a frame with the character, a strong expression, and finished dialogue, which usually means `at` near `0.95` (the default). Without it the cover falls at 25% of the video, wherever that lands.
4. Write `episodes/<slug>/scenes.mjs` exporting `export const episode = { scenes: [...] }`:
   - **Dialogue limits:** Locked `12px 'Fusion Pixel'` box allows **`<= 3` lines** and **`<= 26` characters/line** (NFC-normalized). Without TTS, beat duration respects `max(minDuration, dialogue.length / 18 + 0.25 + 0.45)`.
   - **`ttsText` hygiene:** Whenever `tts.enabled === true` (or when abbreviations/numbers/units/loanwords appear), provide a dedicated `ttsText` per beat in natural spoken phrasing so `VieNeu-TTS` (~180 syllables/min) or `Kokoro-82M` (~150 words/min) pronounces every token cleanly. Each spoken beat stretches to `max(minDuration, wavDuration + 0.25 + 0.45)`.
   - **Unified `PixelBuffer` (`180×320`) pure `seek(t)` contract:**
     - Implement `draw(buf, state)` writing strictly into `buf` (`PixelBuffer(180, 320)`, `state.buf === buf`, upscaled `6×` nearest-neighbor to `1080×1920`) via `state.gfx` helpers (`surface`, `ditherFill`, `rasterizePath`, `sprite`, `selectSpriteFrame`, `particleBurst`, `flow`, `flakes`, `radarPulse`, `createLayer`, `composite`, `cameraTransform`, `applyCamera`) and queuing labels via `state.ui.callout(...)`.
     - **Use the shared cast and props first:** `state.gfx.character(...)` for every person (pick an expression and pose per beat, and pass `talking: state.isSpeaking`), plus `gasCloud`, `molecule`, `droplet`, `cell`, and `showerhead`. Build missing objects with `state.gfx.solid(...)`. See section 3 of the guide.
     - Zero cross-frame mutable state and zero `Math.random()`. Import deterministic helpers via relative paths from `episodes/<slug>/scenes.mjs` (`../../engine/core/random.mjs`, `../../engine/core/easing.mjs`) and derive all animation from `state.t`, `state.sceneTime`, `state.beatProgress`, and `state.seed` so arbitrary out-of-order `seek(t)` calls are byte-identical.
     - Use valid `transitionIn` (`"none" | "hard_cut" | "zoom_dive" | "glitch_rewind"`), `hudTime.icon` (`"play" | "ff" | "rewind" | "pause" | "clock"`), `meters` (`from`/`to` in `[0, 1]`), and `sfxCues` (`at` in `[0, 1]`, name from the 9 engine `SFX_NAMES`). Single-beat scenes may omit `beats[]` and place beat fields directly on the scene object (normalized automatically).

---

## 3. Local Lightweight Verification (Zero TTS / Electron / FFmpeg)

Run both local commands from the repository root:

```bash
npm run validate -- episodes/<slug>
npm run preview -- episodes/<slug> --out tmp/preview-<slug> --count 6 --safe-zone
```

- `npm run validate` must exit `0` (`Validation: VALID`) with zero errors and prints the beat-by-beat table including `ttsText` and estimated durations (`no-TTS` vs `Estimated TTS duration`).
- `npm run preview` uses system Chrome CDP against an ephemeral `127.0.0.1` HTTP server to capture 4–6 full `1080×1920` PNG keyframes with the `--safe-zone` overlay and verifies `fontsLoaded=true` (`Fusion Pixel` + `VT323`). When `meta.json` sets `thumbnail`, it also writes `thumbnail.png`, the cover image to review.

---

## 4. Mandatory 5-Point Visual Self-Audit

Open every generated keyframe PNG (`tmp/preview-<slug>/keyframe-01.png` … `keyframe-06.png`) using `view_file` and score all **5 criteria** before showing anything to the user:

1. **Foreground / background separation:** Focal subjects stand out cleanly from the backdrop via 1px dark `palette.outline`, 3-tone shading, and contrast.
2. **No large flat untextured areas:** Backdrops and structures use Bayer 4×4 dithering (`ditherFill`) or procedural organic surfaces (`gfx.surface(...)`) — no large unshaded solid fills.
3. **Primary motion + secondary particles:** Keyframes show clear action progression across beats plus deterministic secondary detail (particles, flows, flakes, pulses, or multi-frame sprites).
4. **Crisp Vietnamese/English diacritics & zero overflow:** Text renders cleanly in `Fusion Pixel` / `VT323` with full diacritics, zero fallback system fonts, and zero dialogue box overflow (`<= 3` lines, `<= 26` chars/line).
5. **Safe Zone compliance:** Top-left HUD, meters, diagram callouts, JRPG dialogue box, and main subjects lie strictly inside the green dashed Safe Zone (`top >= 180`, `bottom <= 1500`, `left >= 48`, `right <= 920` on `1080×1920`) with zero label collisions.

If **any** point fails, refine `episodes/<slug>/scenes.mjs` or `meta.json` and re-run Step 3 and Step 4 until all 5 points pass cleanly.

---

## 5. 1-Step User Review Gate (Skip Only With `auto`)

- If the user passed the `auto` flag, skip this pause and proceed directly to Step 6.
- Otherwise, present a single concise **1-step review package** containing:
  1. **Episode spec:** `slug`, `lang`, `palette`, `musicMood`, TTS setting (`enabled`, `voice`, `speed`), no-TTS duration, and estimated TTS duration.
  2. **Beat-by-beat script table:** `Scene / Beat`, `HUD`, `Dialogue`, `ttsText`, and `Estimated Duration` (from `npm run validate`).
  3. **4–6 `--safe-zone` keyframe PNGs** (paths in `tmp/preview-<slug>/` + 5-point self-audit summary).
  4. **Short copy:** `shortCopy.caption` and `shortCopy.hashtags`.
- Ask the user to approve publishing or specify any single-round edits. If edits are requested, apply them, re-run Steps 3–4, and re-confirm.

---

## 6. Commit, Push & Report Public Delivery URLs

1. Verify `git status` stages **only** `episodes/<slug>/meta.json` and `episodes/<slug>/scenes.mjs`, plus, for a donghua episode, the new people and assets it saves in `engine/gfx/xianxia/` with their docs and test lines (never commit `tmp/`, `.png`, `.mp4`, `.wav`, or any binary/secret files).
2. Commit and push to `main`. If the session's own instructions name a working branch or forbid pushing to `main`, push that branch and open a pull request instead; rendering starts once it is merged. If the user cannot push to `tonny-yah/super-dog`, stop and say so:
   ```bash
   git add episodes/<slug>/
   git commit -m "feat(episode): add <slug>"
   git push origin main
   ```
   *(In edit mode `sửa tập <slug>`, use `fix(episode): update <slug>`.)*
3. Report the public GitHub production & download links to the user:
   - **GitHub Actions (render progress):** `https://github.com/tonny-yah/super-dog/actions`
   - **GitHub Release (direct `.mp4` + thumbnail + `timing.json`):** `https://github.com/tonny-yah/super-dog/releases/tag/ep-<slug>`
   - **GitHub Pages (mobile library + interactive player):** `https://tonny-yah.github.io/super-dog/`
