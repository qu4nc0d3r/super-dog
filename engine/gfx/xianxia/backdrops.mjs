/**
 * Six 180x320 places. The floor starts near y 194, so a person at y 213 stands on it, and the
 * area behind the top HUD and the dialogue box is darkened.
 */

import { seededValue } from '../../core/random.mjs';
import { ditherFill } from '../pixel-buffer.mjs';
import { sampleFloatingFlakes, drawRadarPulse } from '../particles.mjs';
import { drawGasCloud } from '../props.mjs';
import { drawSolid, ellipsePoints, limbPolygons, smoothClosedPath } from '../shading.mjs';
import { drawSpiritStone } from './props.mjs';
import { drawTerrace } from './terrace.mjs';
import { OUTLINE, T, cycle, tone } from './tones.mjs';

const O = { outlineHex: OUTLINE };
const W = 180;

export function drawVignette(buf) {
  ditherFill(buf, 0, 0, W, 26, null, '#070817e0', 0.8);
  ditherFill(buf, 0, 26, W, 18, null, '#070817cc', 0.5);
  ditherFill(buf, 0, 262, W, 58, null, '#070817e0', 0.8);
}

function sky(buf, top, bottom, { t = 0, seed = '', stars = 0, height = 220 } = {}) {
  for (let y = 0; y < height; y += 8) ditherFill(buf, 0, y, W, 8, top, bottom, y / height);
  for (let i = 0; i < stars; i += 1) {
    const x = Math.floor(seededValue(`${seed}:star`, i * 2) * W);
    const y = Math.floor(seededValue(`${seed}:star`, i * 2 + 1) * 130);
    buf.blendPixel(x, y, '#fff6d8', 0.45 + 0.45 * Math.sin(t * 2 + i * 1.7));
  }
}

function peaks(buf, { base, height, a, b, rim = '#d8e8ff', step, shift = 0, mist = null }) {
  for (let x = 0; x < W; x += 1) {
    const u = (x + shift) / step;
    const h = Math.abs(Math.sin(u)) ** 0.7 * 0.7 + Math.abs(Math.sin(u * 2.3 + 1)) * 0.3;
    const top = Math.round(base - height * h);
    ditherFill(buf, x, top, 1, base - top, a, b, 0.35 + 0.3 * Math.sin(x * 0.4));
    buf.setPixel(x, top, rim, 0.55);
  }
  if (mist) {
    ditherFill(buf, 0, base - 22, W, 10, null, mist, 0.25);
    ditherFill(buf, 0, base - 12, W, 12, null, mist, 0.6);
  }
}

function clouds(buf, { y, t, speed, count, radius, toneSet, rows = 2, shift = 0 }) {
  for (let i = 0; i < count; i += 1) {
    const x = 210 - cycle(t * speed + i / count + shift) * 240;
    drawGasCloud(buf, { x, y: y + (i % rows) * radius * 0.7, radius: radius * (0.85 + 0.3 * seededValue('cloud', i)), t, phase: i, tone: toneSet, density: 0.97 });
  }
}

function flakes(buf, options, paint) {
  for (const f of sampleFloatingFlakes(options)) paint(Math.round(f.x), Math.round(f.y), f);
}

/** Upturned roof; `y` is the eave line. */
function roof(buf, x, y, half, toneSet, h = 9) {
  drawSolid(buf, [smoothClosedPath([[x - half - 5, y - 5], [x - half + 3, y - 2], [x - half * 0.5, y - h], [x, y - h - 2], [x + half * 0.5, y - h], [x + half - 3, y - 2], [x + half + 5, y - 5], [x + half - 1, y + 2], [x, y + 1], [x - half + 1, y + 2]], 4)], toneSet, { ...O, roundness: 4 });
  for (let dx = -half + 5; dx < half - 2; dx += 5) buf.drawLine(x + dx, y, x + dx * 0.6, y - h + 2, toneSet.shadow, 1, 0.7);
}

