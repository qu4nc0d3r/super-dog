/**
 * Episode (Vietnamese): "Tư chất tệ, sao Hàn Lập vẫn thành tiên?"
 * Commentary on Wang Yu's novel "Phàm Nhân Tu Tiên" (A Record of a Mortal's Journey to Immortality):
 * the failed talent test, four muddled spirit roots, the moonlight bottle, pills instead of talent,
 * hiding treasure and running away, the three-part takeaway, and a glitch_rewind loop.
 * Pure stateless seek(t) PixelBuffer(180x320) art: no Math.random(), no cross-frame state.
 *
 * Story facts used: Han Li has fire, wood, water and earth roots (no metal), graded a "false" root;
 * the small green bottle gathers moonlight into a green liquid that ripens spirit herbs.
 * Costumes and props are original designs, not copied from the animated or live-action versions.
 */

import { clamp, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { seededValue } from '../../engine/core/random.mjs';
import { ellipsePoints, limbPolygons, smoothClosedPath } from '../../engine/gfx/shading.mjs';

const tone = (shadow, mid, highlight) => Object.freeze({ shadow, mid, highlight });

const ROBE = tone('#1f5a5c', '#35908a', '#83d6bd');
const INNER = tone('#8b9cc4', '#dfe8f4', '#ffffff');
const SASH = tone('#5a3a1e', '#a8713a', '#e8b96c');
const CRIMSON = tone('#4a1230', '#8e2146', '#d8506a');
const LILAC = tone('#5f4a9c', '#a088dc', '#ddd0ff');
const HAIR = tone('#1d1838', '#3a3264', '#6a62a4');
const JADE = tone('#14643f', '#2fae6a', '#a4f5bc');
const GOLD = tone('#a3621c', '#f0ad3e', '#fff0a8');
const STONE = tone('#3b4166', '#6d77a3', '#b3bddd');
const BRONZE = tone('#5a3420', '#a8683a', '#eab270');
const STEEL = tone('#4c6590', '#a6c2e4', '#ffffff');
const MOON = tone('#c9a860', '#f7e7b0', '#fffdf0');
const TURTLE = tone('#38602f', '#6ba048', '#bce07a');
const SHELL = tone('#5e3a24', '#9c6a38', '#deab62');
const WOOD = tone('#1f6b34', '#4fbf4c', '#c4ff96');
const WATER = tone('#1d5fa8', '#42a7ee', '#c0f0ff');
const FIRE = tone('#b02a1c', '#f7702c', '#ffd268');
const EARTH = tone('#6b4326', '#b58145', '#eec988');
const MAT = tone('#5c2440', '#a8486a', '#f0909a');

const CROSS = ['RR.....RR', 'RRR...RRR', '.RRR.RRR.', '..RRRRR..', '...RRR...', '..RRRRR..', '.RRR.RRR.', 'RRR...RRR', 'RR.....RR'];
const QUESTION = ['.QQQQ.', 'QQ..QQ', '....QQ', '...QQ.', '..QQ..', '......', '..QQ..'];

const cycle = (v) => ((v % 1) + 1) % 1;

function vignette(gfx) {
  gfx.ditherFill(0, 0, 180, 26, null, '#070817e0', 0.8);
  gfx.ditherFill(0, 26, 180, 18, null, '#070817cc', 0.5);
  gfx.ditherFill(0, 262, 180, 58, null, '#070817e0', 0.8);
}

// ---------------------------------------------------------------------------
// Cast: the shared character dressed in a robe, sash and topknot
// ---------------------------------------------------------------------------

function drawCultivator(buf, state, { x, y, robe = ROBE, bun = true, hair = 'black', hairTone = HAIR, seed = 0, view = 'front', ...options }) {
  const { gfx, palette: p, t } = state;
  const solid = { outlineHex: p.outline };
  const breath = Math.round(Math.sin(t * 2.6 + seed) * 0.6);
  const headY = y - 57 + Math.round(Math.sin(t * 2.6 + seed - 0.5) * 0.8);
  const flip = view === 'left' ? -1 : 1;
  const side = view !== 'front';
  if (bun) {
    const bx = side ? x - flip * 6 : x;
    gfx.solid([ellipsePoints(bx, headY - 27, 7, 7)], hairTone, solid);
  }
  gfx.character({ x, y, t, seed, view, outfit: 'labcoat', hairStyle: 'short', hair, top: robe, bottom: INNER, outlineHex: p.outline, ...options });
  if (bun) {
    const bx = side ? x - flip * 6 : x;
    gfx.solid([[[bx - 6, headY - 24], [bx + 6, headY - 24], [bx + 6, headY - 20], [bx - 6, headY - 20]]], GOLD, { ...solid, roundness: 2 });
  }
  // Long robe skirt, crossed collar and sash
  const w = side ? 10 : 13;
  const sway = Math.sin(t * 3 + seed) * 1.2;
  if (!side) {
    gfx.solid([[[x - 9, y - 36 + breath], [x + 9, y - 36 + breath], [x + 11, y - 21 + breath], [x - 11, y - 21 + breath]]], robe, { roundness: 9 });
    gfx.solid([[[x - 6, y - 38 + breath], [x + 6, y - 38 + breath], [x + 1, y - 27 + breath]]], INNER, { roundness: 3 });
    buf.drawLine(x - 7, y - 38 + breath, x + 4, y - 23 + breath, robe.highlight, 2);
    buf.drawLine(x + 7, y - 38 + breath, x - 1, y - 28 + breath, robe.shadow, 2);
  }
  gfx.solid([smoothClosedPath([[x - w + 1, y - 22 + breath], [x + w - 1, y - 22 + breath], [x + w + 4 + sway, y - 5], [x + sway, y - 3], [x - w - 4 + sway, y - 5]], 4)], robe, { ...solid, roundness: 8 });
  buf.drawLine(x, y - 18 + breath, x + sway, y - 6, robe.shadow);
  buf.drawLine(x - w - 1 + sway, y - 7, x + w + 1 + sway, y - 7, robe.highlight);
  gfx.solid([[[x - w, y - 23 + breath], [x + w, y - 23 + breath], [x + w, y - 18 + breath], [x - w, y - 18 + breath]]], SASH, { ...solid, roundness: 2 });
}

// ---------------------------------------------------------------------------
// Backdrops
// ---------------------------------------------------------------------------

function drawSky(buf, gfx, t, seed, top = '#141a48', bottom = '#7a5a9c') {
  for (let y = 0; y < 220; y += 10) gfx.ditherFill(0, y, 180, 10, top, bottom, y / 230);
  for (let i = 0; i < 46; i += 1) {
    const x = Math.floor(seededValue(`${seed}:star`, i * 2) * 180);
    const y = Math.floor(seededValue(`${seed}:star`, i * 2 + 1) * 130);
    buf.blendPixel(x, y, '#fff6d8', 0.45 + 0.45 * Math.sin(t * 2 + i * 1.7));
  }
}

/** Steep karst peaks whose bases dissolve into mist. */
function drawPeaks(buf, gfx, { base, height, colorA, colorB, step, shift, mist }) {
  for (let x = 0; x < 180; x += 1) {
    const u = (x + shift) / step;
    const peak = Math.abs(Math.sin(u)) ** 0.7 * 0.7 + Math.abs(Math.sin(u * 2.3 + 1)) * 0.3;
    const top = Math.round(base - height * peak);
    gfx.ditherFill(x, top, 1, base - top, colorA, colorB, 0.35 + 0.3 * Math.sin(x * 0.4));
    buf.setPixel(x, top, '#b4a4e0', 0.5);
  }
  gfx.ditherFill(0, base - 14, 180, 14, null, mist, 0.5);
}

function drawPagoda(buf, gfx, p, x, y) {
  for (let i = 0; i < 3; i += 1) {
    const w = 17 - i * 4;
    const by = y - i * 15;
    gfx.solid([[[x - w + 5, by - 9], [x + w - 5, by - 9], [x + w - 5, by], [x - w + 5, by]]], CRIMSON, { outlineHex: p.outline, roundness: 3 });
    buf.fillRect(x - 2, by - 7, 4, 6, '#ffd37a');
    gfx.solid([[[x - w - 3, by - 11], [x - w + 5, by - 14], [x, by - 17], [x + w - 5, by - 14], [x + w + 3, by - 11], [x + w - 3, by - 8], [x - w + 3, by - 8]]], STONE, { outlineHex: p.outline, roundness: 3 });
  }
}

function drawCourtyard(buf, state) {
  const { gfx, palette: p, t, seed } = state;
  drawSky(buf, gfx, t, seed);
  drawPeaks(buf, gfx, { base: 176, height: 88, colorA: '#4a4486', colorB: '#625aa0', step: 27, shift: 12, mist: '#a998d0' });
  drawPeaks(buf, gfx, { base: 194, height: 50, colorA: '#2c2c62', colorB: '#3c3a78', step: 19, shift: 40, mist: '#8b7cba' });
  drawPagoda(buf, gfx, p, 82, 178);
  gfx.ditherFill(0, 192, 180, 128, '#343a64', '#4c5486', 0.45);
  for (let y = 198; y < 320; y += 14) buf.drawLine(0, y, 179, y, '#20244a', 1, 0.8);
  for (let x = -80; x < 260; x += 26) buf.drawLine(x, 319, 90 + (x - 90) * 0.5, 193, '#20244a', 1, 0.55);
  for (const f of gfx.flakes({ seed: `${seed}:petal`, t, bounds: { x: 0, y: 40, w: 180, h: 170 }, count: 18, vy: 11, driftAmp: 9 })) {
    buf.fillRect(Math.round(f.x), Math.round(f.y), 2, 1, '#ffb8d4', 0.85);
  }
}

function drawBambooNight(buf, state) {
  const { gfx, palette: p, t, seed } = state;
  drawSky(buf, gfx, t, seed, '#0d1638', '#1f5468');
  gfx.radarPulse(118, 82, 44, cycle(t * 0.3), '#f7e7b0');
  gfx.solid([ellipsePoints(118, 82, 21, 21)], MOON, { ambient: 0.55 });
  for (const [x, y, r] of [[111, 77, 3], [124, 88, 4], [120, 72, 2]]) buf.fillCircle(x, y, r, '#d9bf7c', 0.6);
  for (let i = 0; i < 9; i += 1) {
    const x = [3, 14, 27, 58, 74, 92, 146, 160, 173][i];
    const near = i % 3 === 0;
    const bend = Math.sin(t * 0.9 + i) * 2;
    const c = near ? '#2f7a56' : '#1d4c4a';
    for (let y = 40; y < 200; y += 1) buf.fillRect(Math.round(x + bend * (1 - y / 200)), y, near ? 4 : 3, 1, y % 24 === 0 ? '#0e2430' : c);
    for (let y = 50; y < 200; y += 1) buf.blendPixel(Math.round(x + bend * (1 - y / 200)), y, '#8fe0a8', 0.45);
    for (let k = 0; k < 3; k += 1) {
      const ly = 56 + ((i * 31 + k * 44) % 110);
      const dir = (i + k) % 2 ? 1 : -1;
      if (Math.hypot(x + dir * 8 - 118, ly - 82) < 34) continue;
      buf.drawLine(x + 2, ly, x + dir * 12 + bend, ly + 6, near ? '#4aa468' : '#2a6a58', 2);
    }
  }
  gfx.ditherFill(0, 196, 180, 124, '#143036', '#25504a', 0.45);
  for (let i = 0; i < 60; i += 1) {
    const x = seededValue(`${seed}:grass`, i) * 180;
    const y = 197 + (i % 6) * 4;
    buf.drawLine(x, y, x + Math.sin(t * 2 + i) * 1.5, y - 4, '#4f9a68', 1, 0.8);
  }
  for (const f of gfx.flakes({ seed: `${seed}:fly`, t, bounds: { x: 6, y: 100, w: 168, h: 100 }, count: 16, vy: -5, driftAmp: 10 })) {
    buf.fillRect(Math.round(f.x), Math.round(f.y), 2, 2, '#d8ff8a', 0.4 + 0.4 * Math.sin(t * 4 + f.x));
  }
  return p;
}

/** Fast-moving sky for the flying scenes; `speed` in pixels per second. */
function drawFlightSky(buf, state, speed, top, bottom) {
  const { gfx, t, seed } = state;
  drawSky(buf, gfx, t, seed, top, bottom);
  drawPeaks(buf, gfx, { base: 214, height: 60, colorA: '#3a3470', colorB: '#514890', step: 23, shift: t * speed * 0.15, mist: '#9a88c8' });
  gfx.ditherFill(0, 214, 180, 106, '#8a7cc0', '#564c90', 0.5);
  for (let i = 0; i < 7; i += 1) {
    const x = 210 - cycle(t * speed * 0.004 + i / 7) * 250;
    gfx.gasCloud({ x, y: 206 + (i % 3) * 12, radius: 15, t, phase: i, tone: tone('#7b70b4', '#c0b4e4', '#fff4ff'), density: 0.95 });
  }
  for (let i = 0; i < 14; i += 1) {
    const x = 200 - cycle(t * speed * 0.012 + seededValue(`${seed}:wind`, i)) * 240;
    buf.fillRect(Math.round(x), 56 + Math.round(seededValue(`${seed}:windy`, i) * 140), 18, 1, '#ffffff', 0.35);
  }
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

function drawBottle(buf, gfx, p, x, y, s, t, fill = 1, tilt = 0) {
  const c = Math.cos(tilt);
  const n = Math.sin(tilt);
  const at = ([a, b]) => [x + (a * c - b * n) * s, y + (a * n + b * c) * s];
  const o = { outlineHex: p.outline };
  for (let r = 3; r > 0; r -= 1) buf.fillCircle(x, y, (17 + r * 4) * s, '#7dffb0', 0.07 + 0.02 * Math.sin(t * 3));
  gfx.solid([smoothClosedPath([[-4, -13], [4, -13], [5, -7], [12, 0], [12, 10], [7, 16], [-7, 16], [-12, 10], [-12, 0], [-5, -7]].map(at), 5)], JADE, { ...o, ambient: 0.25 });
  gfx.solid([[[-6, -17], [6, -17], [6, -13], [-6, -13]].map(at)], GOLD, { ...o, roundness: 2 });
  // Leaf vein engraving, glowing with the amount of liquid
  const line = (a, b, color) => buf.drawLine(...at(a), ...at(b), color, 1, 0.55 + 0.45 * fill);
  line([0, -5], [0, 13], '#eaffd0');
  for (const d of [0, 5, 10]) {
    line([0, d], [6, d - 5], '#eaffd0');
    line([0, d], [-6, d - 5], '#eaffd0');
  }
}

function drawSword(gfx, p, x, y, len, dir = 1) {
  gfx.solid([[[x - dir * len, y - 2], [x + dir * (len - 8), y - 3], [x + dir * len, y], [x + dir * (len - 8), y + 3], [x - dir * len, y + 2]]], STEEL, { outlineHex: p.outline, roundness: 3 });
  gfx.solid([[[x - dir * (len - 3), y - 6], [x - dir * (len - 7), y - 6], [x - dir * (len - 7), y + 6], [x - dir * (len - 3), y + 6]]], GOLD, { outlineHex: p.outline, roundness: 2 });
  gfx.solid([[[x - dir * (len + 8), y - 2], [x - dir * (len - 3), y - 2], [x - dir * (len - 3), y + 2], [x - dir * (len + 8), y + 2]]], SASH, { outlineHex: p.outline, roundness: 2 });
}

function drawFlame(gfx, p, x, y, s, t, phase = 0) {
  const lick = Math.sin(t * 9 + phase) * 2 * s;
  const shape = (k) => smoothClosedPath([[x, y + 9 * s * k], [x - 7 * s * k, y + 5 * s * k], [x - 6 * s * k, y - 2 * s * k], [x + lick, y - 12 * s * k], [x + 6 * s * k, y - 2 * s * k], [x + 7 * s * k, y + 5 * s * k]], 5);
  gfx.solid([shape(1)], FIRE, { outlineHex: p.outline, ambient: 0.4 });
  gfx.solid([shape(0.5)], GOLD, { ambient: 0.6 });
}

function drawElement(buf, gfx, p, kind, x, y, t, phase) {
  const o = { outlineHex: p.outline };
  const tones = { wood: WOOD, water: WATER, fire: FIRE, earth: EARTH };
  buf.fillCircle(x, y, 15, tones[kind].mid, 0.18 + 0.08 * Math.sin(t * 4 + phase));
  gfx.solid([ellipsePoints(x, y, 12.5, 12.5)], tone('#1a1d48', '#2c3270', '#5660a8'), o);
  if (kind === 'wood') {
    gfx.solid([smoothClosedPath([[x - 7, y + 6], [x - 5, y - 4], [x + 7, y - 7], [x + 4, y + 4]], 5)], WOOD, o);
    buf.drawLine(x - 7, y + 7, x + 4, y - 4, WOOD.highlight);
  } else if (kind === 'water') {
    gfx.droplet({ x, y: y + 1, size: 8, t, phase, tone: WATER, outlineHex: p.outline });
  } else if (kind === 'fire') {
    drawFlame(gfx, p, x, y + 1, 0.75, t, phase);
  } else {
    gfx.solid([[[x - 8, y + 6], [x - 5, y - 2], [x, y - 7], [x + 4, y - 1], [x + 8, y + 6]]], EARTH, { ...o, roundness: 4 });
  }
}

function drawPill(gfx, p, x, y, r, i) {
  gfx.solid([ellipsePoints(x, y, r, r, 2, 20)], [GOLD, JADE, LILAC][i % 3], { outlineHex: p.outline });
}

// ---------------------------------------------------------------------------
// 1. The talent test
// ---------------------------------------------------------------------------

function drawTestScene(buf, state) {
  const { gfx, palette: p, t, beatProgress } = state;
  drawCourtyard(buf, state);
  // Testing stone: a crystal on a pedestal, with four muddy lights that refuse to blaze
  gfx.groundShadow(116, 211, 28, 4);
  gfx.solid([[[96, 200], [136, 200], [141, 212], [91, 212]]], STONE, { outlineHex: p.outline, roundness: 4 });
  gfx.solid([smoothClosedPath([[102, 164], [130, 164], [125, 182], [130, 201], [102, 201], [107, 182]], 5)], STONE, { outlineHex: p.outline });
  for (let i = 0; i < 4; i += 1) buf.fillRect(114, 172 + i * 6, 4, 3, [WOOD, WATER, FIRE, EARTH][i].mid, 0.5 + 0.4 * Math.sin(t * 5 + i));
  gfx.solid([ellipsePoints(116, 142, 24, 24)], tone('#34407c', '#6479bc', '#cfe4ff'), { outlineHex: p.outline, ambient: 0.2 });
  const flicker = beatProgress < 0.35 ? beatProgress / 0.35 : 0.55 + 0.3 * Math.sin(t * 17);
  [WOOD, WATER, FIRE, EARTH].forEach((c, i) => {
    const a = t * 1.6 + (i * Math.PI) / 2;
    for (let k = 0; k < 14; k += 1) {
      const r = 15 - k * 0.8;
      buf.fillCircle(116 + Math.cos(a - k * 0.14) * r, 143 + Math.sin(a - k * 0.14) * r, 3.2 - k * 0.18, c.mid, flicker * (1 - k / 18));
    }
  });
  buf.fillRect(101, 130, 3, 6, '#ffffff', 0.9);
  if (beatProgress > 0.45) gfx.sprite(CROSS, { R: '#ff4a55' }, 103, 130, { scale: 3, outlineHex: '#ffffff' });
  drawCultivator(buf, state, { x: 46, y: 213, talking: state.isSpeaking, expression: 'shock', pose: 'shock', rim: '#c9b4ff' });
  vignette(gfx);
  state.ui.callout({ label: 'THỬ LINH CĂN', targetX: 116, targetY: 120, labelX: 94, labelY: 98, color: '#cfe4ff' });
}

// ---------------------------------------------------------------------------
// 2. Four roots, and the race they cost him
// ---------------------------------------------------------------------------

function drawRootsScene(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  gfx.surface('starfield_dither', { x: 0, y: 0, w: 180, h: 320 }, p, t, seed);
  for (let r = 66; r > 20; r -= 12) gfx.radarPulse(80, 158, r, 0.5, '#5652a8');
  gfx.solid([ellipsePoints(80, 211, 46, 7)], MAT, { outlineHex: p.outline, roundness: 5 });
  const slots = ['fire', 'wood', null, 'water', 'earth'];
  slots.forEach((kind, i) => {
    const a = Math.PI * (1.06 + i * 0.22);
    const appear = easeOutCubic(clamp(beatProgress * 6 - i * 0.5, 0, 1));
    const x = 80 + Math.cos(a) * 57 * appear;
    const y = 160 + Math.sin(a) * 63 * appear + Math.sin(t * 2.4 + i) * 1.5;
    if (kind) {
      for (const f of gfx.flow({ seed: `${seed}:${kind}`, t, points: [[x, y], [80, 184]], count: 6, speed: 26, jitter: 2 })) {
        buf.fillRect(Math.round(f.x), Math.round(f.y), 2, 2, { fire: FIRE, wood: WOOD, water: WATER, earth: EARTH }[kind].highlight, 0.8);
      }
      drawElement(buf, gfx, p, kind, x, y, t, i);
      return;
    }
    for (let k = 0; k < 20; k += 2) {
      const b = (k / 20) * Math.PI * 2 + t * 0.5;
      buf.fillRect(Math.round(x + Math.cos(b) * 12), Math.round(y + Math.sin(b) * 12), 2, 2, '#fff0a8');
    }
    gfx.sprite(QUESTION, { Q: '#fff0a8' }, Math.round(x) - 6, Math.round(y) - 7, { scale: 2, outlineHex: p.outline });
  });
  drawCultivator(buf, state, { x: 80, y: 210, talking: state.isSpeaking, expression: beatProgress > 0.55 ? 'pain' : 'neutral', pose: 'idle', rim: '#9395e6' });
  vignette(gfx);
  if (beatProgress > 0.3) state.ui.callout({ label: 'THIẾU KIM', targetX: 88, targetY: 90, labelX: 104, labelY: 72, color: '#fff0a8' });
}

function drawTurtle(buf, gfx, p, x, y, t) {
  const o = { outlineHex: p.outline };
  const nod = Math.sin(t * 2) * 1.5;
  for (const [dx, k] of [[-22, 0], [-10, 2], [12, 1], [24, 3]]) gfx.solid(limbPolygons([[x + dx, y - 8], [x + dx + Math.sin(t * 2.5 + k) * 3, y - 1]], 9, 8), TURTLE, o);
  gfx.solid([smoothClosedPath([[x - 32, y - 10], [x - 41, y - 5], [x - 32, y - 5]], 4)], TURTLE, o);
  gfx.solid([...limbPolygons([[x + 26, y - 12], [x + 38, y - 18 + nod]], 10, 10), ellipsePoints(x + 41, y - 20 + nod, 9, 8)], TURTLE, o);
  buf.fillRect(Math.round(x + 42), Math.round(y - 24 + nod), 3, 4, '#ffffff');
  buf.fillRect(Math.round(x + 44), Math.round(y - 23 + nod), 1, 3, '#0b0d1f');
  buf.drawLine(x + 42, y - 16 + nod, x + 48, y - 17 + nod, '#1e3a1c');
  gfx.solid([smoothClosedPath([[x - 34, y - 8], [x - 24, y - 24], [x, y - 30], [x + 22, y - 24], [x + 32, y - 8], [x, y - 5]])], SHELL, o);
  for (const dx of [-18, 0, 18]) gfx.solid([[[x + dx - 7, y - 11], [x + dx - 5, y - 20], [x + dx + 5, y - 20], [x + dx + 7, y - 11]]], TURTLE, { outlineHex: SHELL.shadow, roundness: 4 });
}

function drawRaceScene(buf, state) {
  const { gfx, palette: p, t, beatProgress } = state;
  drawFlightSky(buf, state, 30, '#1d2a6c', '#c07a9c');
  // The gifted rival streaks past on a flying sword
  const rx = lerp(-50, 114, easeOutCubic(clamp(beatProgress * 3.4, 0, 1)));
  const ry = 127 + Math.sin(t * 5) * 2;
  for (let i = 0; i < 6; i += 1) buf.fillRect(0, Math.round(ry - 40 + i * 8), Math.max(0, Math.round(rx - 26 - (i % 3) * 9)), i % 2 ? 1 : 2, i % 2 ? '#ffffff' : '#ddd0ff', 0.55);
  drawSword(gfx, p, rx, Math.round(ry), 26);
  drawCultivator(buf, state, { x: Math.round(rx), y: Math.round(ry) - 2, robe: LILAC, bun: false, hairStyle: 'ponytail', hair: 'brown', view: 'right', expression: 'happy', pose: 'point', seed: 2, shadow: false, rim: '#fff0ff' });
  // Han Li, one patient step at a time
  drawTurtle(buf, gfx, p, 58, 214, t);
  drawCultivator(buf, state, { x: 54, y: 188, view: 'right', talking: state.isSpeaking, expression: 'disgust', pose: 'idle', shadow: false, rim: '#ffc4dc' });
  vignette(gfx);
  if (rx > 108) state.ui.callout({ label: 'THIÊN TÀI', targetX: Math.round(rx) - 9, targetY: 98, labelX: 30, labelY: 60, color: '#ddd0ff' });
  state.ui.callout({ label: 'HÀN LẬP', targetX: 64, targetY: 172, labelX: 106, labelY: 160, color: '#83d6bd' });
}

// ---------------------------------------------------------------------------
// 3. The bottle: moonlight, green drops, a pile of pills
// ---------------------------------------------------------------------------

function drawMoonlight(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawBambooNight(buf, state);
  for (let y = 102; y < 146; y += 1) {
    const w = lerp(14, 7, (y - 102) / 44);
    buf.fillRect(Math.round(118 - w), y, Math.round(w * 2), 1, '#fff6c8', 0.16 + 0.05 * Math.sin(t * 3 + y * 0.3));
  }
  for (const f of gfx.flow({ seed: `${seed}:moon`, t, points: [[118, 100], [118, 146]], count: 18, speed: 20, jitter: 7 })) buf.fillRect(Math.round(f.x), Math.round(f.y), 2, 2, '#fffbe0', 0.9);
  drawBottle(buf, gfx, p, 118, 172 + Math.sin(t * 2.2) * 2, 1.45, t, beatProgress);
  drawCultivator(buf, state, { x: 48, y: 213, talking: state.isSpeaking, expression: beatProgress < 0.35 ? 'shock' : 'happy', pose: beatProgress < 0.35 ? 'shock' : 'point', rim: '#a4f5bc' });
  vignette(gfx);
  state.ui.callout({ label: 'BÌNH NHỎ', targetX: 112, targetY: 178, labelX: 104, labelY: 200, color: '#a4f5bc' });
}

function drawHerb(buf, gfx, p, x, y, g, t) {
  const o = { outlineHex: p.outline };
  const h = lerp(8, 66, g);
  const sway = Math.sin(t * 2) * 2 * g;
  gfx.solid(limbPolygons([[x, y], [x - 3 * g, y - h * 0.5], [x + sway, y - h]], 5 + 2 * g, 3), WOOD, o);
  const pairs = 1 + Math.floor(g * 3.99);
  for (let i = 0; i < pairs; i += 1) {
    const ly = y - h * (0.3 + i * 0.19);
    const s = (7 + 12 * g) * (1 - i * 0.13);
    for (const d of [-1, 1]) gfx.solid([smoothClosedPath([[x, ly], [x + d * s * 0.6, ly - s * 0.55], [x + d * s * 1.25, ly - s * 0.35], [x + d * s * 0.65, ly + s * 0.12]], 5)], WOOD, o);
  }
  if (g > 0.55) {
    const b = (g - 0.55) / 0.45;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      gfx.solid([ellipsePoints(x + sway + Math.cos(a) * 8 * b, y - h + Math.sin(a) * 8 * b, 6 * b + 1, 6 * b + 1)], MAT, o);
    }
    gfx.solid([ellipsePoints(x + sway, y - h, 5 * b + 1, 5 * b + 1)], GOLD, o);
  }
}

function drawRipenScene(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawBambooNight(buf, state);
  const g = easeOutCubic(clamp((beatProgress - 0.22) * 1.9, 0, 1));
  // Soil bed
  gfx.solid([smoothClosedPath([[12, 204], [40, 196], [78, 198], [118, 196], [139, 204], [133, 215], [20, 215]])], EARTH, { outlineHex: p.outline, roundness: 9 });
  for (let i = 0; i < 26; i += 1) buf.fillRect(Math.round(24 + seededValue('soil', i) * 112), Math.round(201 + seededValue('soil', i + 50) * 10), 2, 1, '#5a3620');
  for (const x of [34, 124]) drawHerb(buf, gfx, p, x, 201, 0.12 + 0.05 * Math.sin(t + x), t + x);
  if (g > 0) for (let i = 3; i > 0; i -= 1) buf.fillCircle(82, 168, i * 13 * g, '#7dffb0', 0.09);
  drawHerb(buf, gfx, p, 82, 201, g, t);
  drawBottle(buf, gfx, p, 50, 92, 1.1, t, 1, 2.05);
  // Green liquid falls from the tilted mouth onto the sprout
  const landing = lerp(190, 130, g);
  for (let i = 0; i < 2; i += 1) {
    const k = cycle(t * 1.1 + i / 2);
    gfx.droplet({ x: lerp(68, 81, Math.min(1, k * 1.4)), y: lerp(103, landing, k * k), size: 4.5, t, phase: i, tone: JADE, outlineHex: p.outline });
  }
  for (const s of gfx.flakes({ seed: `${seed}:grow`, t, bounds: { x: 46, y: 110, w: 74, h: 90 }, count: 18, vy: -24, driftAmp: 4 })) buf.fillRect(Math.round(s.x), Math.round(s.y), 1, 3, '#c4ffd8', 0.8 * g);
  vignette(gfx);
  state.ui.callout({ label: 'DỊCH XANH', targetX: 70, targetY: 108, labelX: 12, labelY: 120, color: '#a4f5bc' });
  if (g > 0.8) state.ui.callout({ label: 'CHÍN RỒI!', targetX: 90, targetY: 134, labelX: 108, labelY: 116, color: '#f0909a' });
}

function drawPillScene(buf, state) {
  const { gfx, palette: p, t, sceneTime, beatProgress } = state;
  // Cave dwelling lit by the furnace
  for (let y = 0; y < 200; y += 10) gfx.ditherFill(0, y, 180, 10, '#1c1638', '#5a3048', y / 230);
  for (let i = 0; i < 15; i += 1) {
    const x = i * 13;
    const h = 44 + seededValue('stalactite', i) * 26;
    gfx.solid([[[x - 8, -4], [x + 8, -4], [x + 1, h]]], tone('#241d44', '#3a305e', '#5a4c84'), { outlineHex: p.outline });
  }
  gfx.ditherFill(0, 196, 180, 124, '#3a2440', '#5c3a50', 0.45);
  for (let y = 204; y < 320; y += 13) buf.drawLine(0, y, 179, y, '#281a34', 1, 0.7);
  for (let r = 4; r > 0; r -= 1) buf.fillCircle(112, 176, 13 * r, '#ff9a4a', 0.07 + 0.02 * Math.sin(t * 8));

  gfx.groundShadow(112, 211, 34, 4);
  for (let i = 0; i < 4; i += 1) drawFlame(gfx, p, 95 + i * 11, 204, 0.75, t, i * 1.7);
  const o = { outlineHex: p.outline };
  for (const s of [-1, 1]) {
    gfx.solid(limbPolygons([[112 + s * 21, 188], [112 + s * 27, 212]], 8, 6), BRONZE, o);
    gfx.solid([ellipsePoints(112 + s * 30, 164, 5, 8)], BRONZE, o);
  }
  gfx.solid([smoothClosedPath([[84, 158], [140, 158], [143, 174], [132, 192], [92, 192], [81, 174]])], BRONZE, o);
  gfx.solid([[[80, 152], [144, 152], [144, 160], [80, 160]]], BRONZE, { ...o, roundness: 3 });
  buf.drawLine(88, 172, 136, 172, BRONZE.highlight);
  for (let i = 0; i < 5; i += 1) gfx.solid([ellipsePoints(92 + i * 10, 179, 2.6, 2.6, 2, 12)], GOLD, o);
  gfx.gasCloud({ x: 112, y: 134 + Math.sin(t * 2), radius: 11, t, tone: tone('#a87a3c', '#f0c878', '#fffbe0'), density: 0.7 });

  drawCultivator(buf, state, { x: 44, y: 213, talking: state.isSpeaking, expression: 'happy', pose: 'wave', rim: '#ff9a4a' });
  // Pills hop out of the furnace and pile up at his feet
  const landed = Math.min(12, Math.floor(clamp(beatProgress * 1.35, 0, 1) * 13));
  for (let i = 0; i < landed; i += 1) {
    const row = i < 6 ? 0 : i < 10 ? 1 : 2;
    const col = row === 0 ? i : row === 1 ? i - 6 : i - 10;
    drawPill(gfx, p, 48 + (row + col * 2) * 4.6, 211 - row * 7.5, 4.6, i);
  }
  if (landed < 12) {
    for (let i = 0; i < 4; i += 1) {
      const k = cycle(sceneTime * 1.1 + i / 4);
      drawPill(gfx, p, lerp(112, 72, k), 150 - Math.sin(k * Math.PI) * 48 + k * 52, 4.6, i);
    }
  }
  vignette(gfx);
  state.ui.callout({ label: 'LÒ LUYỆN ĐAN', targetX: 126, targetY: 155, labelX: 92, labelY: 98, color: '#fff0a8' });
}

// ---------------------------------------------------------------------------
// 4. Hide the treasure, run when outmatched
// ---------------------------------------------------------------------------

function drawEscapeScene(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawFlightSky(buf, state, 120, '#2a1140', '#d0584c');
  const ex = Math.round(lerp(48, 44, beatProgress));
  const ey = Math.round(148 + Math.sin(t * 4) * 2);
  const hx = Math.round(lerp(92, 108, easeOutCubic(beatProgress)));
  const hy = Math.round(206 + Math.sin(t * 6) * 2);
  drawSword(gfx, p, ex, ey, 27);
  for (let r = 3; r > 0; r -= 1) buf.fillCircle(ex, ey - 42, 26 + r * 6, '#ff3a5a', 0.07);
  drawCultivator(buf, state, { x: ex, y: ey - 2, robe: CRIMSON, hair: 'red', hairTone: tone('#7a1f2e', '#c4452f', '#f58a4a'), view: 'right', expression: 'disgust', pose: 'point', seed: 1, talking: true, shadow: false, rim: '#ff7a70' });
  // Fireballs that keep missing
  for (let i = 0; i < 3; i += 1) {
    const k = cycle(t * 0.75 + i / 3);
    const x = lerp(ex + 26, 148, k);
    const y = lerp(ey - 36, 96 + i * 26, k);
    for (let j = 4; j > 0; j -= 1) buf.fillCircle(x - j * 5, y - (j * 5 * (60 + i * 26 - 74)) / 110, 5 - j, '#ff8a3a', 0.6 - j * 0.1);
    gfx.solid([ellipsePoints(x, y, 6, 6)], FIRE, { outlineHex: p.outline, ambient: 0.4 });
  }
  for (const s of gfx.flow({ seed: `${seed}:trail`, t, points: [[hx - 30, hy], [0, hy + 6]], count: 22, speed: 90, jitter: 5 })) buf.fillRect(Math.round(s.x), Math.round(s.y), 3, 2, '#a4f5bc', 0.85);
  drawSword(gfx, p, hx, hy, 32);
  drawCultivator(buf, state, { x: hx, y: hy - 2, view: 'right', talking: state.isSpeaking, expression: 'shock', pose: 'point', shadow: false, rim: '#ffb27a' });
  vignette(gfx);
  state.ui.callout({ label: 'CHẠY LÀ THƯỢNG SÁCH', targetX: hx - 4, targetY: hy - 84, labelX: 74, labelY: 74, color: '#ffd268' });
}

// ---------------------------------------------------------------------------
// 5. Takeaway and question
// ---------------------------------------------------------------------------

function drawSummit(buf, state) {
  const { gfx, palette: p, t, seed } = state;
  drawSky(buf, gfx, t, seed, '#24307c', '#f0a07c');
  gfx.solid([ellipsePoints(80, 150, 44, 44)], tone('#f0a860', '#ffd890', '#fff6d0'), { ambient: 0.8 });
  gfx.ditherFill(0, 200, 180, 120, '#8a6cae', '#f0c4d0', 0.35);
  drawPeaks(buf, gfx, { base: 204, height: 58, colorA: '#6a5298', colorB: '#8a6cae', step: 21, shift: 5, mist: '#ffc8b0' });
  for (let i = 0; i < 6; i += 1) gfx.gasCloud({ x: 200 - cycle(t * 0.025 + i / 6) * 230, y: 198 + (i % 2) * 10, radius: 16, t, phase: i, tone: tone('#a884b8', '#f0c4d0', '#fffaf0'), density: 0.95 });
  gfx.solid([smoothClosedPath([[26, 214], [46, 209], [80, 207], [114, 209], [134, 214], [122, 250], [100, 330], [60, 330], [38, 250]])], STONE, { outlineHex: p.outline, roundness: 16 });
  for (let i = 0; i < 14; i += 1) buf.drawLine(46 + ((i * 29) % 70), 222 + i * 7, 52 + ((i * 29) % 70), 226 + i * 7, '#3b4166');
}

function drawShield(gfx, p, x, y) {
  const o = { outlineHex: p.outline };
  gfx.solid([smoothClosedPath([[x - 12, y - 11], [x, y - 14], [x + 12, y - 11], [x + 11, y + 4], [x, y + 15], [x - 11, y + 4]], 5)], STEEL, o);
  gfx.solid([smoothClosedPath([[x - 7, y - 7], [x, y - 9], [x + 7, y - 7], [x + 6, y + 2], [x, y + 9], [x - 6, y + 2]], 5)], WATER, o);
}

function drawHourglass(buf, gfx, p, x, y, t) {
  const o = { outlineHex: p.outline };
  gfx.solid([[[x - 9, y - 11], [x + 9, y - 11], [x + 1, y], [x + 9, y + 11], [x - 9, y + 11], [x - 1, y]]], tone('#6f8cc0', '#c4dcf6', '#ffffff'), o);
  gfx.solid([[[x - 5, y - 7], [x + 5, y - 7], [x, y - 1]], [[x - 7, y + 10], [x + 7, y + 10], [x, y + 4]]], GOLD, {});
  buf.fillRect(x, y + Math.floor(cycle(t * 2) * 4), 1, 3, '#f0ad3e');
  for (const d of [-13, 11]) gfx.solid([[[x - 11, y + d], [x + 11, y + d], [x + 11, y + d + 3], [x - 11, y + d + 3]]], SASH, { ...o, roundness: 2 });
}

function drawLessonScene(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawSummit(buf, state);
  for (const s of gfx.flakes({ seed: `${seed}:aura`, t, bounds: { x: 48, y: 110, w: 64, h: 100 }, count: 22, vy: -26, driftAmp: 3 })) buf.fillRect(Math.round(s.x), Math.round(s.y), 1, 4, '#fffbe0', 0.8);
  drawCultivator(buf, state, { x: 80, y: 212, talking: state.isSpeaking, expression: 'happy', pose: 'idle', rim: '#fff0a8' });
  const bob = (i) => Math.round(Math.sin(t * 2.4 + i * 2) * 2);
  const seen = (i) => beatProgress > 0.08 + i * 0.22;
  if (seen(0)) {
    drawBottle(buf, gfx, p, 28, 136 + bob(0), 0.9, t);
    state.ui.callout({ label: 'CƠ DUYÊN', targetX: 28, targetY: 122, labelX: 10, labelY: 100, color: '#a4f5bc' });
  }
  if (seen(1)) {
    drawShield(gfx, p, 80, 98 + bob(1));
    state.ui.callout({ label: 'CẨN THẬN', targetX: 80, targetY: 88, labelX: 60, labelY: 68, color: '#c0f0ff' });
  }
  if (seen(2)) {
    drawHourglass(buf, gfx, p, 132, 136 + bob(2), t);
    state.ui.callout({ label: 'KIÊN TRÌ', targetX: 132, targetY: 122, labelX: 112, labelY: 100, color: '#fff0a8' });
  }
  vignette(gfx);
}

function drawQuestionScene(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawSummit(buf, state);
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2 + t * 0.4;
    buf.drawLine(116 + Math.cos(a) * 30, 142 + Math.sin(a) * 30, 116 + Math.cos(a) * 38, 142 + Math.sin(a) * 38, '#eaffd0', 2, 0.8);
  }
  drawBottle(buf, gfx, p, 116, 142 + Math.sin(t * 2.4) * 2, 1.4, t);
  for (const s of gfx.particleBurst({ seed: `${seed}:shine`, t: beatProgress * 1.4, originX: 116, originY: 142, count: 22, speed: 42, gravity: 8, life: 1.5, spread: Math.PI * 2, baseAngle: 0 })) buf.fillRect(Math.round(s.x), Math.round(s.y), 2, 2, '#fff0a8', s.alpha);
  drawCultivator(buf, state, { x: 54, y: 212, talking: state.isSpeaking, expression: beatProgress < 0.4 ? 'neutral' : 'happy', pose: 'point', rim: '#fff0a8' });
  vignette(gfx);
  if (showCallouts) state.ui.callout({ label: 'KHOE HAY GIẤU?', targetX: 116, targetY: 120, labelX: 88, labelY: 82, color: '#a4f5bc' });
}

