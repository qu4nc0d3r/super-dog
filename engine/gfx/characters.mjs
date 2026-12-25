/**
 * Shared chibi RPG character: one rig with swappable hair, skin, and outfit, six expressions,
 * and blink, breathing, and lip-sync derived purely from the `t` and `talking` arguments.
 * Draws only through PixelBuffer, so it also runs in Node-side validation.
 */

import { PixelBuffer } from './pixel-buffer.mjs';
import {
  drawGroundShadow,
  drawSolid,
  ellipsePoints,
  limbPolygons,
  makeRamp,
  mixHex,
  smoothClosedPath,
} from './shading.mjs';

export const EXPRESSIONS = Object.freeze(['neutral', 'happy', 'shock', 'disgust', 'pain', 'think']);
export const POSES = Object.freeze(['idle', 'pinch_nose', 'shock', 'think', 'point', 'wave', 'seal', 'cast', 'meditate']);
export const HAIR_STYLES = Object.freeze(['spiky', 'short', 'bob', 'ponytail', 'topknot', 'long']);
export const OUTFITS = Object.freeze(['tshirt', 'labcoat', 'towel', 'robe']);
export const BEARDS = Object.freeze(['none', 'goatee', 'long']);
export const ORNAMENTS = Object.freeze(['none', 'crown', 'moon', 'horns']);

const tone = (shadow, mid, highlight) => Object.freeze({ shadow, mid, highlight });

export const SKIN_TONES = Object.freeze({
  light: tone('#d98a78', '#f5bd9c', '#ffe0c2'),
  tan: tone('#b06a50', '#dd9a72', '#f8c79c'),
  brown: tone('#7a4638', '#a96a4c', '#d3966c'),
  dark: tone('#4b2b2f', '#744637', '#a06a4c'),
});

export const HAIR_TONES = Object.freeze({
  black: tone('#1d1838', '#3a3264', '#6a62a4'),
  brown: tone('#46232a', '#7d4431', '#bb7844'),
  blond: tone('#a8602e', '#e4a83f', '#ffe08a'),
  red: tone('#7a1f2e', '#c4452f', '#f58a4a'),
  teal: tone('#144a63', '#24899a', '#6ed6cb'),
});

const WHITE_CLOTH = tone('#8b9cc4', '#d7e2f2', '#ffffff');
const DEFAULT_TOP = tone('#a8342f', '#e4603b', '#ffa55c');
const DEFAULT_BOTTOM = tone('#24335f', '#3f5c9c', '#7197d6');
const DEFAULT_ROBE = tone('#1f5a5c', '#35908a', '#83d6bd');
const DEFAULT_SASH = tone('#5a3a1e', '#a8713a', '#e8b96c');
const DEFAULT_ACCENT = tone('#a3621c', '#f0ad3e', '#fff0a8');
const SHOE = tone('#4a2a34', '#8a5040', '#c98a5a');

/** Closed eyes for ~0.13 s, roughly every 3 s. */
function isBlinking(t, seed) {
  const cycle = (((t + seed * 0.83) % 3.1) + 3.1) % 3.1;
  return cycle > 2.9 && cycle < 3.03;
}

/** Mouth openness 0..3 while talking; two beating sines read as syllables. */
function mouthOpenness(t, talking) {
  if (!talking) return 0;
  return Math.max(0, Math.round(1.6 + 1.2 * Math.sin(t * 23) + 0.8 * Math.sin(t * 37)));
}

const oval = (cx, cy, rx, ry, power) => ellipsePoints(cx, cy, rx, ry, power);

function hand(x, y) {
  return [oval(x, y, 3.6, 3.4)];
}

function drawArm(buf, joints, c) {
  const [shoulder, elbow, wrist] = joints;
  drawSolid(buf, [...limbPolygons([shoulder, elbow, wrist], 6.6, 5.4), ...hand(...wrist)], c.skin, c.solid);
  if (c.outfit === 'towel') return;
  if (c.outfit === 'robe') {
    // Wide sleeve that opens toward the hand, with a hanging corner
    const cuff = [elbow[0] + (wrist[0] - elbow[0]) * 0.62, elbow[1] + (wrist[1] - elbow[1]) * 0.62];
    const drop = Math.abs(wrist[0] - elbow[0]) > 5 ? 6 : 2;
    drawSolid(
      buf,
      [
        ...limbPolygons([shoulder, elbow, cuff], 8.4, 11.5),
        [[elbow[0], elbow[1]], [cuff[0], cuff[1]], [(cuff[0] + elbow[0]) / 2, Math.max(cuff[1], elbow[1]) + 5 + drop]],
      ],
      c.top,
      c.solid,
    );
    return;
  }
  const reach = c.outfit === 'labcoat' ? 0.72 : 0.12;
  const cuff = [elbow[0] + (wrist[0] - elbow[0]) * reach, elbow[1] + (wrist[1] - elbow[1]) * reach];
  const sleeve = c.outfit === 'labcoat' ? [shoulder, elbow, cuff] : [shoulder, cuff];
  drawSolid(buf, limbPolygons(sleeve, 8.4, 7.6), c.top, c.solid);
}