function pavilion(buf, x, y, s = 1) {
  drawSolid(buf, [[[x - 14 * s, y - 15 * s], [x + 14 * s, y - 15 * s], [x + 14 * s, y], [x - 14 * s, y]]], T.crimson, { ...O, roundness: 3 });
  for (const dx of [-7, 0, 7]) buf.fillRect(Math.round(x + dx * s - 1), Math.round(y - 11 * s), 3, Math.round(8 * s), '#ffd37a');
  roof(buf, x, y - 16 * s, 19 * s, T.teal, 8 * s);
  drawSolid(buf, [[[x - 8 * s, y - 33 * s], [x + 8 * s, y - 33 * s], [x + 8 * s, y - 25 * s], [x - 8 * s, y - 25 * s]]], T.crimson, { ...O, roundness: 2 });
  roof(buf, x, y - 34 * s, 12 * s, T.teal, 8 * s);
}

function crane(buf, x, y, t, phase) {
  const flap = Math.sin(t * 5 + phase) * 4;
  const px = Math.round(x);
  const py = Math.round(y);
  buf.drawLine(px, py, px - 6, py - flap, '#ffffff', 2);
  buf.drawLine(px, py, px + 6, py - flap, '#ffffff', 2);
  buf.drawLine(px - 3, py + 1, px + 5, py - 1, '#dfe8f4', 2);
  buf.drawLine(px - 7, py - Math.round(flap), px - 6, py - Math.round(flap), '#1d1838');
  buf.drawLine(px + 6, py - Math.round(flap), px + 7, py - Math.round(flap), '#1d1838');
  buf.fillRect(px + 7, py - 1, 1, 1, '#d8506a');
}

function sectGate(buf, { t, seed }) {
  sky(buf, '#2a6a9c', '#f2d6b8', { t, seed });
  drawSolid(buf, [ellipsePoints(70, 78, 13, 13)], tone('#f7c478', '#ffe6a8', '#fffdf0'), { ambient: 0.8 });
  peaks(buf, { base: 172, height: 104, a: '#5a86ac', b: '#7ea6c4', step: 29, shift: 14, mist: '#e8dccc' });
  pavilion(buf, 24, 128, 0.7);
  pavilion(buf, 157, 116, 0.75);
  peaks(buf, { base: 194, height: 60, a: '#2f6a6a', b: '#478a80', rim: '#a8e0c8', step: 17, shift: 38, mist: '#d8e6dc' });
  clouds(buf, { y: 160, t, speed: 0.012, count: 5, radius: 13, toneSet: tone('#b8c4d8', '#eef0f0', '#ffffff') });
  for (let i = 0; i < 3; i += 1) crane(buf, 200 - cycle(t * 0.05 + i * 0.12) * 230, 82 + i * 9, t, i);
  // Paved court and stairs up to the gate
  ditherFill(buf, 0, 194, W, 126, '#7a8496', '#9aa4b0', 0.45);
  for (let y = 200; y < 320; y += 13) buf.drawLine(0, y, 179, y, '#566074', 1, 0.8);
  for (let x = -80; x < 260; x += 26) buf.drawLine(x, 319, 90 + (x - 90) * 0.5, 195, '#566074', 1, 0.5);
  for (let i = 0; i < 6; i += 1) {
    const half = 32 + i * 3;
    buf.fillRect(90 - half, 178 + i * 3, half * 2, 3, i % 2 ? '#a8b2c0' : '#c6ced8');
    buf.fillRect(90 - half, 180 + i * 3, half * 2, 1, '#6c768a');
  }
  // Paifang
  for (const [x, w, top] of [[34, 7, 128], [62, 9, 110], [118, 9, 110], [146, 7, 128]]) {
    drawSolid(buf, [[[x - w / 2, top], [x + w / 2, top], [x + w / 2, 194], [x - w / 2, 194]]], T.crimson, { ...O, roundness: 4 });
    drawSolid(buf, [[[x - w / 2 - 3, 187], [x + w / 2 + 3, 187], [x + w / 2 + 4, 197], [x - w / 2 - 4, 197]]], T.stone, { ...O, roundness: 3 });
  }
  for (const [x0, x1, y] of [[30, 66, 136], [56, 124, 122], [114, 150, 136]]) {
    drawSolid(buf, [[[x0, y - 4], [x1, y - 4], [x1, y + 4], [x0, y + 4]]], T.wood, { ...O, roundness: 3 });
    for (let x = x0 + 5; x < x1 - 2; x += 8) buf.fillRect(x, y - 1, 3, 2, T.gold.mid);
  }
  roof(buf, 45, 128, 22, T.teal, 10);
  roof(buf, 135, 128, 22, T.teal, 10);
  roof(buf, 90, 106, 38, T.teal, 14);
  // Name board with brush-like marks, not real lettering
  drawSolid(buf, [[[74, 109], [106, 109], [106, 121], [74, 121]]], T.gold, { ...O, roundness: 2 });
  buf.fillRect(76, 111, 29, 9, '#17303a');
  for (const x of [80, 89, 98]) {
    buf.fillRect(x - 2, 113, 6, 1, '#fff0a8');
    buf.fillRect(x, 112, 1, 7, '#fff0a8');
    buf.fillRect(x - 1, 116, 5, 1, '#fff0a8');
  }
  for (const x of [48, 132]) lantern(buf, x, 148, t, x);
  flakes(buf, { seed: `${seed}:petal`, t, bounds: { x: 0, y: 50, w: W, h: 170 }, count: 16, vy: 11, driftAmp: 9 }, (x, y) => buf.fillRect(x, y, 2, 1, '#ff9ec0', 0.9));
}

