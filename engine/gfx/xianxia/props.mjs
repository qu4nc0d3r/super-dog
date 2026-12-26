/** Story props. Every prop is centered on (x, y); at scale 1 most are 24 to 44 px tall. */

import { PixelBuffer } from '../pixel-buffer.mjs';
import { drawGasCloud } from '../props.mjs';
import { drawGroundShadow, drawSolid, ellipsePoints, limbPolygons, smoothClosedPath } from '../shading.mjs';
import { OUTLINE, T, cycle } from './tones.mjs';

/** Local coordinate frame: scale, then rotate, then move. */
function frame(buf, { x, y, scale = 1, angle = 0 }) {
  const c = Math.cos(angle);
  const n = Math.sin(angle);
  const at = ([a, b]) => [x + (a * c - b * n) * scale, y + (a * n + b * c) * scale];
  return {
    at,
    solid: (points, toneSet, options = {}) =>
      drawSolid(buf, [points.map(at)], toneSet, { outlineHex: OUTLINE, ...options }),
    smooth: (points, toneSet, options = {}) =>
      drawSolid(buf, [smoothClosedPath(points.map(at), 5)], toneSet, { outlineHex: OUTLINE, ...options }),
    ball: (px, py, rx, ry, toneSet, options = {}) =>
      drawSolid(buf, [ellipsePoints(0, 0, rx, ry, 2, 28).map(([a, b]) => at([a + px, b + py]))], toneSet, { outlineHex: OUTLINE, ...options }),
    line: (a, b, color, width = 1, alpha = 1) => buf.drawLine(...at(a), ...at(b), color, width, alpha),
  };
}

function glow(buf, x, y, radius, color, strength = 0.08) {
  for (let r = 4; r > 0; r -= 1) buf.fillCircle(x, y, (radius * (r + 2)) / 4, color, strength);
}

export function drawBottle(buf, { x, y, scale = 1, t = 0, angle = 0, fill = 1 }) {
  const f = frame(buf, { x, y, scale, angle });
  glow(buf, x, y, 17 * scale, '#7dffb0', 0.06 + 0.02 * Math.sin(t * 3));
  f.smooth([[-4, -13], [4, -13], [5, -7], [12, 0], [12, 10], [7, 16], [-7, 16], [-12, 10], [-12, 0], [-5, -7]], T.jade, { ambient: 0.25 });
  f.solid([[-6, -17], [6, -17], [6, -13], [-6, -13]], T.gold, { roundness: 2 });
  const lit = 0.5 + 0.5 * fill;
  f.line([0, -5], [0, 13], '#eaffd0', 1, lit);
  for (const d of [0, 5, 10]) {
    f.line([0, d], [6, d - 5], '#eaffd0', 1, lit);
    f.line([0, d], [-6, d - 5], '#eaffd0', 1, lit);
  }
}

function drawFlame(buf, x, y, s, t, phase) {
  const lick = Math.sin(t * 9 + phase) * 2 * s;
  const shape = (k) => [smoothClosedPath([[x, y + 9 * s * k], [x - 7 * s * k, y + 5 * s * k], [x - 6 * s * k, y - 2 * s * k], [x + lick, y - 12 * s * k], [x + 6 * s * k, y - 2 * s * k], [x + 7 * s * k, y + 5 * s * k]], 5)];
  drawSolid(buf, shape(1), T.fire, { outlineHex: OUTLINE, ambient: 0.4 });
  drawSolid(buf, shape(0.5), T.gold, { ambient: 0.6 });
}