function drawLegs(buf, x, c, side) {
  const stance = side ? [-3, 3] : [-6, 6];
  for (const dx of stance) {
    const bare = c.outfit === 'towel';
    drawSolid(buf, limbPolygons([[x + dx, c.y - 17], [x + dx, c.y - 6]], 8, 7), bare ? c.skin : c.bottom, c.solid);
    const toe = side ? 2 : Math.sign(dx);
    drawSolid(buf, [oval(x + dx + toe, c.y - 3, side ? 6.5 : 5.6, 3.6, 2.4)], bare ? c.skin : SHOE, c.solid);
  }
}

/** Long crossed-collar robe; `c.seated` folds the skirt over crossed legs. */
function drawRobe(buf, x, c, side) {
  const y = c.y + c.drop + c.breath;
  const half = side ? 9 : 12;
  const w = side ? 10 : 13;
  const ramp = makeRamp(c.top);
  const sway = Math.sin(c.t * 3) * 1.2;
  if (c.seated) {
    const k = side ? 19 : 26;
    const g = c.y;
    drawSolid(buf, [smoothClosedPath([[x - k, g - 5], [x - k * 0.62, g - 12], [x, g - 14], [x + k * 0.62, g - 12], [x + k, g - 5], [x + k * 0.7, g], [x - k * 0.7, g]], 5)], c.top, { ...c.solid, roundness: 8 });
    buf.drawLine(x - k * 0.75, g - 3, x + 2, g - 8, ramp.shadow);
    buf.drawLine(x + k * 0.75, g - 3, x - 2, g - 8, ramp.highlight);
  } else {
    const g = c.y;
    drawSolid(
      buf,
      [smoothClosedPath([[x - w + 1, y - 22], [x + w - 1, y - 22], [x + w + 4 + sway, g - 5], [x + sway, g - 3], [x - w - 4 + sway, g - 5]], 4)],
      c.top,
      { ...c.solid, roundness: 8 },
    );
    buf.drawLine(x, y - 18, x + sway, g - 6, ramp.shadow);
    buf.drawLine(x - w - 1 + sway, g - 7, x + w + 1 + sway, g - 7, c.accent.mid);
  }
  drawSolid(
    buf,
    [smoothClosedPath([[x - half + 3, y - 38], [x + half - 3, y - 38], [x + half, y - 30], [x + half, y - 19], [x - half, y - 19], [x - half, y - 30]])],
    c.top,
    c.solid,
  );
  if (side) {
    buf.drawLine(x + half - 5, y - 37, x + half - 1, y - 25, c.bottom.mid, 2);
  } else {
    drawSolid(buf, [[[x - 6, y - 38], [x + 6, y - 38], [x + 1, y - 27]]], c.bottom, { roundness: 3 });
    buf.drawLine(x + 7, y - 38, x - 1, y - 28, ramp.shadow, 2);
    buf.drawLine(x - 7, y - 38, x + 5, y - 23, c.accent.mid, 2);
    buf.drawLine(x - 8, y - 37, x + 4, y - 22, ramp.deep);
  }
  drawSolid(buf, [[[x - w, y - 23], [x + w, y - 23], [x + w, y - 18], [x - w, y - 18]]], c.sash, { ...c.solid, roundness: 2 });
  if (!side && !c.seated) {
    // Jade pendant hanging from the sash
    buf.fillRect(x + 6, y - 18, 1, 4, c.accent.highlight);
    drawSolid(buf, [oval(x + 6.5, y - 11, 2.4, 2.8)], DEFAULT_ROBE, { ...c.solid, ambient: 0.4 });
  }
}