function lantern(buf, x, y, t, phase) {
  const sway = Math.sin(t * 1.8 + phase) * 1.5;
  for (let r = 3; r > 0; r -= 1) buf.fillCircle(x + sway, y, 5 + r * 4, '#ff9a4a', 0.07);
  buf.drawLine(x, y - 11, x + sway, y - 6, '#2a1a24');
  drawSolid(buf, [ellipsePoints(x + sway, y, 6, 6.5)], T.fire, { ...O, ambient: 0.35 });
  buf.fillRect(Math.round(x + sway) - 3, y - 7, 6, 2, T.gold.mid);
  buf.fillRect(Math.round(x + sway) - 3, y + 5, 6, 2, T.gold.mid);
  buf.drawLine(x + sway, y + 7, x + sway * 1.6, y + 11, T.gold.mid);
}

function caveDwelling(buf, { t, seed }) {
  sky(buf, '#182440', '#3a4a68', { height: 200 });
  const rock = tone('#1a2440', '#2e3c5e', '#546890');
  for (let i = 0; i < 26; i += 1) {
    const x = seededValue('rockx', i) * W;
    const y = 60 + seededValue('rocky', i) * 130;
    drawSolid(buf, [smoothClosedPath([[x - 15, y + 6], [x - 9, y - 8], [x + 6, y - 9], [x + 15, y + 3], [x + 5, y + 10]], 4)], tone('#1c2744', '#2c3a5a', '#3e4e74'), {});
  }
  // Round moon door onto the night outside
  for (let r = 4; r > 0; r -= 1) buf.fillCircle(126, 128, 33 + r * 5, '#9fd8ff', 0.05);
  drawSolid(buf, [ellipsePoints(126, 130, 37, 37)], T.stone, { ...O, roundness: 6 });
  for (let dy = -30; dy <= 30; dy += 1) {
    const half = Math.floor(Math.sqrt(900 - dy * dy));
    ditherFill(buf, 126 - half, 130 + dy, half * 2, 1, '#1a3a6c', '#6a9cc8', (dy + 30) / 60);
  }
  buf.fillCircle(136, 115, 8, '#fff6d8');
  buf.fillCircle(133, 113, 8, '#3a6498');
  for (let dx = -28; dx <= 28; dx += 1) {
    const depth = Math.floor(Math.sqrt(900 - dx * dx));
    const top = Math.round(12 - Math.abs(Math.sin(dx * 0.13 + 1)) * 17);
    if (depth > top) buf.fillRect(126 + dx, 130 + top, 1, depth - top, '#1c3a5c');
  }
  // Shelf with jade slips and gourds
  for (const y of [118, 142]) {
    drawSolid(buf, [[[14, y], [68, y], [68, y + 4], [14, y + 4]]], T.wood, { ...O, roundness: 2 });
    for (let i = 0; i < 6; i += 1) {
      const c = [T.jade, T.paper, T.crimson, T.jade, T.lilac, T.paper][(i + (y > 120 ? 2 : 0)) % 6];
      const h = 9 + ((i * 5) % 6);
      drawSolid(buf, [[[18 + i * 8, y - h], [23 + i * 8, y - h], [23 + i * 8, y - 1], [18 + i * 8, y - 1]]], c, { ...O, roundness: 2 });
    }
  }
  for (let i = 0; i < 15; i += 1) {
    const x = i * 13;
    const h = 46 + seededValue('stalactite', i) * 26;
    drawSolid(buf, [[[x - 8, -4], [x + 8, -4], [x + 1, h]]], rock, O);
  }
  ditherFill(buf, 0, 192, W, 128, '#2c3850', '#46546e', 0.45);
  for (let i = 0; i < 8; i += 1) drawSolid(buf, [ellipsePoints(12 + i * 23, 197 + (i % 2) * 4, 14, 3.5)], tone('#2a3650', '#475672', '#6a7c98'), {});
  for (let y = 210; y < 320; y += 14) buf.drawLine(0, y, 179, y, '#1e283c', 1, 0.6);
  for (const [x, y, s, kind] of [[12, 188, 0.9, 'thuy'], [168, 186, 1, 'moc'], [156, 196, 0.6, 'thuy']]) drawSpiritStone(buf, { x, y, scale: s, t: t + x, kind });
  drawSolid(buf, [ellipsePoints(80, 212, 38, 6)], T.leather, { ...O, roundness: 5 });
  drawSolid(buf, [ellipsePoints(80, 211, 27, 3.6)], T.paper, { roundness: 3 });
  flakes(buf, { seed: `${seed}:mote`, t, bounds: { x: 6, y: 80, w: 168, h: 120 }, count: 18, vy: -7, driftAmp: 8 }, (x, y, f) => buf.fillRect(x, y, 1, 2, '#bff0ff', 0.4 + 0.4 * Math.sin(t * 3 + f.x)));
}

