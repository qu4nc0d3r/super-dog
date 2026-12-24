/**
 * Episode (Vietnamese): "Vì sao ngủ đè lên tay lại bị tê?"
 * Night bedroom hook, sleeping close-up, dive into the squashed nerve, the brain calling a silent
 * hand, the chaotic wake-up signals, advice, and a glitch_rewind loop.
 * Pure stateless seek(t) PixelBuffer(180x320) art: no Math.random(), no cross-frame state.
 */

import { clamp, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { seededValue } from '../../engine/core/random.mjs';
import { drawCharacter } from '../../engine/gfx/characters.mjs';
import { ellipsePoints, limbPolygons, smoothClosedPath } from '../../engine/gfx/shading.mjs';

const tone = (shadow, mid, highlight) => Object.freeze({ shadow, mid, highlight });

const NUMB = tone('#4d4a94', '#8583cf', '#c3c6f7');
const SKIN = tone('#d98a78', '#f5bd9c', '#ffe0c2');
const SLEEVE = tone('#a8342f', '#e4603b', '#ffa55c');
const NERVE = tone('#a8641c', '#f0b93a', '#fff0a0');
const NERVE_OFF = tone('#4a4560', '#7d7896', '#b3b0c8');
const BONE = tone('#a08c86', '#ddd0bf', '#fffaf0');
const WOOD = tone('#4a2a34', '#83503f', '#bd8058');
const LINEN = tone('#7f8dbb', '#cbd6ee', '#ffffff');
const BLANKET = tone('#235a72', '#37929f', '#7fd8cf');
const BRAIN = tone('#a8446c', '#ec86a0', '#ffc6cc');
const MOON = tone('#c9a04e', '#ffe39a', '#fffbe0');
const PLASTIC = tone('#232845', '#454d7a', '#8791c4');

const ANT = [
  ['.........K.K', '..KK......K.', '.KMMK.KKKKK.', 'KMMMKKMKMMKK', '.KKK.KKKKKK.', '..K..K..K...', '.K...K...K..'],
  ['........K.K.', '..KK......K.', '.KMMK.KKKKK.', 'KMMMKKMKMMKK', '.KKK.KKKKKK.', '...K..K.K...', '...K.K...K..'],
];
const DIGITS = {
  3: ['###', '..#', '###', '..#', '###'],
  7: ['###', '..#', '..#', '..#', '..#'],
  0: ['###', '#.#', '#.#', '#.#', '###'],
  ':': ['.', '#', '.', '#', '.'],
};
const LETTER_Z = ['ZZZZZ', '...Z.', '..Z..', '.Z...', 'ZZZZZ'];
const CROSS = ['RR.....RR', 'RRR...RRR', '.RRR.RRR.', '..RRRRR..', '...RRR...', '..RRRRR..', '.RRR.RRR.', 'RRR...RRR', 'RR.....RR'];
const QUESTION = ['.QQQ.', 'QQ.QQ', '...QQ', '..QQ.', '..QQ.', '.....', '..QQ.'];

// ---------------------------------------------------------------------------
// Bedroom
// ---------------------------------------------------------------------------

function vignette(gfx) {
  gfx.ditherFill(0, 0, 180, 24, null, '#0d0818e0', 0.85);
  gfx.ditherFill(0, 24, 180, 18, null, '#120b1fcc', 0.5);
  gfx.ditherFill(0, 262, 180, 58, null, '#0d0818e0', 0.8);
}

function drawBedroom(buf, gfx, p, t, seed) {
  for (let y = 0; y < 194; y += 8) gfx.ditherFill(0, y, 180, 8, '#1b1a3d', '#363674', y / 194);
  // Striped wallpaper with small stars
  for (let x = 4; x < 180; x += 16) {
    gfx.ditherFill(x, 0, 6, 192, null, '#4a4a9055', 0.45);
    for (let y = 12 + (x % 32); y < 186; y += 30) {
      buf.blendPixel(x + 10, y, '#9a9ae0', 0.55);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) buf.blendPixel(x + 10 + dx, y + dy, '#7a7ac4', 0.35);
    }
  }
  // Skirting board and plank floor
  gfx.ditherFill(0, 190, 180, 6, '#5a3a4c', '#7d5560', 0.4);
  buf.drawLine(0, 189, 179, 189, p.outline);
  gfx.ditherFill(0, 196, 180, 124, '#3c2438', '#54324a', 0.45);
  for (let y = 204; y < 320; y += 14) {
    buf.drawLine(0, y, 179, y, '#26152a', 1, 0.9);
    buf.drawLine(0, y + 1, 179, y + 1, '#7a4c60', 1, 0.4);
    for (let x = ((y * 7) % 50); x < 180; x += 50) buf.drawLine(x, y - 13, x, y, '#26152a', 1, 0.7);
  }
  // Moonlit window, kept right of the HUD meters
  const wx = 100;
  const wy = 52;
  gfx.solid([[[wx - 4, wy - 4], [wx + 50, wy - 4], [wx + 50, wy + 52], [wx - 4, wy + 52]]], WOOD, { outlineHex: p.outline, roundness: 3 });
  gfx.ditherFill(wx, wy, 46, 48, '#11153c', '#28408a', 0.45);
  for (let i = 0; i < 16; i += 1) {
    const sx = wx + 1 + Math.floor(seededValue(`${seed}:star`, i * 2) * 44);
    const sy = wy + 1 + Math.floor(seededValue(`${seed}:star`, i * 2 + 1) * 45);
    buf.blendPixel(sx, sy, '#ffffff', 0.5 + 0.4 * Math.sin(t * 3 + i * 1.7));
  }
  gfx.solid([ellipsePoints(wx + 31, wy + 14, 8.5, 8.5)], MOON, {});
  buf.fillCircle(wx + 34, wy + 12, 1, '#d9b465');
  buf.fillCircle(wx + 29, wy + 17, 1, '#d9b465');
  buf.fillRect(wx + 22, wy, 3, 48, WOOD.mid);
  buf.fillRect(wx + 24, wy, 1, 48, WOOD.shadow);
  buf.fillRect(wx, wy + 23, 46, 3, WOOD.mid);
  buf.fillRect(wx, wy + 25, 46, 1, WOOD.shadow);
  // Slanted moonbeam and drifting dust
  for (let i = 0; i < 80; i += 1) gfx.ditherFill(wx - 6 - Math.round(i * 0.5), wy + 54 + i, 48, 1, null, '#a9b8ff44', 0.3);
  for (const f of gfx.flakes({ seed: `${seed}:dust`, t, bounds: { x: 58, y: 100, w: 92, h: 90 }, count: 16, vy: -4, driftAmp: 4 })) {
    buf.blendPixel(Math.round(f.x), Math.round(f.y), '#e6eaff', 0.55);
  }
}