function drawTorso(buf, x, c, side) {
  if (c.outfit === 'robe') {
    drawRobe(buf, x, c, side);
    return;
  }
  const y = c.y + c.drop + c.breath;
  const half = side ? 9 : 12;
  const body = smoothClosedPath([
    [x - half + 3, y - 38],
    [x + half - 3, y - 38],
    [x + half, y - 30],
    [x + half + 0.5, y - 15],
    [x, y - 12.5],
    [x - half - 0.5, y - 15],
    [x - half, y - 30],
  ]);
  drawSolid(buf, [body], c.outfit === 'towel' ? c.skin : c.top, c.solid);

  if (c.outfit === 'towel') {
    if (!side) {
      const s = c.skin.shadow;
      buf.drawLine(x - 7, y - 31, x - 3, y - 30, s);
      buf.drawLine(x + 3, y - 30, x + 7, y - 31, s);
      buf.setPixel(x, y - 24, s);
    }
    const w = half + 1.5;
    drawSolid(
      buf,
      [[[x - w, y - 23], [x + w, y - 23], [x + w + 1, c.y - 9], [x - w - 1, c.y - 9]]],
      c.bottom,
      { ...c.solid, roundness: 7 },
    );
    const ramp = makeRamp(c.bottom);
    buf.drawLine(x - w + 1, y - 20, x + w - 1, y - 20, ramp.shine);
    buf.drawLine(x - w, c.y - 12, x + w, c.y - 12, ramp.shadow);
    buf.drawLine(x + half - 6, y - 19, x + half - 4, c.y - 11, ramp.deep);
  } else if (c.outfit === 'labcoat') {
    const ramp = makeRamp(c.top);
    if (side) {
      buf.drawLine(x + half - 3, y - 33, x + half - 2, y - 15, ramp.shadow);
      return;
    }
    drawSolid(buf, [[[x - 4, y - 38], [x + 5, y - 38], [x + 0.5, y - 27]]], c.bottom, { roundness: 3 });
    buf.drawLine(x - 5, y - 37, x, y - 27, ramp.deep);
    buf.drawLine(x + 5, y - 37, x, y - 27, ramp.deep);
    buf.drawLine(x, y - 27, x, y - 14, ramp.shadow);
    buf.fillRect(x + 4, y - 25, 5, 1, ramp.deep);
    buf.fillRect(x + 5, y - 27, 1, 2, '#4aa3ff');
    for (const by of [23, 18]) buf.setPixel(x - 2, y - by, ramp.deep);
  } else if (!side) {
    const ramp = makeRamp(c.top);
    buf.drawLine(x - 4, y - 36, x + 4, y - 36, ramp.shine);
    buf.drawLine(x - 11, y - 25, x + 11, y - 25, ramp.shine);
    buf.drawLine(x - 11, y - 24, x + 11, y - 24, ramp.shine);
  }
}

// Hair silhouettes, relative to the head center. `back` sits behind the head.
const HAIR = {
  spiky: {
    front: [[-22, 3], [-23, -9], [-26, -13], [-19, -16], [-19, -24], [-10, -21], [-3, -28], [3, -22], [13, -26], [14, -18], [24, -16], [21, -8], [22, 3], [18, -3], [14, -6], [9, -2], [5, -8], [-2, -3], [-6, -8], [-12, -2], [-16, -5]],
    side: [[-17, 8], [-22, 3], [-19, -2], [-25, -7], [-18, -11], [-21, -20], [-11, -19], [-7, -27], [2, -21], [11, -25], [13, -17], [21, -13], [17, -8], [13, -4], [8, -8], [3, -3], [-1, -7], [-4, 2], [-9, 1], [-10, 9]],
  },
  short: {
    front: [[-21, 2], [-23, -9], [-17, -19], [-6, -23], [7, -23], [18, -18], [23, -8], [21, 2], [18, -4], [13, -9], [3, -7], [-6, -10], [-14, -5], [-18, -3]],
    side: [[-15, 9], [-21, 1], [-21, -11], [-12, -21], [3, -23], [15, -17], [19, -8], [12, -8], [4, -6], [-1, -4], [-4, 2], [-9, 1], [-10, 9]],
  },
  bob: {
    back: [[-25, 14], [-26, -6], [-18, -20], [0, -25], [18, -20], [26, -6], [25, 14], [16, 19], [-16, 19]],
    front: [[-22, 7], [-23, -9], [-14, -20], [0, -23], [14, -20], [23, -9], [22, 7], [18, -4], [9, -4], [3, -7], [-3, -4], [-10, -7], [-17, -3]],
    side: [[-13, 19], [-23, 14], [-24, -7], [-14, -21], [3, -23], [15, -17], [19, -7], [12, -5], [5, -8], [1, -3], [2, 14], [-3, 19]],
  },
  topknot: {
    bun: true,
    front: [[-21, 4], [-23, -8], [-17, -18], [-6, -23], [7, -23], [18, -18], [23, -8], [21, 4], [19, -4], [13, -10], [2, -14], [-8, -11], [-15, -8], [-19, -2]],
    side: [[-14, 9], [-20, 2], [-21, -10], [-12, -21], [3, -23], [15, -17], [19, -8], [12, -10], [4, -9], [-1, -5], [-4, 2], [-8, 1], [-10, 9]],
  },
  long: {
    behindBody: [[-24, -6], [-17, -20], [0, -25], [17, -20], [24, -6], [26, 14], [23, 32], [15, 36], [-15, 36], [-23, 32], [-26, 14]],
    front: [[-23, 21], [-25, 6], [-24, -9], [-15, -20], [0, -24], [15, -20], [24, -9], [25, 6], [23, 21], [19, 14], [19, -2], [12, -8], [3, -15], [-5, -9], [-13, -5], [-19, 0], [-19, 14]],
    side: [[-13, 36], [-24, 32], [-26, 8], [-22, -11], [-12, -21], [3, -24], [15, -17], [19, -7], [12, -7], [5, -10], [0, -3], [-1, 12], [-3, 26]],
  },
  ponytail: {
    back: [[14, -20], [24, -25], [32, -14], [30, 2], [25, 13], [24, -2], [19, -10]],
    front: [[-21, 4], [-23, -9], [-14, -20], [0, -23], [14, -20], [23, -9], [21, 4], [17, -4], [10, -10], [-4, -4], [-12, -9], [-18, -2]],
    side: [[-14, 5], [-20, -4], [-29, -1], [-32, 15], [-37, 3], [-34, -12], [-22, -17], [-11, -21], [4, -23], [15, -17], [19, -8], [11, -5], [3, -9], [-2, -3], [-5, 3], [-10, 0]],
  },
};

