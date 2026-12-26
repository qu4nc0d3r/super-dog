/** A sect terrace by day: clear sky, jade karst peaks in mist, a hall, a blossom tree and sunlit stone. */
import { seededValue } from '../../core/random.mjs';
import { ditherFill } from '../pixel-buffer.mjs';
import { drawGroundShadow, drawSolid, limbPolygons, mixHex, smoothClosedPath } from '../shading.mjs';
import { drawGasCloud } from '../props.mjs';
import { cycle } from './tones.mjs';

const tone = (shadow, mid, highlight) => ({ shadow, mid, highlight });
const W = 180;
const LINE = '#2a3a6a';

function gradient(buf, y0, y1, stops, x0 = 0, w = W) {
  const n = 36;
  const at = (k) => { const q = Math.min(0.9999, Math.max(0, k)) * (stops.length - 1); const i = Math.floor(q); return mixHex(stops[i], stops[i + 1], q - i); };
  for (let y = y0; y < y1; y += 1) {
    const k = ((y - y0) / (y1 - y0)) * n;
    const i = Math.floor(k);
    ditherFill(buf, x0, y, w, 1, at(i / n), at((i + 1) / n), k - i);
  }
}

/** Leaves or blossom: rough puffs from dark to light, each layer smaller and nearer the sun. */
function foliage(buf, x, y, r, colors, seed, flat = 0.7) {
  colors.forEach((color, layer) => {
    const n = Math.round(r * r * 0.28 * (1 - layer * 0.2)) + 3;
    for (let k = 0; k < n; k += 1) {
      const a = seededValue(`${seed}${layer}a`, k) * Math.PI * 2;
      const d = Math.sqrt(seededValue(`${seed}${layer}d`, k)) * r * (1 - layer * 0.16);
      const px = Math.round(x + Math.cos(a) * d - layer * r * 0.07);
      const py = Math.round(y + Math.sin(a) * d * flat - layer * r * 0.11);
      if (layer >= colors.length - 1) buf.fillRect(px, py, 2, 1, color);
      else { buf.fillRect(px - 1, py, 3, 1, color); buf.fillRect(px, py - 1, 1 + (k % 2), 3, color); }
    }
  });
}

/** One karst peak, lit from the left, with trees on its ledges. */
function karst(buf, x, top, base, half, c, seed) {
  const pts = [];
  const n = 7;
  for (let i = 0; i <= n; i += 1) pts.push([x - half * (0.28 + 0.72 * (i / n) ** 0.7) + (seededValue(`${seed}l`, i) - 0.5) * half * 0.3, top + (base - top) * (i / n)]);
  for (let i = n; i >= 0; i -= 1) pts.push([x + half * (0.28 + 0.72 * (i / n) ** 0.7) + (seededValue(`${seed}r`, i) - 0.5) * half * 0.3, top + (base - top) * (i / n)]);
  drawSolid(buf, [pts], { ...tone(mixHex(c[0], c[1], 0.45), c[1], c[2]), deep: c[0] }, { roundness: half * 0.6, dither: 0.03 });
  for (let i = 0; i < 6; i += 1) {
    const px = x + (seededValue(`${seed}c`, i) - 0.5) * half;
    const py = top + 10 + seededValue(`${seed}d`, i) * (base - top) * 0.7;
    buf.drawLine(px, py, px + 1, py + 9 + 8 * seededValue(`${seed}e`, i), c[0], 1, 0.7);
  }
  // Pines on the top and on ledges
  for (let i = 0; i < 6; i += 1) {
    const k = i / 6;
    const px = x + (i === 0 ? 0 : (i % 2 ? 1 : -1) * half * (0.2 + 0.7 * k));
    foliage(buf, px, top + (base - top) * k * 0.72, half * (i === 0 ? 0.42 : 0.34), c.slice(3), `${seed}t${i}`, 0.55);
  }
}

function mist(buf, y, h, color, k) {
  for (let i = 0; i < h; i += 1) ditherFill(buf, 0, y + i, W, 1, null, color, k * Math.sin(((i + 0.5) / h) * Math.PI));
}