function drawClock(buf, gfx, p, x, y, t, time) {
  gfx.solid([[[x, y], [x + 30, y], [x + 32, y + 17], [x - 2, y + 17]]], PLASTIC, { outlineHex: p.outline, roundness: 4 });
  buf.fillRect(x + 3, y + 3, 24, 10, '#160a16');
  let cx = x + 6;
  for (const ch of time) {
    if (ch !== ':' || Math.floor(t * 2) % 2 === 0) {
      DIGITS[ch].forEach((row, dy) => [...row].forEach((v, dx) => v === '#' && buf.setPixel(cx + dx, y + 6 + dy, '#ff6a5e')));
    }
    cx += DIGITS[ch][0].length + 2;
  }
}

function drawNightstand(buf, gfx, p, t, time = '3:00') {
  gfx.groundShadow(30, 214, 22, 4);
  gfx.solid([[[14, 178], [46, 178], [46, 213], [14, 213]]], WOOD, { outlineHex: p.outline, roundness: 4 });
  gfx.solid([[[10, 173], [50, 173], [50, 179], [10, 179]]], WOOD, { outlineHex: p.outline, roundness: 3 });
  buf.drawLine(17, 195, 43, 195, p.outline);
  for (const y of [187, 204]) buf.fillRect(28, y, 4, 2, '#ffd98a');
  drawClock(buf, gfx, p, 15, 155, t, time);
}

/**
 * The numb arm: a swollen, floppy limb laid over the character's own resting arm (viewer's right).
 * `feeling` 0 is fully numb (violet), 1 is back to normal skin.
 */
function drawNumbArm(gfx, p, x, y, t, { numb = true, swing = 0.3 } = {}) {
  const a = Math.sin(t * 4.2) * swing + 0.08;
  const shoulder = [x + 11, y - 33];
  const elbow = [x + 17, y - 25];
  const wrist = [elbow[0] + Math.sin(a) * 15, elbow[1] + Math.cos(a) * 15];
  const b = a + Math.sin(t * 4.2 - 0.9) * swing;
  const fist = [wrist[0] + Math.sin(b) * 4, wrist[1] + Math.cos(b) * 4];
  const skin = numb ? NUMB : SKIN;
  const fingers = [-0.65, 0, 0.65].map((d) => ellipsePoints(fist[0] + Math.sin(b + d) * 5, fist[1] + Math.cos(b + d) * 5, 2.2, 2.6, 2, 14));
  gfx.solid([...limbPolygons([shoulder, elbow, wrist], 9, 8.4), ellipsePoints(...fist, 5.2, 5), ...fingers], skin, { outlineHex: p.outline, ambient: 0.25 });
  gfx.solid(limbPolygons([shoulder, elbow], 9.6, 10.6), SLEEVE, { outlineHex: p.outline });
  return { elbow, wrist, fist };
}

/** Dizzy static flecks around a numb limb. */
function drawStatic(buf, cx, cy, r, t, seed, color = '#c3c6f7') {
  const step = Math.floor(t * 9);
  for (let i = 0; i < 14; i += 1) {
    const a = seededValue(`${seed}:${step}`, i * 2) * Math.PI * 2;
    const d = r * (0.8 + 0.5 * seededValue(`${seed}:${step}`, i * 2 + 1));
    const x = Math.round(cx + Math.cos(a) * d);
    const y = Math.round(cy + Math.sin(a) * d);
    buf.fillRect(x, y, i % 3 === 0 ? 3 : 1, 1, color);
    if (i % 3 === 0) buf.fillRect(x + 1, y - 1, 1, 3, color);
  }
}

// ---------------------------------------------------------------------------
// Sleeping scene
// ---------------------------------------------------------------------------