const place = (points, x, y) => points.map(([px, py]) => [px + x, py + y]);

function drawEye(buf, x, y, c, { gazeX = 0, gazeY = 0 } = {}) {
  const ink = c.ink;
  if (c.expression === 'happy' || (c.blink && c.expression !== 'shock')) {
    const up = c.expression === 'happy' ? -1 : 1;
    for (const [dx, dy] of [[-3, 0], [-2, up], [-1, up * 2], [0, up * 2], [1, up * 2], [2, up], [3, 0]]) {
      buf.fillRect(x + dx, y + 1 + dy, 1, 2, ink);
    }
    return;
  }
  if (c.expression === 'pain') {
    const dir = x < c.headX ? 1 : -1;
    for (let i = -3; i <= 3; i += 1) buf.fillRect(x + dir * (2 - Math.abs(i)), y + i, 2, 1, ink);
    return;
  }

  const wide = c.expression === 'shock';
  const rows = wide ? [5, 7, 9, 9, 9, 9, 9, 9, 7, 5] : [5, 7, 7, 7, 7, 7, 7, 7, 5];
  const top = y - Math.floor(rows.length / 2);
  rows.forEach((w, i) => buf.fillRect(x - (w >> 1), top + i, w, 1, i === 0 && wide ? '#dfe6f5' : '#ffffff'));

  if (wide) {
    buf.fillRect(x - 1 + gazeX, y - 1 + gazeY, 3, 3, ink);
    buf.setPixel(x - 1 + gazeX, y - 1 + gazeY, '#ffffff');
    for (const dx of [-4, 4]) buf.fillRect(x + dx + Math.sign(dx), top + 2, 1, 6, ink);
    buf.fillRect(x - 3, top - 1, 7, 1, ink);
  } else {
    const ix = x + gazeX;
    const iy = y + gazeY;
    buf.fillRect(ix - 2, iy - 3, 5, 7, ink);
    buf.fillRect(ix - 1, iy + 1, 3, 2, c.iris);
    buf.fillRect(ix - 2, iy - 3, 2, 3, '#ffffff');
    buf.setPixel(ix + 1, iy + 2, '#ffffff');
    buf.fillRect(x - 3, top - 1, 7, 1, ink);
    buf.fillRect(x - 4, top, 1, 2, ink);
    buf.fillRect(x + 4, top, 1, 2, ink);
  }
  if (c.expression === 'disgust') {
    buf.fillRect(x - 4, top - 1, 9, 4, c.skin.mid);
    buf.fillRect(x - 4, top + 2, 9, 1, ink);
    buf.fillRect(x - 3, y + 4, 7, 1, c.skin.shadow);
  }
}