/** Three-legged alchemy furnace; (x, y) is the middle of the bowl. */
export function drawFurnace(buf, { x, y, scale = 1, t = 0, lit = true }) {
  const f = frame(buf, { x, y, scale });
  drawGroundShadow(buf, x, y + 36 * scale, 34 * scale, 4 * scale);
  if (lit) {
    glow(buf, x, y + 24 * scale, 26 * scale, '#ff9a4a', 0.07 + 0.02 * Math.sin(t * 8));
    for (let i = 0; i < 4; i += 1) drawFlame(buf, x + (i - 1.5) * 10 * scale, y + 27 * scale, 0.75 * scale, t, i * 1.7);
  }
  for (const s of [-1, 1]) {
    drawSolid(buf, limbPolygons([f.at([s * 20, 12]), f.at([s * 26, 35])], 8 * scale, 5 * scale), T.bronze, { outlineHex: OUTLINE });
    f.smooth([[s * 26, -14], [s * 35, -20], [s * 37, -8], [s * 28, 0]], T.bronze);
  }
  f.smooth([[-28, -10], [28, -10], [31, 4], [20, 19], [-20, 19], [-31, 4]], T.bronze);
  f.solid([[-31, -16], [31, -16], [31, -9], [-31, -9]], T.bronze, { roundness: 3 });
  // Domed lid with a knob
  f.smooth([[-25, -17], [-20, -26], [0, -32], [20, -26], [25, -17]], T.bronze);
  f.ball(0, -34, 4.5, 4.5, T.gold);
  f.line([-22, 2], [22, 2], T.bronze.highlight);
  // Taiji medallion
  f.ball(0, 6, 8, 8, T.white, { roundness: 4 });
  drawSolid(buf, [Array.from({ length: 13 }, (_, i) => { const a = Math.PI / 2 + (i / 12) * Math.PI; return f.at([Math.cos(a) * 7, 6 + Math.sin(a) * 7]); })], T.ink);
  if (scale >= 0.7) {
    const [ux, uy] = f.at([0, 2.5]);
    const [lx, ly] = f.at([0, 9.5]);
    buf.fillCircle(ux, uy, 3 * scale, T.ink.mid);
    buf.fillCircle(lx, ly, 3 * scale, T.white.mid);
    buf.fillRect(Math.round(ux), Math.round(uy), 1, 1, '#ffffff');
    buf.fillRect(Math.round(lx), Math.round(ly), 1, 1, T.ink.shadow);
  }
  if (lit) {
    for (const s of [-1, 1]) {
      const k = cycle(t * 0.5 + (s + 1) / 4);
      drawGasCloud(buf, { x: x + s * (24 + k * 6) * scale, y: y - (22 + k * 22) * scale, radius: Math.max(3, 6 * scale), t, phase: s, tone: T.paper, density: 0.6 * (1 - k) });
    }
  }
}

/** One pill, or a small pile with `count`. Grades change the color. */
export function drawPills(buf, { x, y, scale = 1, t = 0, count = 6, grade = null }) {
  const grades = { luc: T.jade, kim: T.gold, tu: T.lilac, huyet: T.crimson };
  const order = Object.values(grades);
  const only = grade ? grades[grade] : null;
  if (grade && !only) throw new Error(`Unknown pill grade "${grade}" (use ${Object.keys(grades).join(', ')})`);
  const r = (count === 1 ? 11 : 7) * scale;
  let placed = 0;
  let base = 1;
  while ((base * (base + 1)) / 2 < count) base += 1;
  if (count === 1) glow(buf, x, y, 14 * scale, (only ?? T.gold).mid, 0.07 + 0.02 * Math.sin(t * 4));
  for (let row = 0; placed < count; row += 1) {
    for (let col = 0; col < base - row && placed < count; col += 1, placed += 1) {
      const px = x + (col - (base - row - 1) / 2) * r * 1.95;
      const py = y + (count === 1 ? 0 : 10 * scale - row * r * 1.65);
      const c = only ?? order[placed % 3];
      drawSolid(buf, [ellipsePoints(px, py, r, r, 2, 24)], c, { outlineHex: OUTLINE });
      // Swirl engraving
      for (let i = 0; i < 9; i += 1) {
        const a = i * 0.55 + placed;
        buf.blendPixel(Math.round(px + Math.cos(a) * r * 0.07 * i), Math.round(py + Math.sin(a) * r * 0.07 * i), c.shadow, 0.8);
      }
      // A glint that hops from pill to pill
      const glint = Math.sin(cycle(t * 0.8 - placed / count) * Math.PI * 4);
      if (glint > 0 && cycle(t * 0.8 - placed / count) < 0.25) {
        const k = Math.round(2 * glint);
        const [gx, gy] = [Math.round(px - r * 0.35), Math.round(py - r * 0.4)];
        buf.fillRect(gx - k, gy, k * 2 + 1, 1, '#ffffff');
        buf.fillRect(gx, gy - k, 1, k * 2 + 1, '#ffffff');
      }
    }
  }
}

/** Flying sword pointing along `angle` (0 = right); about 78 px long at scale 1. */
export function drawFlyingSword(buf, { x, y, scale = 1, t = 0, angle = 0, tone: blade = T.steel }) {
  const f = frame(buf, { x, y, scale, angle });
  for (const w of [9, 6]) f.line([-26, 0], [32, 0], '#8fffe0', Math.max(1, Math.round(w * scale)), 0.1 + 0.03 * Math.sin(t * 6));
  f.solid([[-24, -3], [30, -3], [39, 0], [30, 3], [-24, 3]], blade, { roundness: 3 });
  f.line([-20, 0], [31, 0], blade.highlight);
  const shine = -20 + cycle(t * 0.6) * 52;
  f.line([shine, 0], [shine + 5, 0], '#ffffff', 2);
  f.smooth([[-24, 0], [-22, -8], [-28, -6], [-31, 0], [-28, 6], [-22, 8]], T.gold, { roundness: 3 });
  f.solid([[-39, -2], [-29, -2], [-29, 2], [-39, 2]], T.crimson, { roundness: 2 });
  f.ball(-40, 0, 2.8, 2.8, T.jade);
  const wave = Math.sin(t * 6) * 3;
  f.line([-43, 0], [-50, 2 + wave], '#d8506a', 2);
}