/** The shared character lying down: head to the left, face to the viewer, light kept top-left. */
function drawSleeper(gfx, p, dx, dy, t) {
  const upright = gfx.createLayer(104, 104);
  // t = 2.95 sits inside the rig's blink window, which holds the eyes shut.
  drawCharacter(upright, { x: 52, y: 98, t: 2.95, expression: 'neutral', outlineHex: p.outline, shadow: false });
  const lying = gfx.createLayer(104, 104);
  for (let y = 0; y < 57; y += 1) {
    for (let x = 0; x < 104; x += 1) {
      const from = (y * 104 + x) * 4;
      const to = (x * 104 + y) * 4;
      for (let k = 0; k < 4; k += 1) lying.data[to + k] = upright.data[from + k];
    }
  }
  gfx.composite(lying, dx, Math.round(dy + Math.sin(t * 1.8) * 0.8));
}

function drawBedScene(buf, state, myth) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawBedroom(buf, gfx, p, t, seed);

  // Headboard, mattress, pillow
  gfx.groundShadow(82, 216, 74, 4);
  gfx.solid([smoothClosedPath([[8, 142], [15, 132], [22, 142], [22, 214], [8, 214]], 4)], WOOD, { outlineHex: p.outline, roundness: 5 });
  gfx.solid([[[14, 203], [152, 203], [152, 214], [14, 214]]], WOOD, { outlineHex: p.outline, roundness: 5 });
  gfx.solid([[[18, 184], [152, 184], [152, 204], [18, 204]]], LINEN, { outlineHex: p.outline, roundness: 7 });
  gfx.solid([smoothClosedPath([[19, 170], [32, 162], [60, 164], [77, 172], [79, 185], [46, 189], [18, 187]])], LINEN, { outlineHex: p.outline });

  // Trapped arm: runs under the head and dangles over the edge
  const dangle = Math.sin(t * 2) * 1.5;
  gfx.solid(
    [...limbPolygons([[80, 183], [48, 184], [31, 190], [29 + dangle, 203]], 10, 8), ellipsePoints(29 + dangle, 207, 5, 5)],
    myth || beatProgress > 0.45 ? NUMB : SKIN,
    { outlineHex: p.outline, ambient: 0.2 },
  );
  drawSleeper(gfx, p, 10, 108, t);

  // Blanket breathing over the body
  const b = Math.sin(t * 1.8) * 1.4;
  gfx.solid(
    [smoothClosedPath([[73, 164 - b], [84, 154 - b], [112, 153 - b], [140, 161], [152, 176], [153, 198], [110, 201], [76, 197], [70, 182]])],
    BLANKET,
    { outlineHex: p.outline, roundness: 16 },
  );
  for (const [x, y] of [[92, 166], [108, 178], [126, 168], [92, 188], [126, 189], [142, 179]]) {
    buf.fillRect(x - 1, y, 3, 1, '#c8fff0');
    buf.fillRect(x, y - 1, 1, 3, '#c8fff0');
  }

  if (!myth) {
    for (let i = 0; i < 3; i += 1) {
      const k = (t * 0.45 + i / 3) % 1;
      gfx.sprite(LETTER_Z, { Z: '#dfe4ff' }, Math.round(80 + k * 26 + Math.sin(k * 9) * 3), Math.round(142 - k * 40), { scale: k > 0.5 ? 2 : 1, outlineHex: p.outline });
    }
    // Weight arrows pushing on the arm
    const push = Math.round((t * 10) % 5);
    for (const x of [30, 72]) {
      buf.fillRect(x - 1, 119 + push, 3, 7, '#ff7a70');
      for (let r = 0; r < 4; r += 1) buf.fillRect(x - 3 + r, 126 + push + r, 7 - r * 2, 1, '#ff7a70');
    }
    state.ui.callout({ label: 'GẦN 5 KG', targetX: 48, targetY: 137, labelX: 12, labelY: 94, color: '#ff7a70' });
    state.ui.callout({ label: 'TAY BỊ ĐÈ', targetX: 32, targetY: 194, labelX: 88, labelY: 206, color: '#c3c6f7' });
    return;
  }

  // Thought bubble with the usual suspect, struck out
  const pop = easeOutCubic(clamp(beatProgress * 5, 0, 1));
  const cx = 92;
  const cy = 106;
  for (const [x, y, r] of [[62, 142, 2.5], [68, 135, 4]]) gfx.solid([ellipsePoints(x, y, r, r)], LINEN, { outlineHex: p.outline });
  const rx = 46 * pop;
  const ry = 24 * pop;
  if (rx < 6) return;
  gfx.solid([ellipsePoints(cx, cy, rx, ry, 2.6)], LINEN, { outlineHex: p.outline, roundness: 5 });
  if (pop > 0.9) {
    gfx.surface('blood_vessel', { x: cx - 32, y: cy - 12, w: 64, h: 24 }, p, t, seed);
    if (beatProgress > 0.38) gfx.sprite(CROSS, { R: '#ff4a55' }, cx - 13, cy - 13, { scale: 3, outlineHex: '#ffffff' });
    state.ui.callout({ label: 'NGHẼN MÁU?', targetX: cx - 20, targetY: cy - 8, labelX: 12, labelY: 66, color: '#ff7a70' });
  }
}

// ---------------------------------------------------------------------------
// Inside the arm: the squashed nerve
// ---------------------------------------------------------------------------

const NERVE_Y = 150;
const PINCH_X = 76;
const pinchAt = (x, squeeze) => squeeze * Math.exp(-(((x - PINCH_X) / 21) ** 2));
const nerveY = (x, squeeze, t) => NERVE_Y + pinchAt(x, squeeze) * 10 + Math.sin(x * 0.05 + t * 1.3) * 1.5;
const nerveHalf = (x, squeeze) => 16 - pinchAt(x, squeeze) * 11.5;