function drawBrow(buf, x, y, inner, c) {
  // `inner` is +1 when the nose is to the right of this brow.
  const slope = { neutral: 0, happy: 0, shock: 0, disgust: 2, pain: -2, think: x < c.headX ? 0 : -1 }[c.expression];
  const lift = { neutral: 0, happy: -1, shock: -3, disgust: 2, pain: 0, think: x < c.headX ? 1 : -2 }[c.expression];
  const yIn = y + lift + slope;
  const yOut = y + lift;
  buf.drawLine(x - inner * 3, yOut, x + inner * 3, yIn, c.hairRamp.deep, 2);
}

function drawMouth(buf, x, y, c) {
  const ink = c.ink;
  const open = mouthOpenness(c.t, c.talking);
  const tongue = '#f0626e';
  if (c.expression === 'shock') {
    const h = 6 + open;
    buf.fillRect(x - 2, y - 2, 5, h, ink);
    buf.fillRect(x - 3, y - 1, 7, h - 2, ink);
    buf.fillRect(x - 2, y + h - 5, 5, 2, tongue);
    return;
  }
  if (c.expression === 'disgust') {
    if (open > 1) {
      buf.fillRect(x - 4, y, 9, open + 1, ink);
      buf.fillRect(x - 3, y, 7, 1, '#ffffff');
      return;
    }
    [0, -1, -1, 0, 1, 1, 0, -1, -1].forEach((dy, i) => buf.fillRect(x - 4 + i, y + 1 + dy, 1, 2, ink));
    return;
  }
  if (c.expression === 'pain') {
    buf.fillRect(x - 5, y - 1, 11, 5 + Math.min(open, 1), ink);
    buf.fillRect(x - 4, y, 9, 3, '#ffffff');
    for (const dx of [-2, 0, 2]) buf.setPixel(x + dx, y + 1, '#b9c3d9');
    return;
  }
  if (c.expression === 'happy' || open > 0) {
    const h = c.expression === 'happy' ? Math.max(3, open + 2) : open + 1;
    const w = c.expression === 'happy' ? 4 : 3;
    for (let i = 0; i < h; i += 1) {
      const half = i === h - 1 ? w - 2 : w - (i > h / 2 ? 1 : 0);
      buf.fillRect(x - half, y + i, half * 2 + 1, 1, ink);
    }
    if (h >= 3) buf.fillRect(x - 1, y + h - 2, 3, 1, tongue);
    return;
  }
  if (c.expression === 'think') {
    buf.fillRect(x, y + 1, 4, 1, ink);
    buf.setPixel(x - 1, y + 2, ink);
    return;
  }
  buf.fillRect(x - 2, y + 2, 5, 1, ink);
  buf.setPixel(x - 3, y + 1, ink);
  buf.setPixel(x + 3, y + 1, ink);
}

function blush(buf, x, y, color, strength) {
  for (let dy = 0; dy < 3; dy += 1) {
    for (let dx = 0; dx < 6; dx += 1) {
      if ((dx === 0 || dx === 5) && dy !== 1) continue;
      buf.blendPixel(x + dx - 3, y + dy, color, strength);
    }
  }
}

function drawCheeks(buf, x, y, c, side) {
  const sick = c.expression === 'disgust';
  const color = sick ? '#8fd14a' : '#ff6f6a';
  const strength = { disgust: 0.7, happy: 0.6, pain: 0.5 }[c.expression] ?? 0.32;
  if (!side) blush(buf, x - 14, y + 8, color, strength);
  blush(buf, side ? x + 5 : x + 14, y + 8, color, strength);
}

function drawSweat(buf, x, y, c) {
  if (c.expression !== 'shock' && c.expression !== 'disgust') return;
  const slide = Math.floor((((c.t * 0.9) % 1) + 1) % 1 * 7);
  const dy = y + slide;
  buf.fillRect(x, dy - 3, 1, 2, '#e8fbff');
  buf.fillRect(x - 1, dy - 1, 3, 4, '#6fd0f5');
  buf.fillRect(x - 1, dy, 1, 2, '#e8fbff');
  buf.fillRect(x - 2, dy, 1, 2, c.ink);
  buf.fillRect(x + 2, dy, 1, 2, c.ink);
  buf.fillRect(x - 1, dy + 3, 3, 1, c.ink);
}