function bambooNight(buf, { t, seed }) {
  sky(buf, '#0d1638', '#1f5468', { t, seed, stars: 46 });
  drawRadarPulse(buf, 118, 82, 44, cycle(t * 0.3), '#f7e7b0');
  drawSolid(buf, [ellipsePoints(118, 82, 21, 21)], T.moon, { ambient: 0.55 });
  for (const [x, y, r] of [[111, 77, 3], [124, 88, 4], [120, 72, 2]]) buf.fillCircle(x, y, r, '#d9bf7c', 0.6);
  peaks(buf, { base: 200, height: 40, a: '#15324a', b: '#1c4256', rim: '#4a8a94', step: 25, shift: 8 });
  [3, 14, 27, 58, 74, 92, 146, 160, 173].forEach((x, i) => {
    const near = i % 3 === 0;
    const bend = Math.sin(t * 0.9 + i) * 2;
    const at = (y) => Math.round(x + bend * (1 - y / 200));
    for (let y = 40; y < 200; y += 1) {
      buf.fillRect(at(y), y, near ? 4 : 3, 1, y % 24 === 0 ? '#0e2430' : near ? '#2f7a56' : '#1d4c4a');
      buf.blendPixel(at(y), y, '#8fe0a8', 0.45);
    }
    for (let k = 0; k < 4; k += 1) {
      const ly = 54 + ((i * 31 + k * 37) % 122);
      const dir = (i + k) % 2 ? 1 : -1;
      if (Math.hypot(x + dir * 8 - 118, ly - 82) < 36) continue;
      const leaf = near ? '#4aa468' : '#2a6a58';
      buf.drawLine(x + 2, ly, x + dir * 13 + bend, ly + 6, leaf, 2);
      buf.drawLine(x + 2, ly, x + dir * 9 + bend, ly + 11, leaf, 1);
    }
  });
  ditherFill(buf, 0, 192, W, 6, null, '#8fd0c8', 0.3);
  ditherFill(buf, 0, 196, W, 124, '#143036', '#25504a', 0.45);
  for (let i = 0; i < 80; i += 1) {
    const x = seededValue(`${seed}:grass`, i) * W;
    const y = 197 + (i % 8) * 4;
    buf.drawLine(x, y, x + Math.sin(t * 2 + i) * 1.5, y - 4, '#4f9a68', 1, 0.8);
  }
  flakes(buf, { seed: `${seed}:fly`, t, bounds: { x: 6, y: 100, w: 168, h: 100 }, count: 16, vy: -5, driftAmp: 10 }, (x, y, f) => buf.fillRect(x, y, 2, 2, '#d8ff8a', 0.4 + 0.4 * Math.sin(t * 4 + f.x)));
}