function drawFleshBackdrop(buf, gfx, p, t, seed) {
  const flesh = {
    ...p,
    bg: '#5a1f3b',
    bgDark: '#34122a',
    tones: { ...p.tones, primary: tone('#6b2346', '#a33a58', '#d9607a'), skin: tone('#7d2f4c', '#b04c62', '#d9788a') },
  };
  gfx.surface('collagen_waves', { x: 0, y: 0, w: 180, h: 320 }, flesh, t * 0.4, seed);
  gfx.ditherFill(0, 0, 180, 320, null, '#2a0e2299', 0.5);
  // Long muscle bands above the bone
  for (let i = 0; i < 3; i += 1) {
    const y = 104 + i * 13;
    gfx.solid([[[-4, y], [184, y + 3], [184, y + 14], [-4, y + 11]]], tone('#64203f', '#8f3050', '#bd5068'), { outlineHex: '#34122a', roundness: 6 });
  }
  // Bone shaft under the nerve
  gfx.solid([smoothClosedPath([[-12, 164], [40, 168], [90, 169], [140, 168], [192, 164], [192, 204], [140, 198], [90, 197], [40, 198], [-12, 204]], 4)], BONE, { outlineHex: p.outline });
  for (let i = 0; i < 26; i += 1) {
    const x = Math.floor(seededValue(`${seed}:bone`, i * 2) * 178);
    const y = 177 + Math.floor(seededValue(`${seed}:bone`, i * 2 + 1) * 13);
    buf.drawLine(x, y, x + 3, y, BONE.shadow, 1, 0.6);
  }
  for (const f of gfx.flakes({ seed: `${seed}:plasma`, t, bounds: { x: 0, y: 60, w: 180, h: 130 }, count: 24, vy: -6, driftAmp: 5 })) {
    buf.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size, '#ffb3bd', f.alpha * 0.4);
  }
}

function drawNerve(buf, gfx, p, squeeze, t, blocked) {
  const strip = (x0, x1) => {
    const up = [];
    const down = [];
    for (let x = x0; x <= x1; x += 4) {
      up.push([x, nerveY(x, squeeze, t) - nerveHalf(x, squeeze)]);
      down.unshift([x, nerveY(x, squeeze, t) + nerveHalf(x, squeeze)]);
    }
    return [...up, ...down];
  };
  gfx.solid([strip(-6, 186)], NERVE, { outlineHex: p.outline });
  // The brain side goes dark once nothing gets through
  if (blocked) gfx.solid([strip(-6, PINCH_X)], NERVE_OFF, { outlineHex: p.outline });
  for (const k of [-0.5, 0, 0.5]) {
    for (let x = 0; x < 180; x += 1) {
      const y = Math.round(nerveY(x, squeeze, t) + k * nerveHalf(x, squeeze));
      buf.blendPixel(x, y, blocked && x < PINCH_X ? NERVE_OFF.shadow : NERVE.shadow, 0.75);
    }
  }
}

/** The sleeper's own head, seen huge from inside the arm; `bottom` is the chin's y. */
function drawPress(gfx, p, bottom) {
  const small = gfx.createLayer(104, 104);
  drawCharacter(small, { x: 52, y: 98, t: 2.95, expression: 'neutral', outlineHex: p.outline, shadow: false });
  const big = gfx.createLayer(120, 100);
  for (let y = 0; y < 100; y += 1) {
    for (let x = 0; x < 120; x += 1) {
      const sx = 22 + (x >> 1);
      const sy = 11 + (y >> 1);
      // Head only: trim the shoulders along the jaw line
      if (sy > 41 && ((sx - 52) / 23.5) ** 2 + ((sy - 41) / 19.6) ** 2 > 1) continue;
      const from = (sy * 104 + sx) * 4;
      const to = (y * 120 + x) * 4;
      for (let k = 0; k < 4; k += 1) big.data[to + k] = small.data[from + k];
    }
  }
  gfx.composite(big, PINCH_X - 60, Math.round(bottom) - 99);
}

function drawSignal(gfx, p, x, y, t, phase, mood) {
  gfx.cell({ x, y, radius: 8, tone: tone('#3d8f87', '#6fe0d0', '#e4fff6'), mood, t, phase, outlineHex: p.outline });
}