function drawBeard(buf, x, y, c, side) {
  if (c.beard === 'none') return;
  const solid = { ...c.solid, roundness: 5 };
  const r = c.hairRamp;
  if (c.beard === 'goatee') {
    drawSolid(buf, [smoothClosedPath([[x - 4, y + 16], [x + 4, y + 16], [x + 1, y + 25], [x - 1, y + 25]], 4)], c.hair, solid);
  } else {
    const sway = Math.sin(c.t * 2) * 1.2;
    drawSolid(buf, [smoothClosedPath([[x - 11, y + 14], [x - 4, y + 16], [x + 4, y + 16], [x + (side ? 6 : 11), y + 14], [x + 7, y + 27], [x + sway, y + 38], [x - 7, y + 27]], 5)], c.hair, solid);
    buf.drawLine(x - 3, y + 19, x - 1 + sway, y + 33, r.shadow);
    buf.drawLine(x + 3, y + 19, x + 1 + sway, y + 32, r.shadow);
  }
  // Moustache
  buf.drawLine(x - 1, y + 10, x - 7, y + 13, r.shadow, 2);
  buf.drawLine(x + 1, y + 10, x + 7, y + 13, r.shadow, 2);
}

function drawOrnament(buf, x, y, c) {
  const solid = { ...c.solid, roundness: 3 };
  if (c.ornament === 'crown') {
    drawSolid(buf, [[[x - 9, y - 20], [x - 10, y - 28], [x - 4, y - 25], [x, y - 33], [x + 4, y - 25], [x + 10, y - 28], [x + 9, y - 20]]], c.accent, solid);
    buf.fillRect(x - 1, y - 25, 3, 3, '#7dffb0');
  } else if (c.ornament === 'moon') {
    drawSolid(buf, [smoothClosedPath([[x + 12, y - 27], [x + 20, y - 25], [x + 23, y - 17], [x + 19, y - 10], [x + 19, y - 17], [x + 16, y - 22]], 5)], c.accent, solid);
    buf.fillRect(x + 21, y - 9, 1, 5, c.accent.highlight);
    buf.fillRect(x + 20, y - 4, 3, 3, '#a4f5e8');
  } else if (c.ornament === 'horns') {
    for (const d of [-1, 1]) {
      drawSolid(buf, [smoothClosedPath([[x + d * 8, y - 20], [x + d * 16, y - 17], [x + d * 22, y - 25], [x + d * 19, y - 35], [x + d * 15, y - 27]], 5)], c.accent, solid);
    }
  }
}

function drawHead(buf, x, y, c, side) {
  const hair = HAIR[c.hairStyle];
  const hairSolid = { ...c.solid, roundness: 9 };
  const crownX = side ? x - 6 : x;
  if (hair.bun) drawSolid(buf, [oval(crownX, y - 27, 7, 7)], c.hair, c.solid);
  const faceSolid = { ...c.solid, ambient: 0.4 };
  if (!side && hair.back) drawSolid(buf, [smoothClosedPath(place(hair.back, x, y))], c.hair, hairSolid);

  if (side) {
    const profile = smoothClosedPath(
      place([[-16, -6], [-8, -17], [6, -17], [16, -8], [18, 1], [21.5, 5], [18, 8], [17, 13], [9, 18], [-5, 17], [-15, 9]], x, y),
    );
    drawSolid(buf, [profile], c.skin, faceSolid);
  } else {
    for (const dx of [-21, 21]) {
      drawSolid(buf, [oval(x + dx, y + 5, 3.6, 4.6)], c.skin, c.solid);
      buf.fillRect(x + dx, y + 4, 1, 3, c.skin.shadow);
    }
    drawSolid(buf, [oval(x + 0.5, y, 21, 18.5, 2.35)], c.skin, faceSolid);
  }

  if (side) {
    drawEye(buf, x + 10, y + 3, c, { gazeX: 1, gazeY: c.expression === 'think' ? -2 : 0 });
    drawMouth(buf, x + 12, y + 11, c);
    drawCheeks(buf, x, y, c, true);
  } else {
    const gazeY = c.expression === 'think' ? -2 : 0;
    const gazeX = c.expression === 'think' ? 1 : 0;
    drawEye(buf, x - 9, y + 4, c, { gazeX, gazeY });
    drawEye(buf, x + 9, y + 4, c, { gazeX, gazeY });
    buf.fillRect(x, y + 8, 2, 1, c.skin.shadow);
    drawMouth(buf, x, y + 12, c);
    drawCheeks(buf, x, y, c, false);
  }
  drawBeard(buf, side ? x + 12 : x, y, c, side);

  drawSolid(buf, [smoothClosedPath(place(side ? hair.side : hair.front, x, y), 4)], c.hair, hairSolid);
  if (side) {
    if (c.hairStyle !== 'bob' && c.hairStyle !== 'long') {
      drawSolid(buf, [oval(x - 6, y + 5, 3.4, 4.4)], c.skin, c.solid);
      buf.fillRect(x - 6, y + 4, 1, 3, c.skin.shadow);
    }
    drawBrow(buf, x + 10, y - 5, 1, c);
  } else {
    drawBrow(buf, x - 9, y - 4, 1, c);
    drawBrow(buf, x + 9, y - 4, -1, c);
  }
  if (hair.bun) {
    drawSolid(buf, [[[crownX - 6, y - 24], [crownX + 6, y - 24], [crownX + 6, y - 20], [crownX - 6, y - 20]]], c.accent, { ...c.solid, roundness: 2 });
  }
  // Seen from the side, the hairpin sits at the back of the head and the rest near the crown.
  drawOrnament(buf, side ? x + (c.ornament === 'moon' ? -27 : 0) : x, y, c);
  if (c.mark) {
    const mx = side ? x + 13 : x;
    buf.fillRect(mx, y - 11, 1, 5, c.mark);
    buf.fillRect(mx - 1, y - 10, 3, 3, c.mark);
  }
  drawSweat(buf, side ? x - 1 : x - 17, y - 8, c);
}