function stall(buf, x, y, w, cloth, goods, t) {
  const half = w / 2;
  for (const d of [-1, 1]) buf.fillRect(Math.round(x + d * (half - 3)) - 1, y - 48, 3, 48, T.wood.shadow);
  drawSolid(buf, [[[x - half, y - 18], [x + half, y - 18], [x + half - 2, y], [x - half + 2, y]]], T.wood, { ...O, roundness: 4 });
  for (let dx = -half + 8; dx < half - 4; dx += 9) buf.drawLine(x + dx, y - 14, x + dx, y - 2, T.wood.shadow);
  goods.forEach((c, i) => drawSolid(buf, [ellipsePoints(x - half + 8 + i * ((w - 16) / (goods.length - 1)), y - 22, 4, 4 + (i % 2))], c, O));
  // Striped awning with a scalloped edge
  const n = Math.round(w / 8);
  const step = (w + 8) / n;
  for (let i = 0; i < n; i += 1) {
    const x0 = x - half - 4 + i * step;
    const inner = (v) => x + (v - x) * 0.82;
    drawSolid(buf, [[[inner(x0), y - 60], [inner(x0 + step), y - 60], [x0 + step, y - 47], [x0 + step / 2, y - 42 + Math.sin(t * 3 + i) * 0.7], [x0, y - 47]]], i % 2 ? T.white : cloth, { ...O, roundness: 3 });
  }
}

function market(buf, { t, seed }) {
  sky(buf, '#3a2458', '#f08a5c', { t, seed, stars: 14, height: 200 });
  peaks(buf, { base: 180, height: 60, a: '#6a3c6c', b: '#8a5078', rim: '#ffb890', step: 26, shift: 6, mist: '#f0a080' });
  // Shop fronts along the street
  for (const [x, w, y, c] of [[20, 44, 118, T.wood], [160, 44, 112, T.wood], [90, 34, 142, T.crimson]]) {
    drawSolid(buf, [[[x - w / 2, y], [x + w / 2, y], [x + w / 2, 196], [x - w / 2, 196]]], c, { ...O, roundness: 4 });
    for (let wx = x - w / 2 + 6; wx < x + w / 2 - 7; wx += 11) {
      buf.fillRect(Math.round(wx), y + 9, 8, 11, OUTLINE);
      buf.fillRect(Math.round(wx) + 1, y + 10, 6, 9, '#ffcf70');
      buf.fillRect(Math.round(wx) + 4, y + 10, 1, 9, '#a8602e');
      buf.fillRect(Math.round(wx) + 1, y + 14, 6, 1, '#a8602e');
    }
    roof(buf, x, y, w / 2 + 6, T.teal, 13);
  }
  ditherFill(buf, 0, 192, W, 128, '#6a4a5c', '#8a6470', 0.45);
  for (let row = 0; row < 10; row += 1) {
    const y = 196 + row * 12;
    buf.drawLine(0, y, 179, y, '#4c3448', 1, 0.7);
    for (let x = (row % 2) * 12; x < W; x += 24) buf.drawLine(x, y, x, y + 12, '#4c3448', 1, 0.6);
  }
  stall(buf, 34, 204, 58, T.crimson, [T.jade, T.gold, T.lilac, T.jade, T.fire], t);
  stall(buf, 146, 204, 58, T.water, [T.water, T.crimson, T.gold, T.leaf, T.water], t + 1);
  // String of lanterns
  for (let x = 0; x < W; x += 1) buf.setPixel(x, Math.round(92 + 12 * Math.sin((x / W) * Math.PI)), '#2a1a34');
  for (const x of [20, 55, 90, 125, 160]) lantern(buf, x, Math.round(92 + 12 * Math.sin((x / W) * Math.PI)) + 11, t, x);
  flakes(buf, { seed: `${seed}:spark`, t, bounds: { x: 0, y: 70, w: W, h: 130 }, count: 14, vy: -9, driftAmp: 6 }, (x, y) => buf.fillRect(x, y, 1, 1, '#ffe08a', 0.9));
}