function drawSqueezeScene(buf, state, blocked) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  const squeeze = blocked ? 1 : easeOutCubic(clamp((beatProgress - 0.12) * 2.4, 0, 1));
  const thump = Math.sin(t * 5) * 0.8;
  drawFleshBackdrop(buf, gfx, p, t, seed);
  drawNerve(buf, gfx, p, squeeze, t, blocked);
  drawPress(gfx, p, lerp(122, NERVE_Y + 6, squeeze) + thump);

  if (!blocked) {
    for (let i = 0; i < 4; i += 1) {
      const k = (t * 0.32 + i / 4) % 1;
      const x = lerp(172, squeeze > 0.6 ? 108 : -8, k);
      drawSignal(gfx, p, x, nerveY(x, squeeze, t), t, i, squeeze > 0.6 ? 'scared' : 'happy');
    }
    if (squeeze > 0.7) gfx.radarPulse(PINCH_X, NERVE_Y + 10, 34, (t * 0.9) % 1, '#ff7a70');
    state.ui.callout({ label: 'DÂY THẦN KINH', targetX: 126, targetY: 146, labelX: 86, labelY: 172, color: NERVE.mid });
    return;
  }

  // Signals jam up on the hand side, each jostling the one ahead
  for (let i = 3; i >= 0; i -= 1) {
    const arrive = clamp(beatProgress * 4 - i * 0.45, 0, 1);
    const x = lerp(182, 109 + i * 15, easeOutCubic(arrive)) - Math.max(0, Math.sin(t * 7 - i)) * 2;
    drawSignal(gfx, p, x, nerveY(x, 1, t) + Math.sin(t * 9 + i * 2) * 1.5, t, i, i % 2 ? 'scared' : 'angry');
  }
  gfx.sprite(CROSS, { R: '#ff4a55' }, PINCH_X - 9, NERVE_Y + 16 + Math.round(Math.sin(t * 6)), { scale: 2, outlineHex: '#ffffff' });
  state.ui.callout({ label: '← NÃO', targetX: 20, targetY: 150, labelX: 10, labelY: 172, color: NERVE_OFF.highlight });
  state.ui.callout({ label: 'BÀN TAY →', targetX: 140, targetY: 152, labelX: 104, labelY: 122, color: '#6fe0d0' });
}

// ---------------------------------------------------------------------------
// The brain calls, the hand does not answer
// ---------------------------------------------------------------------------

function drawBrain(buf, gfx, p, x, y, t, talking) {
  const r = (a) => 0.96 + 0.09 * Math.abs(Math.sin(a * 5)) + 0.015 * Math.sin(t * 3);
  const lobe = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2;
    return [x + Math.cos(a) * 41 * r(a), y + Math.sin(a) * 30 * r(a)];
  });
  gfx.solid([limbPolygons([[x + 6, y + 22], [x + 9, y + 40]], 13, 9)].flat(), BRAIN, { outlineHex: p.outline });
  gfx.solid([smoothClosedPath(lobe, 3)], BRAIN, { outlineHex: p.outline, ambient: 0.25 });
  // Folds: short wavy grooves with a lit lower lip
  for (const [fx, fy, len, ph] of [[-26, -13, 17, 0], [-6, -21, 16, 1], [13, -15, 17, 2], [-33, 1, 9, 3], [27, 0, 9, 4], [-9, -9, 15, 5], [-25, 17, 11, 6], [15, 18, 11, 7]]) {
    for (let i = 0; i < len; i += 1) {
      const gy = Math.round(y + fy + Math.sin(i * 0.6 + ph) * 2.4);
      buf.fillRect(x + fx + i, gy, 1, 2, BRAIN.shadow);
      buf.setPixel(x + fx + i, gy + 2, BRAIN.highlight);
    }
  }
  buf.drawLine(x, y - 30, x + 1, y - 12, BRAIN.shadow);
  // Worried face
  for (const s of [-1, 1]) {
    buf.fillCircle(x + s * 12, y + 4, 5, p.outline);
    buf.fillCircle(x + s * 12, y + 4, 4, '#ffffff');
    buf.fillRect(x + s * 12, y + 3, 3, 4, p.outline);
    buf.drawLine(x + s * 17, y - 3, x + s * 8, y - 6, p.outline, 2);
  }
  const open = talking ? 2 + Math.round(2 * Math.abs(Math.sin(t * 12))) : 2;
  buf.fillRect(x - 4, y + 13, 9, open + 1, p.outline);
  if (open > 2) buf.fillRect(x - 2, y + 12 + open, 5, 1, '#f0626e');
}

function drawCallScene(buf, state) {
  const { gfx, palette: p, t, seed } = state;
  gfx.ditherFill(0, 0, 180, 130, '#1a1436', '#2b1f52', 0.5);
  gfx.ditherFill(0, 130, 180, 190, '#2b1f52', '#4a2a5e', 0.45);
  // Neural web behind the brain
  const nodes = Array.from({ length: 17 }, (_, i) => [
    seededValue(`${seed}:web`, i * 2) * 180,
    44 + seededValue(`${seed}:web`, i * 2 + 1) * 180,
  ]);
  nodes.forEach(([x, y], i) => {
    const [nx, ny] = nodes[(i + 5) % nodes.length];
    buf.drawLine(x, y, nx, ny, '#6a4c9c', 1, 0.55);
    const k = (t * 0.5 + i * 0.13) % 1;
    buf.fillRect(Math.round(lerp(x, nx, k)), Math.round(lerp(y, ny, k)), 2, 2, '#c9a4ff');
    buf.fillCircle(x, y, 2, '#8a68c4');
  });

  for (const o of [0, 0.5]) gfx.radarPulse(62, 112, 60, (t * 0.55 + o) % 1, '#ffc6cc');
  drawBrain(buf, gfx, p, 60, 112, t, state.isSpeaking || Math.sin(t * 2) > 0);

  // Monitor showing the hand channel: static, faint hand, "?"
  const mx = 86;
  const my = 156;
  gfx.groundShadow(mx + 30, 215, 30, 3);
  gfx.solid([[[mx + 22, my + 44], [mx + 38, my + 44], [mx + 44, my + 58], [mx + 16, my + 58]]], PLASTIC, { outlineHex: p.outline, roundness: 4 });
  gfx.solid([[[mx, my], [mx + 60, my], [mx + 60, my + 46], [mx, my + 46]]], PLASTIC, { outlineHex: p.outline, roundness: 5 });
  gfx.ditherFill(mx + 5, my + 5, 50, 36, '#141a30', '#26365a', 0.5);
  const cx = mx + 21;
  const cy = my + 27;
  gfx.solid(
    [ellipsePoints(cx, cy, 7, 7), ...[[-8, -4], [-5, -14], [0, -16], [5, -14], [9, -9]].map(([dx, dy]) => limbPolygons([[cx + dx * 0.5, cy], [cx + dx, cy + dy]], 4.6, 4)).flat()],
    NUMB,
    { outlineHex: '#141a30' },
  );
  const frame = Math.floor(t * 12);
  for (let i = 0; i < 90; i += 1) {
    const sx = mx + 5 + Math.floor(seededValue(`${seed}:snow:${frame}`, i * 2) * 47);
    const sy = my + 5 + Math.floor(seededValue(`${seed}:snow:${frame}`, i * 2 + 1) * 36);
    buf.fillRect(sx, sy, 1 + (i % 3), 1, i % 2 ? '#e8edff' : '#5c6a9c', 0.75);
  }
  if (Math.floor(t * 2.5) % 3 !== 0) gfx.sprite(QUESTION, { Q: '#ff7a70' }, mx + 39, my + 13, { scale: 2, outlineHex: p.outline });
  vignette(gfx);
  state.ui.callout({ label: 'MẤT TÍN HIỆU', targetX: mx + 48, targetY: my + 2, labelX: 90, labelY: 134, color: '#ff7a70' });
}