function hall(buf, x, y) {
  const red = tone('#b03a4a', '#e8604e', '#ffa070');
  const roofTone = tone('#157a8c', '#2cb4b0', '#9af4dc');
  const o = { outlineHex: LINE };
  const box = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
  const roof = (cy, half, h) => {
    drawSolid(buf, [smoothClosedPath([[x - half - 5, cy - 5], [x - half + 3, cy - 2], [x - half * 0.5, cy - h], [x, cy - h - 2], [x + half * 0.5, cy - h], [x + half - 3, cy - 2], [x + half + 5, cy - 5], [x + half - 1, cy + 2], [x, cy + 1], [x - half + 1, cy + 2]], 4)], roofTone, { ...o, roundness: 4 });
    buf.drawLine(x - half + 2, cy + 1, x + half - 2, cy + 1, '#ffd45e');
  };
  drawSolid(buf, box(x - 24, y - 20, x + 24, y), red, { ...o, roundness: 3 });
  for (const dx of [-18, -9, 0, 9, 18]) buf.fillRect(x + dx - 2, y - 15, 5, 12, dx === 0 ? '#8a2a48' : '#ffe9a0');
  roof(y - 20, 30, 11);
  drawSolid(buf, box(x - 13, y - 42, x + 13, y - 32), red, { ...o, roundness: 3 });
  for (const dx of [-8, 0, 8]) buf.fillRect(x + dx - 1, y - 39, 3, 6, '#ffe9a0');
  roof(y - 42, 19, 10);
  buf.fillRect(x, y - 58, 1, 5, '#ffd45e');
}

function crane(buf, x, y, t, phase) {
  const f = Math.sin(t * 5 + phase) * 3.5;
  const [px, py] = [Math.round(x), Math.round(y)];
  buf.drawLine(px, py, px + 6, py - f, '#ffffff', 2);
  buf.drawLine(px, py, px - 5, py - f, '#e4f0fa', 2);
  buf.drawLine(px + 4, py + 1, px - 5, py, '#ffffff', 1);
  buf.fillRect(px + 6, py - Math.round(f), 2, 1, '#3a4a78');
  buf.fillRect(px - 6, py - Math.round(f), 2, 1, '#3a4a78');
  buf.fillRect(px - 6, py, 1, 1, '#e8604e');
}