// ---------------------------------------------------------------------------
// Episode
// ---------------------------------------------------------------------------

const talent = (from, to) => [{ label: 'TƯ CHẤT', from, to, color: '#f77ea3' }];
const power = (from, to) => [{ label: 'TU VI', from, to, color: '#a4f5bc' }];

export const episode = {
  scenes: [
    {
      id: 'talent-test',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'PHÀM NHÂN TU TIÊN' },
      meters: talent(0.6, 0.12),
      dialogue: 'TƯ CHẤT TỆ THẾ NÀY MÀ CŨNG ĐÒI THÀNH TIÊN Á?!',
      ttsText: 'Tư chất tệ thế này mà cũng đòi thành tiên á?',
      minDuration: 3.4,
      sfxCues: [{ at: 0.1, name: 'pulse' }, { at: 0.45, name: 'alert' }],
      draw: drawTestScene,
    },
    {
      id: 'four-roots',
      transitionIn: 'zoom_dive',
      hudTime: { icon: 'pause', label: 'NGỤY LINH CĂN' },
      meters: [],
      dialogue: 'HÀN LẬP CÓ TỚI BỐN LINH CĂN. NGHE OAI, MÀ LÀ HÀNG DỞ!',
      ttsText: 'Hàn Lập có tới bốn linh căn. Nghe oai, mà là hàng dở!',
      minDuration: 4,
      sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }, { at: 0.2, name: 'spark' }, { at: 0.55, name: 'crack' }],
      draw: drawRootsScene,
    },
    {
      id: 'turtle-race',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'ff', label: 'TỐC ĐỘ TU LUYỆN' },
      meters: [],
      dialogue: 'NGƯỜI TA MỘT HAI LINH CĂN BAY VÈO, ANH THÌ BÒ NHƯ RÙA.',
      ttsText: 'Người ta một hai linh căn bay vèo, anh thì bò như rùa.',
      minDuration: 3.8,
      sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }, { at: 0.6, name: 'pop' }],
      draw: drawRaceScene,
    },
    {
      id: 'moon-bottle',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'moonlight',
          hudTime: { icon: 'clock', label: 'ĐÊM TRĂNG' },
          meters: [],
          dialogue: 'NHƯNG ANH NHẶT ĐƯỢC CHIẾC BÌNH BIẾT HỨNG ÁNH TRĂNG.',
          ttsText: 'Nhưng anh nhặt được chiếc bình biết hứng ánh trăng.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.3, name: 'spark' }, { at: 0.7, name: 'ding' }],
        },
        {
          id: 'ripen',
          hudTime: { icon: 'ff', label: 'THÚC CHÍN' },
          meters: [{ label: 'TUỔI THUỐC', from: 0.05, to: 1, color: '#a4f5bc' }],
          dialogue: 'NHỎ GIỌT DỊCH XANH VÀO, LINH DƯỢC CHÍN NHANH VÙN VỤT.',
          ttsText: 'Nhỏ giọt dịch xanh vào, linh dược chín nhanh vùn vụt.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.2, name: 'pop' }, { at: 0.6, name: 'ding' }],
        },
        {
          id: 'pills',
          hudTime: { icon: 'play', label: 'LUYỆN ĐAN' },
          meters: power(0.12, 0.6),
          dialogue: 'THIẾU TƯ CHẤT THÌ BÙ BẰNG ĐAN DƯỢC. ĂN CẢ ĐỐNG LUÔN!',
          ttsText: 'Thiếu tư chất thì bù bằng đan dược. Ăn cả đống luôn!',
          minDuration: 3.8,
          sfxCues: [{ at: 0.1, name: 'pop' }, { at: 0.35, name: 'pop' }, { at: 0.6, name: 'pop' }],
        },
      ],
      draw(buf, state) {
        [drawMoonlight, drawRipenScene, drawPillScene][state.beatIndex](buf, state);
      },
    },
    {
      id: 'run-away',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'ff', label: 'BÍ KÍP SỐNG SÓT' },
      meters: [],
      dialogue: 'CÓ BÁU VẬT THÌ GIẤU KỸ. ĐÁNH KHÔNG LẠI THÌ CHẠY!',
      ttsText: 'Có báu vật thì giấu kỹ. Đánh không lại thì chạy!',
      minDuration: 3.8,
      sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }, { at: 0.4, name: 'jab' }, { at: 0.75, name: 'jab' }],
      draw: drawEscapeScene,
    },
    {
      id: 'summit',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'lesson',
          hudTime: { icon: 'play', label: 'BÀI HỌC' },
          meters: power(0.6, 1),
          dialogue: 'CÓ CƠ DUYÊN, BIẾT CẨN THẬN, CHỊU KIÊN TRÌ: PHÀM NHÂN CŨNG THÀNH TIÊN.',
          ttsText: 'Có cơ duyên, biết cẩn thận, chịu kiên trì: phàm nhân cũng thành tiên.',
          minDuration: 4.4,
          sfxCues: [{ at: 0.08, name: 'pop' }, { at: 0.3, name: 'pop' }, { at: 0.52, name: 'pop' }, { at: 0.8, name: 'ding' }],
        },
        {
          id: 'question',
          hudTime: { icon: 'pause', label: 'CÒN BẠN?' },
          meters: [],
          dialogue: 'NHẶT ĐƯỢC BÌNH NÀY, BẠN SẼ KHOE HAY GIẤU?',
          ttsText: 'Nhặt được bình này, bạn sẽ khoe hay giấu?',
          minDuration: 3.4,
          sfxCues: [{ at: 0.4, name: 'spark' }],
        },
      ],
      draw(buf, state) {
        if (state.beatIndex === 0) drawLessonScene(buf, state);
        else drawQuestionScene(buf, state);
      },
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
        drawQuestionScene(buf, { ...state, beatProgress: 0.95 }, { showCallouts: false });
      },
    },
  ],
};