// ---------------------------------------------------------------------------
// Recovery
// ---------------------------------------------------------------------------

function drawReleaseScene(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  const lift = easeOutCubic(clamp(beatProgress * 2.6, 0, 1));
  drawFleshBackdrop(buf, gfx, p, t, seed);
  drawNerve(buf, gfx, p, 1 - lift, t, false);
  if (lift < 0.98) drawPress(gfx, p, lerp(NERVE_Y + 6, 20, lift));

  // Fibers wake at different speeds, so signals arrive out of step
  const moods = ['happy', 'angry', 'scared', 'happy', 'angry'];
  for (let i = 0; i < 5; i += 1) {
    const speed = 0.35 + seededValue(`${seed}:wake`, i) * 0.6;
    const k = (t * speed + seededValue(`${seed}:wake`, i + 9)) % 1;
    const x = lerp(176, -8, k);
    drawSignal(gfx, p, x, nerveY(x, 1 - lift, t) + Math.sin(t * (6 + i) + i) * 7, t, i, moods[i]);
  }
  // Electric zigzags leaping off the nerve
  const frame = Math.floor(t * 10);
  for (let i = 0; i < 6; i += 1) {
    let x = 14 + seededValue(`${seed}:zap:${frame}`, i * 7) * 134;
    const dir = i % 2 ? 1 : -1;
    let y = NERVE_Y + dir * 15;
    for (let s = 1; s <= 4; s += 1) {
      const nx = x + (seededValue(`${seed}:zap:${frame}`, i * 7 + s) - 0.5) * 14;
      const ny = y + dir * 6;
      buf.drawLine(x, y, nx, ny, '#ffe45e', 2);
      buf.drawLine(x, y, nx, ny, '#ffffff');
      x = nx;
      y = ny;
    }
  }
  state.ui.callout({ label: 'HẾT BỊ ĐÈ', targetX: PINCH_X, targetY: 140, labelX: 14, labelY: 86, color: '#b8f2e6' });
  state.ui.callout({ label: 'TÍN HIỆU LOẠN', targetX: 128, targetY: 150, labelX: 88, labelY: 104, color: '#ffe45e' });
}

function drawTingleScene(buf, state) {
  const { gfx, palette: p, t, seed } = state;
  drawBedroom(buf, gfx, p, t, seed);
  const x = 48;
  gfx.character({ x, y: 213, t, talking: state.isSpeaking, expression: 'pain', pose: 'idle', rim: '#a9b8ff', outlineHex: p.outline });
  const arm = drawNumbArm(gfx, p, x, 213, t, { numb: false, swing: 0.12 });

  // Magnifier bubble: ants marching and needles jabbing on the skin
  const cx = 118;
  const cy = 132;
  buf.drawLine(arm.elbow[0] + 5, arm.elbow[1], cx - 23, cy + 16, '#ffffff', 1);
  buf.drawLine(arm.wrist[0] + 5, arm.wrist[1], cx + 2, cy + 29, '#ffffff', 1);
  gfx.solid([ellipsePoints(cx, cy, 30, 30)], PLASTIC, { outlineHex: p.outline, roundness: 4 });
  const lens = gfx.createLayer(54, 54);
  for (let y = 0; y < 54; y += 1) {
    for (let q = 0; q < 54; q += 1) {
      if (Math.hypot(q - 26.5, y - 26.5) > 26.5) continue;
      const edge = 25 + Math.sin(q * 0.16) * 2;
      const deep = (q + y * 3) % 7 === 0 && y > edge + 5;
      lens.setPixel(q, y, y < edge ? ((q + y) % 2 ? '#2b2b60' : '#343470') : y < edge + 2 ? SKIN.highlight : deep ? SKIN.shadow : SKIN.mid);
    }
  }
  gfx.composite(lens, cx - 27, cy - 27);
  for (let i = 0; i < 3; i += 1) {
    const k = (t * 0.28 + i / 3) % 1;
    gfx.sprite(gfx.selectSpriteFrame(ANT, t + i * 0.1, 8), { K: '#3a1626', M: '#c2453f' }, Math.round(lerp(cx - 25, cx + 14, k)), cy - 1 + (i % 2) * 11, { scale: 1, outlineHex: '#ffe0c2' });
  }
  for (let i = 0; i < 3; i += 1) {
    const jab = Math.max(0, Math.sin(t * 9 + i * 2.1));
    const nx = cx - 14 + i * 14;
    const tip = Math.round(cy - 7 + jab * 7);
    buf.drawLine(nx, tip - 13, nx, tip, p.outline, 3);
    buf.drawLine(nx, tip - 13, nx, tip, '#eef6ff');
    if (jab > 0.85) for (const d of [-4, 4]) buf.drawLine(nx + d, tip - 3, nx + d / 2, tip, '#ffe45e');
  }
  drawStatic(buf, arm.fist[0], arm.fist[1] - 4, 13, t, `${seed}:tingle`, '#ffe45e');
  vignette(gfx);
  state.ui.callout({ label: 'KIM CHÂM', targetX: cx, targetY: cy - 14, labelX: 98, labelY: 86, color: '#ffe45e' });
  state.ui.callout({ label: 'KIẾN BÒ', targetX: cx + 10, targetY: cy + 16, labelX: 112, labelY: 172, color: '#ff7a70' });
}

