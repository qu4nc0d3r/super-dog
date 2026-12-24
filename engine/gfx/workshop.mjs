/**
 * Shared workshop set for the DIY / tool-tip episodes: garage backdrop, tape measure, pencil,
 * and a tiny 3x5 pixel font for numbers printed on objects.
 * Pure functions of their arguments: no Math.random(), no cross-frame state.
 */

import { seededValue } from '../core/random.mjs';
import { drawSolid, ellipsePoints } from './shading.mjs';

export const tone = (shadow, mid, highlight) => Object.freeze({ shadow, mid, highlight });

export const STEEL = tone('#4a5f7a', '#9eb6cf', '#eef6ff');
export const WOOD = tone('#5a3324', '#a5673c', '#dea468');
export const CASE = tone('#b4530f', '#f59a1f', '#ffd76a');
export const RUBBER = tone('#141a24', '#2f3a4c', '#5f7088');
export const BLADE = tone('#b89416', '#f7d93c', '#fff6a8');
export const RED = tone('#8c1c2c', '#e0364a', '#ff9a94');
export const PAPER = tone('#9aa6cc', '#e4eaf8', '#ffffff');

export const CROSS = ['RR.....RR', 'RRR...RRR', '.RRR.RRR.', '..RRRRR..', '...RRR...', '..RRRRR..', '.RRR.RRR.', 'RRR...RRR', 'RR.....RR'];
export const TICK = ['.......GG', '......GGG', '.....GGG.', 'GG..GGG..', 'GGGGGG...', '.GGGG....', '..GG.....'];

