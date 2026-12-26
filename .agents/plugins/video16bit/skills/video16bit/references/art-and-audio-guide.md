# video16bit Art & Audio Reference Guide

Grounded reference for authoring `episodes/<slug>/meta.json` and `episodes/<slug>/scenes.mjs` against the real `engine/` and `audio/` exports.

---

## 1. Resolution, Layers & Shorts Safe Zone

| Layer | Native Size | Scale to Output | Safe Zone Bounds |
| --- | --- | --- | --- |
| Output MP4 (`DEFAULT_FPS = 30`) | `1080×1920` | `1×` | `left >= 48`, `top >= 180`, `right <= 920`, `bottom <= 1500` |
| UI / Text (`Fusion Pixel 12px`, `VT323`) | `360×640` | `3×` nearest | `x: 16..306`, `y: 60..500` (HUD at `x: 18, y: 64`; Dialogue box `x: 18, y: 434, w: 264, h: 64`) |
| Pixel Art (`PixelBuffer`) | `180×320` | `6×` nearest | `x: 8..153`, `y: 30..250` (keep focal subjects inside `y: 65..215`) |

- Locked dialogue typography: `12px 'Fusion Pixel'`, max **`3` lines**, max **`26` chars/line** (NFC-normalized).
- Reading-speed & TTS padding constants (`engine/core/constants.mjs`): `PAD_BEFORE = 0.25`, `PAD_AFTER = 0.45`, `MAX_READ_CPS = 18`.

---

## 2. The 6 Calibrated 16-Bit `PALETTES` (`engine/gfx/palettes.mjs`)

Every palette provides `{ name, bg, bgDark, outline, accent, hudBg, hudBorder, tones }` where `tones` contains five 3-tone ramps (`primary`, `secondary`, `skin`, `highlight`, `danger`), each with `{ shadow, mid, highlight }`.

| Palette Name | Best Topics | Key Base Hexes (`bg` / `bgDark` / `outline` / `accent`) |
| --- | --- | --- |
| `medical_anatomy` | Biology, skin, cells, immune system, medicine | `#26172e` / `#160d1c` / `#1d1024` / `#7ce0d3` |
| `cosmic_space` | Astronomy, black holes, orbits, quantum/relativity | `#101228` / `#080917` / `#0b0d1f` / `#f6c667` |
| `tech_circuit` | Chips, microwaves, lasers, computing, engineering | `#122126` / `#0a1317` / `#0d181c` / `#5eead4` |
| `chemistry_heat` | Combustion, batteries, catalysts, thermal physics | `#1e1624` / `#110c16` / `#170f1d` / `#f6a84c` |
| `nature_earth` | Plants, geology, oceans, climate, animals | `#19261f` / `#0f1813` / `#141f18` / `#e8c56b` |
| `xianxia_jade` | Cultivation (tu tiên) stories, donghua commentary | `#12283a` / `#0a1622` / `#0d1420` / `#f2cf7a` |

---

## 3. Unified `PixelBuffer` & `state.gfx` Toolkit (`engine/gfx/index.mjs`)

`scene.draw(buf, state)` receives a fresh `PixelBuffer(180, 320)` (`state.buf === buf`) pre-cleared to `palette.bgDark`, plus `state.gfx` and `state.ui`.

### Primitives, Bayer Dithering & Layered 3-Tone + Outline

- Direct primitives on `state.gfx` (or `buf`): `clear(color)`, `setPixel(x, y, color, alpha)`, `blendPixel(x, y, color, alpha)`, `fillRect(x, y, w, h, color, alpha)`, `drawLine(x0, y0, x1, y1, color, thickness, alpha)`, `fillCircle(cx, cy, radius, color, alpha)`, `fillPolygon(points, color, alpha)`.
- Bayer 4×4 ordered dither: `state.gfx.ditherFill(x, y, w, h, colorA, colorB, ratio)` (`ratio` in `0..1`).
- Isolated shaded/outlined object layer using `PixelBuffer` methods `applyThreeToneShading(tone)` and `applyAutoOutline(outlineHex)`:

```js
// Layered 3-tone shaded + 1px dark-outlined foreground cell
const cell = state.gfx.createLayer(40, 40);
cell.fillCircle(20, 20, 14, state.palette.tones.highlight.mid);
cell.applyThreeToneShading(state.palette.tones.highlight);
cell.applyAutoOutline(state.palette.outline);
state.gfx.composite(cell, 70, 120);

// Smooth 16-bit Bayer 4x4 backdrop gradient transition
state.gfx.ditherFill(0, 180, 180, 40, state.palette.bg, state.palette.bgDark, 0.5);
```

### Shared Character & Props (use these before drawing your own)

`state.gfx.character(options)` draws the shared chibi RPG character. `(x, y)` is the ground under the feet; the figure is about 62×86 px, so `y: 213` stands it just above the dialogue box. Breathing, blinking, and lip sync come from `t` and `talking`.

```js
state.gfx.character({
  x: 72,
  y: 213,
  t: state.t,
  talking: state.isSpeaking,
  view: 'front',
  expression: state.beatProgress < 0.3 ? 'happy' : 'shock',
  pose: state.beatProgress < 0.3 ? 'wave' : 'shock',
  hairStyle: 'spiky',
  hair: 'black',
  skin: 'light',
  outfit: 'labcoat',
  rim: '#ffb27a',
  outlineHex: state.palette.outline,
});
```

| Option | Values |
| --- | --- |
| `view` | `front`, `right`, `left` |
| `expression` | `neutral`, `happy`, `shock`, `disgust`, `pain`, `think` |
| `pose` | `idle`, `pinch_nose`, `shock`, `think`, `point`, `wave` |
| `hairStyle` | `spiky`, `short`, `bob`, `ponytail` |
| `hair` | `black`, `brown`, `blond`, `red`, `teal`, or a 3-tone ramp |
| `skin` | `light`, `tan`, `brown`, `dark`, or a 3-tone ramp |
| `outfit` | `tshirt`, `labcoat`, `towel` (recolor with `top` / `bottom` ramps) |
| `rim` | Back-light color matching the scene's light source |

Keep the default look (`spiky` + `black` + `light`) for the lead, and vary hair, skin, and outfit for other people. Change expression or pose at least once per scene.

Props, all animated from `t` and offset by `phase`:

- `state.gfx.gasCloud({ x, y, radius, t, phase, tone, density })`: soft churning vapor, smoke, or steam.
- `state.gfx.molecule({ x, y, kind, t, phase, scale, outlineHex })`: `h2s`, `h2o`, `co2`, `o2`, `n2`, `ch4`.
- `state.gfx.droplet({ x, y, size, t, phase, stretch, tone, outlineHex })`
- `state.gfx.cell({ x, y, radius, tone, nucleus, mood, t, phase, outlineHex, rim })`: moods `calm`, `happy`, `angry`, `scared`.
- `state.gfx.showerhead({ x, y, wallX, tone, outlineHex })`
- `state.gfx.groundShadow(cx, cy, rx, ry)`: contact shadow under standing objects.
- `state.gfx.solid(polygons, tone, { outlineHex, roundness, rim, ambient })`: turns any silhouette into a lit, outlined volume. `smoothClosedPath`, `ellipsePoints`, and `limbPolygons` from `engine/gfx/shading.mjs` build smooth silhouettes.

### Xianxia Kit (tu tiên episodes)

Every asset can be seen in motion in `engine/xianxia-gallery.html`.

```js
import { createXianxiaKit, realmMeter } from '../../engine/gfx/xianxia/index.mjs';

draw(buf, state) {
  const kit = createXianxiaKit(state);
  kit.backdrop('dong_phu');
  kit.effect('linh_khi', { x: 48, y: 180 });            // behind the person
  kit.person('han_lap', { x: 48, y: 213, pose: 'meditate', talking: state.isSpeaking });
  kit.prop('binh_nho', { x: 118, y: 150, scale: 1.4 });
  kit.vignette();
}
// or a narrator close-up: kit.portrait('tan_tu', { expression: 'think', talking: state.isSpeaking });
// in a beat: meters: [realmMeter('luyen_khi', 'truc_co')]
```