function drawAdviceScene(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  const warn = state.beatIndex === 1;
  drawBedroom(buf, gfx, p, t, seed);
  if (!warn) drawNightstand(buf, gfx, p, t, '3:07');
  gfx.character({
    x: warn ? 50 : 88,
    y: 213,
    t,
    talking: state.isSpeaking && !warn,
    expression: warn ? 'think' : 'happy',
    pose: warn ? 'think' : 'wave',
    rim: '#a9b8ff',
    outlineHex: p.outline,
  });
  if (warn) {
    gfx.character({
      x: 116, y: 213, t, seed: 1.3, talking: true, view: 'left', expression: 'neutral', pose: 'point',
      hairStyle: 'bob', hair: 'brown', outfit: 'labcoat', rim: '#a9b8ff', outlineHex: p.outline,
    });
    state.ui.callout({ label: 'TÊ MÃI? YẾU TAY?', targetX: 50, targetY: 129, labelX: 24, labelY: 100, color: '#ff7a70' });
  } else {
    // Life returns to the arm
    const spark = gfx.particleBurst({ seed: `${seed}:joy`, t: beatProgress * 1.4, originX: 114, originY: 160, count: 22, speed: 34, gravity: 16, life: 1.5, spread: Math.PI * 2, baseAngle: 0 });
    for (const s of spark) buf.fillRect(Math.round(s.x), Math.round(s.y), 2, 2, s.size > 1 ? '#ffe45e' : '#7ce0d3', s.alpha);
    state.ui.callout({ label: 'HẾT TÊ!', targetX: 112, targetY: 162, labelX: 116, labelY: 116, color: '#7ce0d3' });
  }
  vignette(gfx);
}

// ---------------------------------------------------------------------------
// Episode
// ---------------------------------------------------------------------------