// Joints are [elbow, wrist] offsets; x is measured from the body center, y up from the ground.
function armTargets(pose, t, side) {
  const wobble = Math.round(Math.sin(t * 9));
  const rest = side ? [[-1, -26], [2, -19]] : [[15, -26], [15, -18]];
  const far = side ? null : [[-15, -26], [-15, -18]];
  switch (pose) {
    case 'pinch_nose':
      return side
        ? { far: null, near: [[12, -31], [21, -48]], nearOnTop: true }
        : { far, near: [[17, -32], [3, -47]], nearOnTop: true };
    case 'shock':
      return side
        ? { far: null, near: [[11, -30], [18, -42 + wobble]], nearOnTop: true }
        : { far: [[-19, -32], [-19, -44 + wobble]], near: [[19, -32], [19, -44 - wobble]], nearOnTop: true };
    case 'think':
      return side
        ? { far: null, near: [[9, -26], [14, -40]], nearOnTop: true }
        : { far: [[-14, -25], [-3, -24]], near: [[14, -26], [6, -39]], nearOnTop: true };
    case 'point':
      return side
        ? { far: null, near: [[11, -34], [23, -37 + wobble * 0.5]], nearOnTop: true }
        : { far, near: [[18, -32], [29, -39 + wobble * 0.5]], nearOnTop: false };
    case 'wave': {
      const swing = Math.sin(t * 8) * 4;
      return side
        ? { far: null, near: [[13, -34], [22 + swing * 0.5, -46]], nearOnTop: true }
        : { far, near: [[21, -36], [27 + swing, -49]], nearOnTop: true };
    }
    case 'seal':
    case 'meditate':
      return side
        ? { far: null, near: [[7, -25], [14, -30]], nearOnTop: true }
        : { far: [[-15, -26], [-3, -29]], near: [[15, -26], [3, -29]], nearOnTop: true };
    case 'cast':
      return side
        ? { far: null, near: [[12, -33], [25, -36 + wobble * 0.5]], nearOnTop: true }
        : { far: [[-15, -26], [-3, -27]], near: [[18, -33], [31, -37 + wobble * 0.5]], nearOnTop: true };
    default:
      return { far, near: rest, nearOnTop: side };
  }
}

/**
 * Draws the shared character standing at (x, y), where y is the ground under the feet.
 * At scale 1 it is about 62 px wide and 86 px tall.
 *
 * @param {PixelBuffer} buf
 * @param {{
 *   x: number, y: number, t?: number, talking?: boolean, seed?: number,
 *   view?: 'front'|'right'|'left', expression?: string, pose?: string,
 *   hairStyle?: string, hair?: string|object, skin?: string|object,
 *   outfit?: string, top?: object, bottom?: object, iris?: string,
 *   sash?: object, accent?: object, beard?: string, ornament?: string, mark?: string|null,
 *   outlineHex?: string, rim?: string|null, shadow?: boolean,
 * }} options `rim` is a back-light color matching the scene's light source.
 *   `sash` and `accent` (trim, hair band, ornament) color the `robe` outfit; `mark` is a forehead mark color.
 */