- **People** (`person`, or `flying` on a sword): `han_lap`, `nam_cung_uyen`, `mac_dai_phu`, `truong_lao`, `de_tu`, `ma_tu`. Any `character` option overrides the look. Extra poses: `seal`, `cast`, `meditate`.
- **Portraits** (`kit.portrait(id, options)`): a finer talking bust, between the pixel art and the UI: `tan_tu` (narrator), `han_lap`, `mac_dai_phu`. Do not mix them with `person` figures in one episode: the two styles clash.
- **Small sprites** (`kit.sprite(id, { pose, x, y, ground, progress, outfit, flip, glow, flash })`): the approved full-body look for action and story scenes, about 48 px tall, on the pixel-art grid like the backdrop. `x`, `y` are the feet (default ground `211`). Poses: `stand`, `talk`, `walk` (all loop with `t`), `charge`, `strike`, `recoil` (played by `progress` 0..1, for example `clamp(beatTime / 1.8, 0, 1)`; without it the pose is held). Ids: every key of `SPRITES`; only `han_lap` has several outfits. **Reuse people from earlier episodes by id. Anyone new is drawn from a description, with no source art and no review:** add them to `engine/gfx/xianxia/sprites/cast.mjs`, following `pham-nhan-tu-tien/references/new-portrait.md`, and never change a look already there. Props are drawn for close-ups, so give them `scale: 0.4` to `0.6` beside a sprite. Do not mix sprites and figures in one episode.
- **Full figures** (`kit.figure(id, { pose, x, y, ground, ...portrait options })`): the same people as simple game sprites, head to toe, with a plain head that only resembles the portrait, for action scenes; keep portraits for dialogue. `han_lap` and `mac_dai_phu` each have `stand`, `strike` and `recoil`, on one shared canvas size and ground line.
- **Outfits:** `outfit` on portraits, figures and sprites picks clothes for the period of the story: `han_lap` has `tu_si` (default), `mon_do` (poor apprentice), `hoang_phong` (sect disciple). Lower `y` and keep `ground: 213` to lift someone off the floor.
  - Two people: `x: 34` for the one facing right, `x: 126, flip: true` for the one facing left. `glow: { color, strength }` lights a bust from the side it faces.
  - `kit.soulStream({ x, y, x2, y2, reach, shatter })` draws a soul-snatching stream over the busts.
  - `expression`: `neutral`, `smile`, `shock`, `angry`, `think`, `closed`, `talk`, `open`. `eyes` and `mouth` override one half, e.g. `{ eyes: 'angry', mouth: 'smile' }`.
  - Pass `talking: state.isSpeaking`. Blinking, breathing and the startled hop are automatic.
  - `x`, `y` are the bottom center in `180×320` units and default to a spot inside the Safe Zone, just above the dialogue box. The bust is about `125×135` px, so use it over a backdrop, not next to a `person`. Its flat bottom edge rests on the dialogue box: use it on beats with dialogue, and do not open an episode on it if the last scene is a `glitch_rewind`.
  - It always covers everything in `buf` and ignores `applyCamera`; `zoom_dive` and `glitch_rewind` move it too.
- **Backdrops**: `son_mon`, `dong_phu`, `truc_lam`, `phuong_thi`, `bien_may`, `bi_canh`, `san_tong_mon` (bright sect terrace by day).
- **Props** (`x`, `y` is the center; all take `scale`): `binh_nho` (`angle`, `fill`), `lo_dan` (`lit`), `dan_duoc` (`count`, `grade`: `luc|kim|tu|huyet`), `phi_kiem` (`angle`), `tui_tru_vat` (`open`), `phu_luc` (`burn`), `linh_thach` (`kind`: `kim|moc|thuy|hoa|tho`), `ngoc_gian` (`active`), `nguyen_than` (a bodiless soul, used for Dư Tử Đồng; `look` -1 or 1, `shatter` 0..1), `bat_thuoc`, `la_thu`. `opacity` fades any of them.
- **Effects**: `linh_khi` (center), `dot_pha` (`y` is the ground, `progress`), `loi_kiep` (strikes `x`, `y`), `kiem_quang` (`progress`, `dir`), `ho_thuan` (`radius`, `hit`).
- **Realms**: `luyen_khi`, `truc_co`, `ket_dan`, `nguyen_anh`, `hoa_than`.
- Use `"palette": "xianxia_jade"` and `"channel": "donghua"` in `meta.json`.