export const episode = {
  scenes: [
    {
      id: 'numb-hook',
      transitionIn: 'none',
      hudTime: { icon: 'clock', label: '3 GIỜ SÁNG' },
      meters: [{ label: 'CẢM GIÁC', from: 0.6, to: 0.02, color: '#8583cf' }],
      dialogue: 'ỦA, CÁNH TAY NÀY CỦA AI? SAO KHÔNG CẢM THẤY GÌ HẾT?!',
      ttsText: 'Ủa, cánh tay này của ai? Sao không cảm thấy gì hết?',
      minDuration: 3.8,
      sfxCues: [{ at: 0.08, name: 'pop' }, { at: 0.45, name: 'alert' }],
      draw(buf, state) {
        const { gfx, palette: p, t, seed } = state;
        drawBedroom(buf, gfx, p, t, seed);
        drawNightstand(buf, gfx, p, t);
        const x = 90;
        gfx.character({ x, y: 213, t, talking: state.isSpeaking, expression: 'shock', pose: 'idle', rim: '#a9b8ff', outlineHex: p.outline });
        const arm = drawNumbArm(gfx, p, x, 213, t);
        drawStatic(buf, arm.wrist[0], arm.wrist[1], 14, t, `${seed}:hook`);
        vignette(gfx);
        state.ui.callout({ label: 'TAY AI ĐÂY?', targetX: x + 20, targetY: 196, labelX: 108, labelY: 122, color: '#c3c6f7' });
      },
    },
    {
      id: 'sleep-on-arm',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'weight',
          hudTime: { icon: 'rewind', label: 'LÚC NGỦ' },
          meters: [{ label: 'LỰC ĐÈ', from: 0.2, to: 0.85, color: '#d63447' }],
          dialogue: 'LÚC NGỦ, BẠN GỐI CÁI ĐẦU NẶNG GẦN 5 KÝ LÊN TAY.',
          ttsText: 'Lúc ngủ, bạn gối cái đầu nặng gần năm ký lên tay.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.45, name: 'pulse' }],
        },
        {
          id: 'myth',
          hudTime: { icon: 'pause', label: 'TIN ĐỒN' },
          meters: [{ label: 'LỰC ĐÈ', from: 0.85, to: 0.85, color: '#d63447' }],
          dialogue: 'AI CŨNG ĐỔ TẠI NGHẼN MÁU. NHƯNG THỦ PHẠM CHÍNH LÀ...',
          ttsText: 'Ai cũng đổ tại nghẽn máu. Nhưng thủ phạm chính là...',
          minDuration: 3.8,
          sfxCues: [{ at: 0.1, name: 'pop' }, { at: 0.38, name: 'crack' }],
        },
      ],
      draw(buf, state) {
        drawBedScene(buf, state, state.beatIndex === 1);
        vignette(state.gfx);
      },
    },
    {
      id: 'nerve-squash',
      transitionIn: 'zoom_dive',
      beats: [
        {
          id: 'pinch',
          hudTime: { icon: 'play', label: 'TRONG TAY' },
          meters: [{ label: 'TÍN HIỆU', from: 1, to: 0.35, color: '#6cc7bc' }],
          dialogue: 'DÂY THẦN KINH! NÓ BỊ ĐÈ BẸP VÀO XƯƠNG CÁNH TAY.',
          ttsText: 'Dây thần kinh! Nó bị đè bẹp vào xương cánh tay.',
          minDuration: 4,
          sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }, { at: 0.42, name: 'jab' }],
        },
        {
          id: 'jam',
          hudTime: { icon: 'pause', label: 'TẮC ĐƯỜNG' },
          meters: [{ label: 'TÍN HIỆU', from: 0.35, to: 0, color: '#6cc7bc' }],
          dialogue: 'TÍN HIỆU TỪ BÀN TAY KẸT LẠI, KHÔNG LÊN TỚI NÃO.',
          ttsText: 'Tín hiệu từ bàn tay kẹt lại, không lên tới não.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.3, name: 'alert' }],
        },
      ],
      draw(buf, state) {
        drawSqueezeScene(buf, state, state.beatIndex === 1);
        vignette(state.gfx);
      },
    },
    {
      id: 'brain-call',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'pause', label: 'TRÊN NÃO' },
      meters: [{ label: 'TÍN HIỆU', from: 0, to: 0, color: '#6cc7bc' }],
      dialogue: 'NÃO GỌI: "TAY ƠI?" KHÔNG AI TRẢ LỜI. THẾ LÀ TÊ!',
      ttsText: 'Não gọi: Tay ơi? Không ai trả lời. Thế là tê!',
      minDuration: 3.8,
      sfxCues: [{ at: 0.12, name: 'pulse' }, { at: 0.5, name: 'pulse' }],
      draw: drawCallScene,
    },
    {
      id: 'nerve-release',
      transitionIn: 'zoom_dive',
      hudTime: { icon: 'ff', label: 'TRỞ MÌNH' },
      meters: [{ label: 'TÍN HIỆU', from: 0.05, to: 0.7, color: '#6cc7bc' }],
      dialogue: 'TRỞ MÌNH, DÂY THẦN KINH TỈNH LẠI VÀ BẮN TÍN HIỆU LOẠN XẠ!',
      ttsText: 'Trở mình, dây thần kinh tỉnh lại và bắn tín hiệu loạn xạ!',
      minDuration: 4,
      sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }, { at: 0.35, name: 'spark' }, { at: 0.7, name: 'spark' }],
      draw(buf, state) {
        drawReleaseScene(buf, state);
        vignette(state.gfx);
      },
    },
    {
      id: 'pins-needles',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'play', label: 'TÊ RẦN RẦN' },
      meters: [{ label: 'CẢM GIÁC', from: 0.2, to: 0.75, color: '#ffe45e' }],
      dialogue: 'NÃO ĐỌC RA THÀNH KIẾN BÒ, KIM CHÂM KHẮP TAY!',
      ttsText: 'Não đọc ra thành kiến bò, kim châm khắp tay!',
      minDuration: 3.6,
      sfxCues: [{ at: 0.2, name: 'jab' }, { at: 0.5, name: 'jab' }],
      draw: drawTingleScene,
    },
    {
      id: 'advice',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'recover',
          hudTime: { icon: 'clock', label: 'VÀI PHÚT SAU' },
          meters: [{ label: 'CẢM GIÁC', from: 0.75, to: 1, color: '#6cc7bc' }],
          dialogue: 'ĐỔI TƯ THẾ, CHỜ VÀI PHÚT LÀ THƯỜNG HẾT TÊ.',
          ttsText: 'Đổi tư thế, chờ vài phút là thường hết tê.',
          minDuration: 3.5,
          sfxCues: [{ at: 0.2, name: 'ding' }],
        },
        {
          id: 'doctor',
          hudTime: { icon: 'pause', label: 'LƯU Ý' },
          meters: [],
          dialogue: 'CÒN TÊ MÃI KHÔNG HẾT HOẶC YẾU TAY THÌ ĐI KHÁM NHÉ!',
          ttsText: 'Còn tê mãi không hết hoặc yếu tay thì đi khám nhé!',
          minDuration: 3.6,
          sfxCues: [{ at: 0.1, name: 'pop' }],
        },
      ],
      draw: drawAdviceScene,
    },
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      meters: [],
      dialogue: '',
      minDuration: 1.4,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw(buf, state) {
        drawAdviceScene(buf, { ...state, beatIndex: 0, beatProgress: 0.9, ui: { ...state.ui, callout() {} } });
      },
    },
  ],
};