/** Storage pouch with a drawstring; `open` (0..1) releases light. */
export function drawPouch(buf, { x, y, scale = 1, t = 0, open = 0 }) {
  const f = frame(buf, { x, y, scale });
  if (open > 0) {
    for (let i = 0; i < 7; i += 1) {
      const a = -Math.PI / 2 + (i - 3) * 0.22 + Math.sin(t * 2 + i) * 0.04;
      f.line([Math.cos(a) * 8, -10 + Math.sin(a) * 4], [Math.cos(a) * (22 + 12 * open), -10 + Math.sin(a) * (22 + 12 * open)], '#fff0a8', 3, 0.35 * open);
    }
  }
  f.smooth([[-9, -14], [-4, -11], [0, -15], [4, -11], [9, -14], [6, -7], [-6, -7]], T.crimson, { roundness: 4 });
  f.smooth([[-6, -8], [6, -8], [15, 2], [15, 12], [8, 17], [-8, 17], [-15, 12], [-15, 2]], T.crimson);
  f.solid([[-8, -9], [8, -9], [8, -5], [-8, -5]], T.gold, { roundness: 2 });
  f.line([6, -6], [12, 2], T.gold.mid);
  f.ball(12.5 + Math.sin(t * 2.2), 4, 2, 2.6, T.jade);
  // Cloud-scroll embroidery
  for (let i = 0; i < 18; i += 1) {
    const a = i * 0.5;
    const r = 1 + i * 0.32;
    const [px, py] = f.at([-1 + Math.cos(a) * r, 6 + Math.sin(a) * r * 0.85]);
    buf.fillRect(Math.round(px), Math.round(py), 1, 1, T.gold.highlight, 0.6 + 0.4 * Math.sin(t * 4 - i * 0.6));
  }
}

/** Paper talisman with made-up brush strokes; `burn` (0..1) consumes it from the bottom. */
export function drawTalisman(buf, { x, y, scale = 1, t = 0, angle = 0, burn = 0 }) {
  const f = frame(buf, { x, y, scale, angle: angle + Math.sin(t * 2) * 0.04 });
  const bottom = 22 - 44 * Math.min(0.92, Math.max(0, burn));
  glow(buf, x, y, 16 * scale, '#ffd268', 0.05 + 0.02 * Math.sin(t * 5));
  f.solid([[-10, -22], [10, -22], [10, bottom], [-10, bottom]], T.paper, { roundness: 3, ambient: 0.35 });
  const red = '#c0283c';
  const stroke = (a, b, w = 1) => {
    if (a[1] >= bottom - 1) return;
    f.line(a, [b[0], Math.min(b[1], bottom - 1)], red, w);
  };
  stroke([-7, -19], [7, -19]);
  stroke([0, -19], [0, 16], 2);
  stroke([-6, -14], [6, -14], 2);
  stroke([6, -14], [6, -7]);
  stroke([6, -7], [-5, -4]);
  stroke([-7, -1], [7, 2], 2);
  stroke([7, 2], [-6, 7], 2);
  stroke([-6, 7], [6, 11], 2);
  stroke([-4, 18], [4, 18]);
  if (burn > 0) {
    for (let i = 0; i < 4; i += 1) {
      const [px, py] = f.at([-8 + i * 5.3, bottom - 1]);
      drawFlame(buf, px, py, 0.55 * scale, t, i * 2);
    }
  }
}