function floatingIsle(buf, x, y, s, t, phase, topTone = T.leaf, rockTone = T.stone) {
  const yy = y + Math.sin(t * 0.8 + phase) * 2;
  drawSolid(buf, [smoothClosedPath([[x - 22 * s, yy], [x + 22 * s, yy], [x + 13 * s, yy + 14 * s], [x + 4 * s, yy + 27 * s], [x - 3 * s, yy + 20 * s], [x - 13 * s, yy + 12 * s]], 4)], rockTone, { ...O, roundness: 9 });
  drawSolid(buf, [smoothClosedPath([[x - 23 * s, yy + 1], [x - 14 * s, yy - 5 * s], [x + 12 * s, yy - 5 * s], [x + 23 * s, yy + 1], [x + 8 * s, yy + 5 * s], [x - 9 * s, yy + 4 * s]], 4)], topTone, { ...O, roundness: 4 });
  return yy;
}

function cloudSea(buf, { t, seed }) {
  sky(buf, '#2456a8', '#ffd9a8', { height: 210 });
  drawSolid(buf, [ellipsePoints(112, 122, 25, 25)], tone('#ffcf78', '#fff0b8', '#ffffff'), { ambient: 0.85 });
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + t * 0.12;
    buf.drawLine(112 + Math.cos(a) * 32, 122 + Math.sin(a) * 32, 112 + Math.cos(a) * 40, 122 + Math.sin(a) * 40, '#fff6d0', 2, 0.6);
  }
  const yy = floatingIsle(buf, 38, 118, 1.05, t, 0);
  pavilion(buf, 38, Math.round(yy) - 3, 0.62);
  floatingIsle(buf, 156, 96, 0.55, t, 2);
  peaks(buf, { base: 210, height: 52, a: '#4a78b0', b: '#6c98c4', rim: '#ffe8c8', step: 31, shift: 22, mist: '#ffe8d4' });
  ditherFill(buf, 0, 200, W, 120, '#b8c8ec', '#fff0e4', 0.5);
  const warm = tone('#c4a8c8', '#ffe4d4', '#ffffff');
  const cool = tone('#8fa4d4', '#dce6fa', '#ffffff');
  clouds(buf, { y: 178, t, speed: 0.014, count: 6, radius: 15, toneSet: warm });
  clouds(buf, { y: 200, t, speed: 0.024, count: 7, radius: 19, toneSet: cool, shift: 0.1 });
  clouds(buf, { y: 232, t, speed: 0.036, count: 7, radius: 24, toneSet: cool, shift: 0.4 });
  clouds(buf, { y: 276, t, speed: 0.05, count: 7, radius: 28, toneSet: cool, shift: 0.2 });
  for (let i = 0; i < 3; i += 1) crane(buf, 200 - cycle(t * 0.06 + 0.3 + i * 0.1) * 230, 74 + i * 8, t, i);
  flakes(buf, { seed: `${seed}:gold`, t, bounds: { x: 0, y: 60, w: W, h: 150 }, count: 14, vy: -6, driftAmp: 8 }, (x, y) => buf.fillRect(x, y, 1, 2, '#fff6d0', 0.8));
}

function mushroom(buf, x, y, s, t, c) {
  for (let r = 3; r > 0; r -= 1) buf.fillCircle(x, y - 15 * s, (7 + r * 4) * s, c.mid, 0.07 + 0.02 * Math.sin(t * 2 + x));
  drawSolid(buf, limbPolygons([[x, y], [x + 1.5 * s, y - 14 * s]], 6 * s, 4 * s), T.white, O);
  drawSolid(buf, [smoothClosedPath([[x - 12 * s, y - 12 * s], [x - 7 * s, y - 22 * s], [x + 7 * s, y - 23 * s], [x + 14 * s, y - 12 * s], [x, y - 9 * s]], 5)], c, { ...O, ambient: 0.2 });
  for (const [dx, dy] of [[-5, -16], [2, -19], [7, -15]]) buf.fillRect(Math.round(x + dx * s), Math.round(y + dy * s), 2, 2, '#ffffff', 0.9);
}