export function drawTerrace(buf, { t, seed }) {
  gradient(buf, 0, 200, ['#2c84dc', '#4aaaf0', '#7ccef8', '#b0e8fc', '#dcf8f8', '#fff6e0', '#fff6e0']);
  for (let r = 9; r > 0; r -= 1) buf.fillCircle(34, 76, 9 + r * 5, '#fff4c4', 0.055);
  buf.fillCircle(34, 76, 10, '#fffdf0');
  const cloud = tone('#a8d0f4', '#eef8ff', '#ffffff');
  for (let i = 0; i < 4; i += 1) drawGasCloud(buf, { x: 215 - cycle(t * 0.008 + i / 4 + 0.1) * 250, y: 60 + (i % 2) * 24, radius: 10 + (i % 3) * 3, t, phase: i, tone: cloud, density: 1 });
  const haze = ['#a4d4ec', '#b8e0f0', '#d0eef6', '#a0d8d4', '#b4e4dc', '#d0f4e8'];
  karst(buf, 48, 104, 190, 13, haze, 'f');
  karst(buf, 134, 92, 190, 15, haze, 'g');
  const far = ['#74b4d4', '#92ccdc', '#bce8ec', '#5cb8a8', '#80d0b8', '#b4f0d4'];
  karst(buf, 70, 94, 190, 14, far, 'a');
  karst(buf, 104, 80, 190, 16, far, 'b');
  karst(buf, 172, 92, 190, 18, far, 'c');
  for (let i = 0; i < 26; i += 1) buf.fillRect(0, 146 + i, W, 1, '#f4fcfa', 0.62 * Math.sin((i / 26) * Math.PI));
  for (let i = 0; i < 3; i += 1) crane(buf, 200 - cycle(t * 0.045 + i * 0.09 + 0.25) * 240, 104 + i * 9 + Math.sin(t + i) * 2, t, i * 1.3);
  const near = ['#3c86a8', '#5cb0bc', '#a0e4d8', '#1f7f6c', '#3cb488', '#a4f0b0'];
  karst(buf, 16, 108, 200, 20, near, 'd');
  for (let y = 126; y < 186; y += 1) for (let k = 0; k < 4; k += 1) buf.fillRect(20 + k, y, 1, 1, cycle(y / 14 - t * 1.6 + k * 0.37) < 0.45 ? '#ffffff' : '#a8e8ff', 0.95);
  for (let i = 0; i < 6; i += 1) drawGasCloud(buf, { x: 210 - cycle(t * 0.014 + i / 6) * 240, y: 178 + (i % 2) * 6, radius: 11 + (i % 3) * 2, t, phase: i + 5, tone: cloud, density: 1 });
  hall(buf, 128, 187);
  foliage(buf, 88, 183, 9, near.slice(3), 'h1', 0.6);
  foliage(buf, 168, 183, 11, near.slice(3), 'h2', 0.6);
  // Sun shafts
  for (const [x, w] of [[62, 10], [92, 6], [118, 14]]) for (let y = 60; y < 196; y += 1) buf.fillRect(Math.round(x + (y - 60) * 0.5), y, w, 1, '#fff8d8', 0.1 * (1 - (y - 60) / 150) * (0.8 + 0.2 * Math.sin(t * 0.8 + x)));
  // Sunlit terrace
  gradient(buf, 194, 320, ['#fff2d4', '#f6e2c8', '#e4d2cc', '#c4bcd4', '#8c94c8', '#5c6cb0']);
  for (const [y, a] of [[202, 0.35], [212, 0.45], [225, 0.5], [242, 0.5], [264, 0.5], [292, 0.5]]) buf.drawLine(0, y, 179, y, '#b49c98', 1, a);
  for (let x = -260; x <= 440; x += 28) buf.drawLine(90 + (x - 90) * 0.42, 195, x, 319, '#b49c98', 1, 0.35);
  // Jade balustrade behind the walkway
  const jade = tone('#6cb4b4', '#c0ece0', '#ffffff');
  drawSolid(buf, [[[-2, 185], [182, 185], [182, 188], [-2, 188]]], jade, { outlineHex: LINE, roundness: 2 });
  for (let x = 6; x < 182; x += 24) {
    drawSolid(buf, [[[x - 2.5, 181], [x + 2.5, 181], [x + 2.5, 197], [x - 2.5, 197]]], jade, { outlineHex: LINE, roundness: 2 });
    buf.fillRect(x - 1, 178, 3, 2, '#ffd45e');
    if (x < 170) for (let k = 7; k < 22; k += 5) buf.fillRect(x + k - 1, 189, 1, 6, '#8cccc8');
  }
  drawSolid(buf, [[[-2, 195], [182, 195], [182, 198], [-2, 198]]], jade, { outlineHex: null, roundness: 2 });
  // Bronze incense burner with a thread of smoke
  const o = { outlineHex: LINE };
  const bronze = tone('#a8642c', '#e8a848', '#fff0a0');
  drawGroundShadow(buf, 162, 206, 13, 2.6, '#4a4478');
  for (const d of [-6, 6]) drawSolid(buf, limbPolygons([[162 + d * 0.8, 198], [162 + d, 205]], 3.5, 2.2), bronze, o);
  drawSolid(buf, [smoothClosedPath([[152, 189], [172, 189], [170, 198], [162, 201], [154, 198]], 4)], bronze, { ...o, roundness: 5 });
  drawSolid(buf, [[[150, 187], [174, 187], [174, 190], [150, 190]]], bronze, { ...o, roundness: 2 });
  for (const d of [-9, 9]) drawSolid(buf, [[[162 + d - 1.5, 181], [162 + d + 1.5, 181], [162 + d + 1.5, 187], [162 + d - 1.5, 187]]], bronze, { ...o, roundness: 2 });
  for (let i = 0; i < 26; i += 1) { const k = cycle(i / 26 + t * 0.12); buf.fillRect(Math.round(162 + Math.sin(k * 9 - t * 1.4) * (1 + k * 6)), Math.round(185 - k * 46), 2, 2, '#ffffff', 0.55 * (1 - k)); }
  // Blossom branch framing the top right corner
  const bark = tone('#5a3a4a', '#8a5c5c', '#c89080');
  const sway = Math.sin(t * 1.1) * 1.2;
  drawSolid(buf, limbPolygons([[186, 122], [166, 104 + sway * 0.3], [150, 98 + sway * 0.6], [134, 100 + sway]], 7, 1.5), bark, { outlineHex: LINE });
  drawSolid(buf, limbPolygons([[170, 106], [160, 90 + sway * 0.6], [152, 80 + sway]], 3.5, 1.2), bark, { outlineHex: LINE });
  const pink = ['#c04c88', '#ec7cac', '#ffaccc', '#ffd0e0', '#fff4f8'];
  [[178, 96, 15], [164, 87, 12], [151, 79, 9], [167, 107, 10], [150, 97, 9], [136, 100, 7], [177, 116, 11]].forEach(([x, y, r], i) => foliage(buf, x, y + sway, r, pink, `bl${i}`));
  for (let i = 0; i < 14; i += 1) {
    const k = cycle(t * 0.09 + seededValue(`${seed}:pk`, i));
    const x = 180 - k * 150 - 30 * seededValue(`${seed}:px`, i) + Math.sin(t * 2 + i) * 4;
    buf.fillRect(Math.round(x), Math.round(92 + k * 130 + 12 * seededValue(`${seed}:py`, i)), 2, i % 2 ? 1 : 2, i % 3 ? '#ff9cc0' : '#fff0f4', 0.95);
  }
  // Darker sky behind the HUD
  for (let y = 0; y < 40; y += 1) buf.fillRect(0, y, W, 1, '#1c4aa0', 0.5 * (1 - y / 40));
}