/** Faceted spirit stone; `kind` picks the element. */
export function drawSpiritStone(buf, { x, y, scale = 1, t = 0, kind = 'thuy' }) {
  const kinds = { kim: T.gold, moc: T.leaf, thuy: T.water, hoa: T.fire, tho: T.bronze };
  const c = kinds[kind];
  if (!c) throw new Error(`Unknown spirit stone "${kind}" (use ${Object.keys(kinds).join(', ')})`);
  const f = frame(buf, { x, y, scale });
  glow(buf, x, y, 16 * scale, c.mid, 0.07 + 0.02 * Math.sin(t * 3));
  f.solid([[-17, 12], [-12, -3], [-7, 1], [-5, 15], [-13, 16]], c, { roundness: 3 });
  f.solid([[17, 13], [13, 0], [8, 3], [5, 16], [13, 17]], c, { roundness: 3 });
  f.solid([[0, -20], [9, -9], [9, 12], [0, 18], [-9, 12], [-9, -9]], c, { roundness: 6 });
  f.solid([[0, -19], [-8, -9], [-3, -6]], { shadow: c.mid, mid: c.highlight, highlight: '#ffffff' }, { outlineHex: null });
  f.line([-3, -6], [-3, 15], c.highlight);
  f.line([9, -9], [-3, -6], c.highlight);
  f.line([-3, -6], [-9, -9], c.highlight);
  const twinkle = Math.sin(t * 4);
  if (twinkle > 0) {
    const k = Math.round(3 * twinkle);
    const [px, py] = f.at([5, -12]).map(Math.round);
    buf.fillRect(px - k, py, k * 2 + 1, 1, '#ffffff');
    buf.fillRect(px, py - k, 1, k * 2 + 1, '#ffffff');
  }
}

/** Jade slip that stores a technique; `active` (0..1) projects floating glyph marks. */
export function drawJadeSlip(buf, { x, y, scale = 1, t = 0, angle = 0, active = 0 }) {
  const f = frame(buf, { x, y, scale, angle });
  glow(buf, x, y, 15 * scale, '#a4f5bc', 0.05 + 0.05 * active);
  f.solid([[-9, -20], [9, -20], [9, 19], [-9, 19]], T.jade, { roundness: 5, ambient: 0.2 });
  f.solid([[-11, -23], [11, -23], [11, -18], [-11, -18]], T.gold, { roundness: 2 });
  f.solid([[-11, 17], [11, 17], [11, 22], [-11, 22]], T.gold, { roundness: 2 });
  for (let col = 0; col < 3; col += 1) {
    for (let row = 0; row < 7; row += 1) {
      const on = Math.sin(t * 5 - row * 0.7 + col) * 0.5 + 0.5;
      const [px, py] = f.at([4 - col * 5, -13 + row * 4.4]);
      buf.fillRect(Math.round(px), Math.round(py), Math.max(1, Math.round(2 * scale)), Math.max(1, Math.round(2.4 * scale)), '#eaffd0', 0.45 + 0.55 * on * Math.max(0.4, active));
    }
  }
  f.line([0, 22], [0, 26], T.crimson.highlight);
  f.line([0, 26], [Math.sin(t * 2.4) * 2, 34], T.crimson.highlight, 3);
  for (let i = 0; i < 10 * active; i += 1) {
    const k = cycle(t * 0.35 + i / 10);
    const [px, py] = f.at([((i * 37) % 44) - 22, 10 - k * 48]);
    buf.fillRect(Math.round(px), Math.round(py), 3, 1, '#c4ffd8', 1 - k);
    buf.fillRect(Math.round(px) + 1, Math.round(py) - 1, 1, 4, '#c4ffd8', 1 - k);
  }
}

/** A bodiless soul: a ball of light with two hollow eyes. `shatter` 0..1 breaks it apart. */
export function drawSoul(buf, { x, y, scale = 1, t = 0, look = 1, shatter = 0 }) {
  const s = scale * (1 - 0.35 * shatter);
  const left = 1 - shatter;
  glow(buf, x, y, 22 * s, '#6cf5a0', 0.09 * left);
  // Wisps trail behind and above
  for (let i = 0; i < 5; i += 1) {
    const k = cycle(t * 0.55 + i / 5);
    const px = x - look * (5 + i * 2) * s + Math.sin(t * 3 + i * 2.1) * 3 * s;
    buf.fillCircle(px, y - (6 + 20 * k) * s, (4.4 - 3.6 * k) * s, i % 2 ? '#4fd88c' : '#a8ffc8', 0.65 * (1 - k) * left);
  }
  if (shatter < 1) {
    const flame = (k) => [smoothClosedPath([
      [x - 10 * s * k, y + 2 * s], [x - 7 * s * k, y + 9 * s * k], [x, y + 11 * s * k], [x + 7 * s * k, y + 9 * s * k], [x + 10 * s * k, y + 2 * s],
      [x + 8 * s * k, y - 6 * s * k], [x + 2 * s * k, y - 12 * s * k], [x - look * (4 + Math.sin(t * 5) * 2) * s * k, y - 22 * s * k], [x - 5 * s * k, y - 11 * s * k], [x - 9 * s * k, y - 5 * s * k],
    ], 5)];
    drawSolid(buf, flame(1), { shadow: '#176b52', mid: '#3fc383', highlight: '#a4ffc4' }, { outlineHex: OUTLINE, ambient: 0.35 });
    drawSolid(buf, flame(0.62), { shadow: '#5fe09c', mid: '#b4ffd0', highlight: '#f4fff6' }, { ambient: 0.6 });
    const blink = cycle(t / 2.7) > 0.95 ? 0.25 : 1;
    for (const [dx, tilt] of [[-3.4, 1], [3.6, -1]]) {
      const [ex, ey] = [x + (dx + look * 1.6) * s, y - 0.5 * s];
      drawSolid(buf, [[[ex - 2.3 * s, ey - tilt * 1.1 * s - 0.4 * s], [ex + 2.3 * s, ey + tilt * 1.1 * s - 0.4 * s], [ex + 1.4 * s, ey + 2.6 * s * blink], [ex - 1.4 * s, ey + 2.6 * s * blink]]], { shadow: '#0c2b2a', mid: '#0c2b2a', highlight: '#0c2b2a' });
    }
  }
  for (let i = 0; shatter > 0 && i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.3;
    const d = (8 + (18 + (i % 4) * 7) * shatter) * scale;
    const size = Math.max(1, Math.round((3 - (i % 3)) * scale * left + 0.5));
    buf.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d - 8 * shatter * scale), size, size, i % 2 ? '#a8ffc8' : '#f4fff6', left);
  }
}