### Hard-Alpha Organic Vector Paths (`rasterizePath`)

Use `state.gfx.rasterizePath(options)` for complex silhouettes (hands, needles, organs, tools, flames) without anti-aliased fringes. Alpha is hard-thresholded (`>= 128`), optionally shaded with 3-tone top-left lighting, outlined by 1px, and composited cleanly onto `buf`:

```js
state.gfx.rasterizePath({
  drawPathFn(ctx) {
    ctx.beginPath();
    ctx.moveTo(82, 55);
    ctx.bezierCurveTo(108, 60, 118, 92, 96, 118);
    ctx.bezierCurveTo(74, 116, 62, 84, 82, 55);
    ctx.closePath();
    ctx.fill();
  },
  tone: state.palette.tones.primary,
  outlineHex: state.palette.outline,
  dx: 0,
  dy: Math.round(Math.sin(state.t * 3) * 2),
});
```

### Multi-Frame ASCII Sprites (`sprite` & `selectSpriteFrame`)

Characters `.` and space are transparent. Map every non-empty character to palette ramp tones and pass `outlineHex: state.palette.outline` for automatic 1px pixel outlines:

```js
const MACROPHAGE_FRAMES = [
  [
    '....HHHH....',
    '..HHMMMMHH..',
    '.HMMSSSSMMH.',
    '.HMSAAAASMH.',
    '..MMSSSSMM..',
    '....SSSS....',
  ],
  [
    '...HHHHHH...',
    '.HHMMMMMMHH.',
    '.HMSSSSSSMH.',
    '.HMSAAAASMH.',
    '..MMSSSSMM..',
    '...SSSSSS...',
  ],
];

const frame = state.gfx.selectSpriteFrame(MACROPHAGE_FRAMES, state.t, 6);
state.gfx.sprite(
  frame,
  {
    H: state.palette.tones.highlight.highlight,
    M: state.palette.tones.highlight.mid,
    S: state.palette.tones.highlight.shadow,
    A: state.palette.accent,
  },
  84,
  132,
  { scale: 2, flipX: false, outlineHex: state.palette.outline },
);
```

### Procedural Organic Surfaces (`drawOrganicSurface` / `state.gfx.surface`)

Call `state.gfx.surface(kind, { x, y, w, h }, state.palette, state.t, state.seed)` (wraps `drawOrganicSurface(buf, kind, rect, palette, t, seed)` from `engine/gfx/surfaces.mjs`). All 6 kinds clip strictly to `rect` and animate purely from `(t, seed)`:

| Surface Kind | Visual Pattern |
| --- | --- |
| `epidermis_bricks` | Stratified rounded skin cells with nuclei & wavy basal membrane |
| `collagen_waves` | Bayer-dithered dermis gradient, elastin filaments & 3-tone wavy collagen bundles |
| `blood_vessel` | Pulsing cylindrical lumen with flowing biconcave red blood cells |
| `skin_pores` | Cross-hatched dermal micro-grooves, recessed pores & swaying hairs |
| `circuit_grid` | Dark PCB substrate, 45° copper/teal traces, vias & animated signal pulses |
| `starfield_dither` | Curved Bayer-dithered nebula clouds & 3 depth tiers of twinkling stars |

```js
state.gfx.surface('epidermis_bricks', { x: 0, y: 40, w: 180, h: 48 }, state.palette, state.t, state.seed);
state.gfx.surface('collagen_waves', { x: 0, y: 88, w: 180, h: 140 }, state.palette, state.t, state.seed);
state.gfx.surface('blood_vessel', { x: 0, y: 196, w: 180, h: 26 }, state.palette, state.t, state.seed);
```

### Deterministic Particles, Camera, Transitions & Callouts

- **Particles (`engine/gfx/particles.mjs`):**
  - `state.gfx.particleBurst({ seed, t, originX, originY, count, speed, gravity, life, spread, baseAngle })` → `[{ x, y, alpha, size, progress }]`
  - `state.gfx.flow({ seed, t, points: [[x0, y0], [x1, y1]], count, speed, jitter })` → `[{ x, y, progress, size }]`
  - `state.gfx.flakes({ seed, t, bounds: { x, y, w, h }, count, vy, driftAmp })` → `[{ x, y, size, alpha }]`
  - `state.gfx.radarPulse(cx, cy, maxR, progress, color)` → draws concentric expanding pixel rings directly onto `buf`.