const GLYPHS = {
  0: ['###', '#.#', '#.#', '#.#', '###'],
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'],
  4: ['#.#', '#.#', '###', '..#', '..#'],
  5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'],
  7: ['###', '..#', '.#.', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
  c: ['...', '###', '#..', '#..', '###'],
  m: ['.....', '#####', '#.#.#', '#.#.#', '#.#.#'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '=': ['...', '###', '...', '###', '...'],
  '%': ['#.#', '..#', '.#.', '#..', '#.#'],
  '?': ['###', '..#', '.##', '...', '.#.'],
  ' ': ['..', '..', '..', '..', '..'],
};

/** Width in pixels of `text` drawn by `drawPixelText`. */
export function pixelTextWidth(text, scale = 1) {
  return ([...text].reduce((sum, ch) => sum + GLYPHS[ch][0].length + 1, 0) - 1) * scale;
}

/** Draws numbers printed on an object (dialogue and labels still belong to the UI layer). */
export function drawPixelText(buf, text, x, y, scale, color) {
  let cx = Math.round(x);
  for (const ch of text) {
    GLYPHS[ch].forEach((row, r) => {
      [...row].forEach((v, c) => {
        if (v === '#') buf.fillRect(cx + c * scale, Math.round(y) + r * scale, scale, scale, color);
      });
    });
    cx += (GLYPHS[ch][0].length + 1) * scale;
  }
}

export function drawVignette(gfx) {
  gfx.ditherFill(0, 0, 180, 24, null, '#0a0f18e0', 0.85);
  gfx.ditherFill(0, 24, 180, 18, null, '#0a0f18cc', 0.5);
  gfx.ditherFill(0, 262, 180, 58, null, '#0a0f18e0', 0.8);
}

/** Garage wall with hanging tools, a lamp glow and a plank floor. Floor line sits at y = 196. */
export function drawWorkshop(buf, gfx, p, t, seed, { tools = true } = {}) {
  for (let y = 0; y < 196; y += 14) gfx.ditherFill(0, y, 180, 14, '#1b2f47', '#4b6d83', 0.1 + y / 260);
  for (let y = 4; y < 196; y += 12) {
    buf.drawLine(0, y, 179, y, '#14243a', 1, 0.7);
    for (let x = (y / 12) % 2 < 1 ? 0 : 14; x < 180; x += 28) {
      buf.drawLine(x, y, x, y + 11, '#14243a', 1, 0.6);
      if (seededValue(`${seed}:brick`, x * 7 + y) > 0.55) buf.drawLine(x + 3, y + 2, x + 12, y + 2, '#a8cbd6', 1, 0.3);
    }
  }
  if (tools) {
    gfx.solid([[[4, 60], [66, 60], [66, 64], [4, 64]]], WOOD, { outlineHex: p.outline, roundness: 2 });
    // Hammer, screwdriver, spanner on the rail
    gfx.solid([[[14, 64], [18, 64], [18, 92], [14, 92]]], WOOD, { outlineHex: p.outline });
    gfx.solid([[[7, 88], [25, 88], [25, 96], [7, 96]]], STEEL, { outlineHex: p.outline });
    gfx.solid([[[34, 64], [40, 64], [40, 78], [34, 78]]], RED, { outlineHex: p.outline });
    gfx.solid([[[36, 78], [38, 78], [38, 97], [36, 97]]], STEEL, { outlineHex: p.outline });
    gfx.solid([[[53, 64], [57, 64], [57, 88], [53, 88]], ellipsePoints(55, 91, 5, 5)], STEEL, { outlineHex: p.outline });
    buf.fillRect(54, 91, 3, 6, '#1b2f47');
  }
  gfx.ditherFill(0, 196, 180, 124, '#3a2a2c', '#5b4038', 0.45);
  for (let y = 200; y < 320; y += 12) buf.drawLine(0, y, 179, y, '#231a20', 1, 0.8);
  for (const f of gfx.flakes({ seed: `${seed}:dust`, t, bounds: { x: 0, y: 56, w: 180, h: 140 }, count: 18, vy: -4, driftAmp: 5 })) {
    buf.blendPixel(Math.round(f.x), Math.round(f.y), '#ffe9b8', 0.55);
  }
}

/** Horizontal tape blade from `x0` to `x1` with graduation marks counted from `zero`. */
export function drawBlade(buf, p, x0, x1, y, h, zero = x0) {
  const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0];
  if (b - a < 2) return;
  drawSolid(buf, [[[a, y], [b, y], [b, y + h], [a, y + h]]], BLADE, { outlineHex: p.outline, roundness: 2 });
  const dir = x1 >= x0 ? 1 : -1;
  for (let i = 1; ; i += 1) {
    const x = Math.round(zero + dir * i * 4);
    if (x <= a + 1 || x >= b - 1) break;
    buf.drawLine(x, y + 1, x, y + (i % 5 === 0 ? h * 0.75 : h * 0.4), i % 5 === 0 ? '#c02030' : '#3a2c10');
  }
}

/**
 * Tape measure seen from the side. `x` is the back edge (the side pushed against a wall), `y` the
 * base, `dir` the way the blade comes out, `out` the visible blade length.
 */
export function drawTapeMeasure(buf, p, { x, y, w, dir = -1, out = 0, label = null, labelGlow = 0, bladeH = Math.max(4, Math.round(w * 0.1)) }) {
  const h = w * 0.86;
  const at = (u, v) => [x + dir * u * w, y - v * h];
  const mouth = x + dir * w;
  if (out > 0) {
    drawBlade(buf, p, mouth + dir * out, mouth, y - bladeH - 1, bladeH);
    const tip = mouth + dir * out;
    drawSolid(buf, [[[tip, y - bladeH - 2], [tip - dir * 2, y - bladeH - 2], [tip - dir * 2, y + 3], [tip, y + 3]]], STEEL, { outlineHex: p.outline });
  }
  drawSolid(buf, [[at(0, 0), at(1, 0), at(1, 0.34), at(0.94, 0.62), at(0.72, 0.92), at(0.6, 1), at(0.14, 1), at(0, 0.86)]], RUBBER, { outlineHex: p.outline, roundness: w * 0.12 });
  drawSolid(buf, [[at(0.07, 0.3), at(0.92, 0.3), at(0.86, 0.6), at(0.67, 0.86), at(0.56, 0.92), at(0.18, 0.92), at(0.07, 0.82)]], CASE, { outlineHex: p.outline, roundness: w * 0.14 });
  const [cx, cy] = at(0.43, 0.6);
  drawSolid(buf, [ellipsePoints(cx, cy, w * 0.2, w * 0.2)], RUBBER, { outlineHex: p.outline });
  drawSolid(buf, [ellipsePoints(cx, cy, w * 0.11, w * 0.11)], STEEL, { outlineHex: p.outline });
  // Lock button on the front slope
  drawSolid(buf, [[at(0.76, 0.9), at(0.94, 0.66), at(1.02, 0.72), at(0.84, 0.98)]], RED, { outlineHex: p.outline });
  if (label) {
    const s = Math.max(1, Math.round(w / 34));
    const tw = pixelTextWidth(label, s);
    const [mx, my] = at(0.5, 0.15);
    const bx = Math.round(mx - tw / 2);
    const by = Math.round(my - 2.5 * s);
    buf.fillRect(bx - s * 2, by - s, tw + s * 4, 7 * s, labelGlow > 0.5 ? '#fff6a8' : '#e4eaf8');
    drawPixelText(buf, label, bx, by, s, '#a01828');
  }
}

/** Pencil whose point is at (x, y); (dx, dy) is the direction toward the eraser. */
export function drawPencil(buf, p, x, y, dx, dy, len = 44, r = 3) {
  const n = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / n, dy / n];
  const q = (d, s) => [x + ux * d - uy * s, y + uy * d + ux * s];
  drawSolid(buf, [[q(8, -r), q(len, -r), q(len, r), q(8, r)]], CASE, { outlineHex: p.outline });
  drawSolid(buf, [[q(0, 0), q(9, -r), q(9, r)]], tone('#c08a5a', '#f0c898', '#fff0d0'), { outlineHex: p.outline });
  drawSolid(buf, [[q(len, -r), q(len + 6, -r), q(len + 6, r), q(len, r)]], RED, { outlineHex: p.outline });
  buf.fillRect(Math.round(x + ux * 1.5) - 1, Math.round(y + uy * 1.5) - 1, 2, 2, '#241a20');
}