function secretRealm(buf, { t, seed }) {
  sky(buf, '#1c0f3c', '#a8407c', { t, seed, stars: 60 });
  // Portal between two broken pillars
  for (let r = 5; r > 0; r -= 1) buf.fillCircle(90, 122, 26 + r * 6, '#7dffe0', 0.045);
  drawSolid(buf, [ellipsePoints(90, 122, 31, 38)], tone('#2a1c5c', '#4a3c94', '#8a78d8'), { ...O, roundness: 6 });
  for (let i = 0; i < 260; i += 1) {
    const k = i / 260;
    const a = k * 16 - t * 1.6;
    buf.fillRect(Math.round(90 + Math.cos(a) * 25 * k), Math.round(122 + Math.sin(a) * 32 * k), 3, 2, k < 0.3 ? '#ffffff' : i % 3 ? '#4fe0d0' : '#a4f5e8', 0.85);
  }
  floatingIsle(buf, 26, 98, 0.75, t, 1, T.lilac, tone('#2c1f54', '#54408c', '#8c78c8'));
  floatingIsle(buf, 156, 112, 0.85, t, 3, T.lilac, tone('#2c1f54', '#54408c', '#8c78c8'));
  peaks(buf, { base: 200, height: 34, a: '#2a1a50', b: '#40286c', rim: '#d880c0', step: 12, shift: 9, mist: '#c060a0' });
  const ruin = tone('#33306a', '#625ca4', '#a8a4e0');
  for (const [x, top] of [[48, 122], [132, 104]]) {
    drawSolid(buf, [[[x - 7, top + 4], [x - 2, top], [x + 3, top + 6], [x + 7, top + 1], [x + 7, 200], [x - 7, 200]]], ruin, { ...O, roundness: 5 });
    for (let y = top + 14; y < 196; y += 16) buf.drawLine(x - 6, y, x + 6, y, ruin.shadow);
    buf.drawLine(x - 2, top + 10, x + 2, top + 32, '#7dffe0', 1, 0.6 + 0.3 * Math.sin(t * 2 + x));
    drawSolid(buf, [[[x - 11, 194], [x + 11, 194], [x + 12, 202], [x - 12, 202]]], ruin, { ...O, roundness: 3 });
  }
  ditherFill(buf, 0, 198, W, 122, '#2c1c50', '#4a3070', 0.45);
  for (let i = 0; i < 70; i += 1) {
    const x = seededValue(`${seed}:reed`, i) * W;
    const y = 199 + (i % 9) * 5;
    buf.drawLine(x, y, x + Math.sin(t * 1.6 + i) * 2, y - 5, i % 4 ? '#7a50b0' : '#4fe0d0', 1, 0.8);
  }
  mushroom(buf, 16, 206, 1.1, t, T.water);
  mushroom(buf, 32, 212, 0.7, t, T.lilac);
  mushroom(buf, 164, 210, 1.2, t, tone('#8a2a7c', '#e060b8', '#ffc0ec'));
  mushroom(buf, 146, 214, 0.6, t, T.water);
  flakes(buf, { seed: `${seed}:spore`, t, bounds: { x: 0, y: 70, w: W, h: 140 }, count: 26, vy: -8, driftAmp: 12 }, (x, y, f) => buf.fillRect(x, y, 2, 2, f.x % 2 > 1 ? '#7dffe0' : '#ff9ee0', 0.45 + 0.4 * Math.sin(t * 3 + f.x)));
}

export const BACKDROPS = Object.freeze({
  son_mon: { label: 'Sơn môn', draw: sectGate },
  dong_phu: { label: 'Động phủ', draw: caveDwelling },
  truc_lam: { label: 'Rừng trúc đêm', draw: bambooNight },
  phuong_thi: { label: 'Phường thị', draw: market },
  bien_may: { label: 'Biển mây', draw: cloudSea },
  bi_canh: { label: 'Bí cảnh', draw: secretRealm },
  san_tong_mon: { label: 'Sân tông môn', draw: drawTerrace },
});