/** A bowl of medicine with steam rising from it. */
export function drawMedicineBowl(buf, { x, y, scale = 1, t = 0 }) {
  const f = frame(buf, { x, y, scale });
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 6; j += 1) {
      const k = cycle(t * 0.35 + i / 3 + j * 0.05);
      const [px, py] = f.at([(i - 1) * 7 + Math.sin(k * 7 + i * 2) * 2.5, -8 - k * 20]);
      buf.fillCircle(px, py, 1.6 * scale, '#e8fff0', 0.32 * (1 - k));
    }
  }
  f.solid([[-6, 11], [6, 11], [7, 15], [-7, 15]], T.bronze, { roundness: 2 });
  f.smooth([[-17, -5], [17, -5], [14, 6], [7, 12], [-7, 12], [-14, 6]], T.bronze);
  f.ball(0, -5, 17, 4.4, T.bronze, { roundness: 2 });
  f.ball(0, -5, 14, 3, { shadow: '#2c4a24', mid: '#4c7434', highlight: '#8cb858' });
  f.line([-9, -5], [-4 + Math.sin(t * 2), -5], '#c4e08c');
}

/** A folded letter; the ink lines stay unreadable on purpose. */
export function drawLetter(buf, { x, y, scale = 1, t = 0, angle = -0.12 }) {
  const f = frame(buf, { x, y: y + Math.sin(t * 1.6) * scale, scale, angle });
  f.solid([[-13, -16], [13, -16], [13, 16], [-13, 16]], T.paper, { roundness: 2, ambient: 0.4 });
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 7 - (i === 3 ? 3 : 0); j += 1) f.line([8 - i * 5, -11 + j * 3.4], [8 - i * 5 - (j % 2), -9.6 + j * 3.4], '#4a3a34', 1.4);
  }
  f.solid([[-11, 8], [-6, 8], [-6, 13], [-11, 13]], T.crimson, { roundness: 1 });
}

export const PROPS = Object.freeze({
  binh_nho: { label: 'Bình nhỏ', draw: drawBottle },
  lo_dan: { label: 'Lò luyện đan', draw: drawFurnace },
  dan_duoc: { label: 'Đan dược', draw: drawPills },
  phi_kiem: { label: 'Phi kiếm', draw: drawFlyingSword },
  tui_tru_vat: { label: 'Túi trữ vật', draw: drawPouch },
  phu_luc: { label: 'Phù lục', draw: drawTalisman },
  linh_thach: { label: 'Linh thạch', draw: drawSpiritStone },
  ngoc_gian: { label: 'Ngọc giản', draw: drawJadeSlip },
  nguyen_than: { label: 'Nguyên thần', draw: drawSoul },
  bat_thuoc: { label: 'Bát thuốc', draw: drawMedicineBowl },
  la_thu: { label: 'Lá thư', draw: drawLetter },
});

/** Draws a prop on its own layer first when `opacity` is below 1, so its outline fades with it. */
export function drawPropWithOpacity(buf, draw, { opacity = 1, ...options }) {
  if (opacity >= 1) return draw(buf, options);
  const layer = new PixelBuffer(buf.width, buf.height);
  draw(layer, options);
  return buf.compositeFrom(layer, 0, 0, Math.max(0, opacity));
}