export function drawCharacter(buf, options = {}) {
  const {
    x,
    y,
    t = 0,
    talking = false,
    seed = 0,
    view = 'front',
    expression = 'neutral',
    pose = 'idle',
    hairStyle = 'spiky',
    hair = 'black',
    skin = 'light',
    outfit = 'tshirt',
    top = outfit === 'labcoat' ? WHITE_CLOTH : outfit === 'robe' ? DEFAULT_ROBE : DEFAULT_TOP,
    bottom = outfit === 'towel' || outfit === 'robe' ? WHITE_CLOTH : DEFAULT_BOTTOM,
    iris = '#7a5cc8',
    sash = DEFAULT_SASH,
    accent = DEFAULT_ACCENT,
    beard = 'none',
    ornament = 'none',
    mark = null,
    outlineHex = '#170f1d',
    rim = null,
    shadow = true,
  } = options;
  const check = (name, value, allowed) => {
    if (!allowed.includes(value)) {
      throw new Error(`drawCharacter: unknown ${name} "${value}" (use ${allowed.join(', ')})`);
    }
  };
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('drawCharacter requires numeric x and y');
  check('view', view, ['front', 'right', 'left']);
  check('expression', expression, EXPRESSIONS);
  check('pose', pose, POSES);
  check('hairStyle', hairStyle, Object.keys(HAIR));
  check('outfit', outfit, OUTFITS);
  check('beard', beard, BEARDS);
  check('ornament', ornament, ORNAMENTS);
  if (typeof skin === 'string') check('skin', skin, Object.keys(SKIN_TONES));
  if (typeof hair === 'string') check('hair', hair, Object.keys(HAIR_TONES));

  const side = view !== 'front';
  const W = 104;
  const H = 104;
  const cx = W / 2;
  const ground = H - 6;
  const layer = new PixelBuffer(W, H);
  const skinTone = typeof skin === 'string' ? SKIN_TONES[skin] : skin;
  const hairTone = typeof hair === 'string' ? HAIR_TONES[hair] : hair;
  const breath = Math.round(Math.sin(t * 2.6 + seed) * 0.6);
  const tremble = expression === 'shock' || expression === 'pain' ? Math.round(Math.sin(t * 34) * 0.6) : 0;
  const c = {
    y: ground,
    // Sitting lowers the body and head; the ground stays put.
    seated: pose === 'meditate',
    drop: pose === 'meditate' ? 9 : 0,
    t,
    talking,
    breath,
    expression,
    outfit,
    top,
    bottom,
    iris,
    sash,
    accent,
    beard,
    ornament,
    mark,
    hairStyle,
    skin: skinTone,
    hair: hairTone,
    hairRamp: makeRamp(hairTone),
    ink: mixHex(outlineHex, '#2a1430', 0.5),
    blink: isBlinking(t, seed),
    headX: cx + tremble,
    // The left view is drawn facing right and mirrored, so its light has to be mirrored first.
    solid: { outlineHex, rim, flipLight: view === 'left' },
  };

  const shoulderY = ground - 34 + breath + c.drop;
  const joints = (target, shoulderX) => [
    [cx + shoulderX, shoulderY],
    ...target.map(([dx, dy]) => [cx + dx, ground + dy + breath + c.drop]),
  ];
  const arms = armTargets(pose, t + seed, side);
  const headY = ground - 57 + c.drop + Math.round(Math.sin(t * 2.6 + seed - 0.5) * 0.8);

  // Wide sleeves hang in front of a robe, so its arms are always drawn after the body.
  const farOnTop = outfit === 'robe' || ['shock', 'think', 'seal', 'cast', 'meditate'].includes(pose);
  const nearOnTop = arms.nearOnTop || outfit === 'robe';
  const behindBody = HAIR[hairStyle].behindBody;
  if (!side && behindBody) {
    drawSolid(layer, [smoothClosedPath(place(behindBody, c.headX, headY))], c.hair, { ...c.solid, roundness: 9 });
  }
  if (!c.seated || outfit !== 'robe') drawLegs(layer, cx, c, side);
  if (!side) {
    if (arms.far && !farOnTop) drawArm(layer, joints(arms.far, -11), c);
    if (!nearOnTop) drawArm(layer, joints(arms.near, 11), c);
  }
  drawTorso(layer, cx, c, side);
  drawHead(layer, c.headX, headY, c, side);
  if (!side && farOnTop) drawArm(layer, joints(arms.far, -11), c);
  if (nearOnTop) drawArm(layer, joints(arms.near, side ? -1 : 11), c);

  if (view === 'left') {
    const { data } = layer;
    const pixels = new Uint32Array(data.buffer, data.byteOffset, W * H);
    for (let row = 0; row < H; row += 1) pixels.subarray(row * W, (row + 1) * W).reverse();
  }
  if (shadow) drawGroundShadow(buf, x, y - 1, 21, 5);
  buf.compositeFrom(layer, Math.round(x) - cx, Math.round(y) - ground);
  return buf;
}