- **Camera (`engine/gfx/camera.mjs`):**
  - `const cam = state.gfx.cameraTransform({ zoom: 1.08, panX: 0, panY: -4, shakeAmp: 1.5, t: state.t, seed: state.seed });`
  - `state.gfx.applyCamera(cam, state.palette.bgDark);`
- **Scene `transitionIn` (`engine/player.mjs`):**
  - `"none"` | `"hard_cut"` | `"zoom_dive"` (radial speed-line dive over the first `0.45s`) | `"glitch_rewind"` (VHS tracking tear converging byte-identically to frame 0 at scene end).
- **Diagram Callouts (`engine/ui/callouts.mjs`):**
  - Queue inside `draw(buf, state)` using `180×320` pixel coordinates (auto-scaled `×2` to `360×640` and clamped inside `SAFE_ZONE_TEXT`):
    ```js
    state.ui.callout({
      label: 'TRUNG BÌ',
      targetX: 96,
      targetY: 138,
      align: 'left', // 'left' | 'right' | 'top' | 'bottom' (or explicit labelX/labelY or dx/dy)
      color: state.palette.accent,
    });
    ```

---

## 4. Audio: `MUSIC_MOODS` & `SFX_NAMES` (`audio/synth16bit.mjs`)

All audio is synthesized deterministically at `48 kHz` mono PCM (3-channel SNES Lo-Fi: triangle bass LPF `600 Hz`, soft 25% pulse pad/arpeggio LPF `2600 Hz`, gentle Lo-Fi percussion) and mixed via FFmpeg to **`-14 LUFS`** (`-1.0 dBTP`). When `tts.enabled === true`, the music drops **`-18 dB`** during `[speechStart, speechEnd]` windows and **`-12 dB`** between lines, so it always stays well under the voice (`DEFAULT_DUCK_DB`, `DEFAULT_GAP_DB`), and typewriter blips mute automatically.

### The 4 `MUSIC_MOODS` (`meta.json -> musicMood`)

| Mood | Tempo & Character | Best Fit |
| --- | --- | --- |
| `curious_science` | `104 BPM`, warm Cmaj7/Am7 curiosity arpeggio | Everyday science, anatomy, how-things-work |
| `tense_medical` | `96 BPM`, Dm/BbMaj7 with lub-dub heartbeat kick | Immune fights, pathology, urgent mechanisms |
| `cosmic_wonder` | `84 BPM`, airy F#m9/Dmaj7 suspended shimmer | Space, astronomy, deep time, quantum scales |
| `retro_action` | `128 BPM`, driving Em/C/D octave bass + soft snare | Fast reactions, computing, physics impact |

### The 9 `SFX_NAMES` (`beat.sfxCues: [{ at: 0..1, name }]`)

| SFX Name | Sonic Profile | Recommended Visual Sync |
| --- | --- | --- |
| `jab` | Crisp pitch-drop impact + tight noise snap | Needle puncture, strike, injection, beam hit |
| `spark` | High 25% pulse glitter arp + crackle shimmer | Electric arc, photon burst, chemical ignition |
| `pulse` | Warm double sonar/radar ping | `radarPulse`, immune detection, signal wave |
| `zoom_whoosh` | Filter-swept wind whoosh | Pair with `transitionIn: "zoom_dive"` (`at: 0.05`) |
| `pop` | Snappy upward retro bubble pop | Callout appear, cell engulfing target, spawn |
| `crack` | 3-impulse woody fracture snap | Shell breaking, cell lysis, thermal fracture |
| `glitch_rewind` | Stepped granular VHS rewind zip | Pair with `transitionIn: "glitch_rewind"` (`at: 0.1`) |
| `alert` | Filtered RPG double-beep warning chime | Danger meter surge, threat detected |
| `ding` | Warm C6/G6/C7 discovery bell | Key takeaway, resolution, "aha" reveal |
