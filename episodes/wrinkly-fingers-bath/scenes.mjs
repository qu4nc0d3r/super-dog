/**
 * Episode (Vietnamese): "Vì sao ngâm nước lâu ngón tay lại nhăn?"
 * Bathtub hook, the sponge myth, the nerve clue, a dive into a shrinking fingertip, the marble
 * test and the unsettled debate about it, drying off, and a glitch_rewind loop.
 * Pure stateless seek(t) PixelBuffer(180x320) art: no Math.random(), no cross-frame state.
 *
 * Facts: denervated fingers do not wrinkle and wrinkling follows vasoconstriction (PubMed 12826076,
 * doi 10.1007/s10286-004-0172-4). Wet-object handling: helped in Kareklas 2013 (PubMed 23302867),
 * no benefit in Haseleu 2014 (PubMed 24416318).
 */

import { clamp, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { seededValue } from '../../engine/core/random.mjs';
import { ditherFill } from '../../engine/gfx/pixel-buffer.mjs';
import { drawSolid, ellipsePoints, limbPolygons, smoothClosedPath } from '../../engine/gfx/shading.mjs';

const tone = (shadow, mid, highlight) => Object.freeze({ shadow, mid, highlight });

const SKIN = tone('#d98a78', '#f5bd9c', '#ffe0c2');
const PULP = tone('#a83e58', '#e07482', '#ffb0a8');
const BONE = tone('#a08c86', '#ddd0bf', '#fffaf0');
const VESSEL = tone('#7d1630', '#d6334a', '#ff8a80');
const NERVE = tone('#a8641c', '#f0b93a', '#fff0a0');
const TUB = tone('#8296bd', '#d3def0', '#ffffff');
const CHROME = tone('#4a5f7a', '#9eb6cf', '#eef6ff');
const SPONGE = tone('#b8741e', '#f2c04a', '#fff2a0');
const WOOD = tone('#4a2a34', '#83503f', '#bd8058');
const PAPER = tone('#9aa6cc', '#e4eaf8', '#ffffff');
const TOWEL = tone('#235a72', '#37929f', '#7fd8cf');
const MARBLES = [tone('#1d6b8c', '#3fb6d8', '#c4f6ff'), tone('#8c2f5a', '#e0609a', '#ffc4dc'), tone('#3b7d3a', '#74c45a', '#dcffb0')];

const CROSS = ['RR.....RR', 'RRR...RRR', '.RRR.RRR.', '..RRRRR..', '...RRR...', '..RRRRR..', '.RRR.RRR.', 'RRR...RRR', 'RR.....RR'];
const TICK = ['.......GG', '......GGG', '.....GGG.', 'GG..GGG..', 'GGGGGG...', '.GGGG....', '..GG.....'];
const BANG = ['QQ', 'QQ', 'QQ', 'QQ', '..', 'QQ'];

function vignette(gfx) {
  gfx.ditherFill(0, 0, 180, 24, null, '#0d0818e0', 0.85);
  gfx.ditherFill(0, 24, 180, 18, null, '#120b1fcc', 0.5);
  gfx.ditherFill(0, 262, 180, 58, null, '#0d0818e0', 0.8);
}

// ---------------------------------------------------------------------------
// Bathroom
// ---------------------------------------------------------------------------

function drawBathroom(buf, gfx, p, t, seed) {
  for (let y = 0; y < 198; y += 8) gfx.ditherFill(0, y, 180, 8, '#1f4358', '#3b7f8c', y / 230);
  for (let y = 6; y < 196; y += 16) {
    buf.drawLine(0, y, 179, y, '#163243', 1, 0.8);
    buf.drawLine(0, y + 1, 179, y + 1, '#7cc4c8', 1, 0.3);
    for (let x = ((y - 6) / 16) % 2 ? 0 : 10; x < 180; x += 20) {
      buf.drawLine(x, y, x, y + 15, '#163243', 1, 0.75);
      buf.drawLine(x + 1, y + 2, x + 1, y + 14, '#7cc4c8', 1, 0.25);
      if (seededValue(`${seed}:tile`, x * 13 + y) > 0.6) {
        buf.drawLine(x + 4, y + 6, x + 7, y + 3, '#d8fbff', 1, 0.45);
        buf.blendPixel(x + 5, y + 8, '#d8fbff', 0.35);
      }
    }
  }
  gfx.ditherFill(0, 196, 180, 124, '#26364e', '#3c5470', 0.45);
  for (let y = 200; y < 320; y += 12) buf.drawLine(0, y, 179, y, '#1a263a', 1, 0.8);
  for (let x = -60; x < 240; x += 20) buf.drawLine(x, 319, 90 + (x - 90) * 0.6, 198, '#1a263a', 1, 0.5);
  for (const d of gfx.flakes({ seed: `${seed}:steam`, t, bounds: { x: 4, y: 60, w: 172, h: 130 }, count: 26, vy: -9, driftAmp: 6 })) {
    buf.fillRect(Math.round(d.x), Math.round(d.y), 2, 2, '#e6ffff', 0.35);
  }
}

/** Front of the tub, drawn over the bather's legs, with bobbing foam on the rim. */
function drawTubFront(buf, gfx, p, t) {
  gfx.groundShadow(78, 215, 72, 4);
  for (const x of [26, 130]) gfx.solid([ellipsePoints(x, 212, 6, 5)], CHROME, { outlineHex: p.outline });
  gfx.solid([smoothClosedPath([[8, 178], [148, 178], [145, 196], [134, 210], [24, 210], [11, 196]])], TUB, { outlineHex: p.outline, roundness: 14 });
  gfx.solid([[[4, 174], [152, 174], [152, 181], [4, 181]]], TUB, { outlineHex: p.outline, roundness: 3 });
  for (let i = 0; i < 15; i += 1) {
    const r = 5 + ((i * 7) % 4);
    gfx.solid([ellipsePoints(12 + i * 9.4, 173 + Math.sin(t * 2 + i * 1.3) * 1.4, r, r - 1)], PAPER, { outlineHex: i % 3 ? null : '#9aa6cc', ambient: 0.3 });
  }
  for (let i = 0; i < 6; i += 1) {
    const k = (t * 0.22 + i / 6) % 1;
    const x = 16 + i * 23 + Math.sin(t * 2 + i) * 4;
    const y = 166 - k * 60;
    buf.fillCircle(x, y, 2 + (i % 2), '#bff4ff', 0.45 * (1 - k));
    buf.blendPixel(Math.round(x - 1), Math.round(y - 1), '#ffffff', 1 - k);
  }
}

// ---------------------------------------------------------------------------
// Fingers, palm side
// ---------------------------------------------------------------------------

/** One finger of half-width `w`, from tip `y` to `y + dir * len`; dir 1 points up, -1 points down. */
function drawFinger(buf, p, x, y, w, len, wrinkle, dir = 1) {
  const at = (d) => y + dir * d;
  const path = [[-w * 0.62, w * 0.28], [0, 0], [w * 0.62, w * 0.28], [w, w], [w * 0.98, w * 2], [w * 0.93, len * 0.55], [w, len], [-w, len], [-w * 0.93, len * 0.55], [-w * 0.98, w * 2], [-w, w]];
  drawSolid(buf, [smoothClosedPath(path.map(([dx, d]) => [x + dx, at(d)]))], SKIN, { outlineHex: p.outline, ambient: 0.2 });
  const groove = (dx, d, alpha) => {
    const gx = Math.round(x + dx);
    const gy = Math.round(at(d));
    buf.blendPixel(gx, gy, '#a4505a', alpha);
    buf.blendPixel(gx + 1, gy, '#fff0da', alpha * 0.8);
  };
  // Joint crease
  for (let dx = -w * 0.7; dx < w * 0.7; dx += 1) buf.blendPixel(Math.round(x + dx), Math.round(at(w * 2.5 + Math.sin(dx * 0.3))), '#c06e66', 0.8);
  if (wrinkle > 0.05) {
    const lines = Math.max(3, Math.round(w / 3.2));
    for (let i = 0; i < lines; i += 1) {
      const base = lerp(-w * 0.7, w * 0.7, i / (lines - 1));
      const edge = Math.abs(base / w);
      const from = w * (0.3 + edge * 0.45);
      const to = from + w * 1.5 * wrinkle * (1 - edge * 0.3);
      for (let d = from; d < to; d += 1) groove(base + Math.sin(d * 0.42 + i * 1.9) * w * 0.09, d, 0.95 * wrinkle);
    }
  } else {
    for (let r = 0.25; r < 0.7; r += 0.22) {
      for (let a = 0; a < 40; a += 1) buf.blendPixel(Math.round(x + Math.cos((a / 40) * 6.283) * w * r), Math.round(at(w * 1.1 + Math.sin((a / 40) * 6.283) * w * r)), '#d08c78', 0.45);
    }
  }
}

/** Magnifier bubble showing three fingertips. */
function drawLens(gfx, p, cx, cy, wrinkle, t) {
  gfx.solid([ellipsePoints(cx, cy, 34, 34)], CHROME, { outlineHex: p.outline, roundness: 4 });
  const lens = gfx.createLayer(62, 62);
  ditherFill(lens, 0, 0, 62, 62, '#17495e', '#2a7084', 0.5);
  const bob = Math.sin(t * 4) * 1.2;
  drawFinger(lens, p, 11, 14 + bob, 10, 64, wrinkle);
  drawFinger(lens, p, 52, 12 - bob, 10, 64, wrinkle);
  drawFinger(lens, p, 31, 5 + bob * 0.5, 12, 70, wrinkle);
  for (let y = 0; y < 62; y += 1) {
    for (let x = 0; x < 62; x += 1) if (Math.hypot(x - 30.5, y - 30.5) > 30.5) lens.data[(y * 62 + x) * 4 + 3] = 0;
  }
  gfx.composite(lens, cx - 31, cy - 31);
  for (let i = 0; i < 9; i += 1) gfx.setPixel(cx - 24 + i, cy - 14 - i, '#ffffff');
}

function drawBather(buf, state, options) {
  const { gfx, palette: p, t, seed } = state;
  drawBathroom(buf, gfx, p, t, seed);
  gfx.character({ x: 50, y: 206, t, talking: state.isSpeaking, outfit: 'towel', rim: '#c4fbff', outlineHex: p.outline, ...options });
  drawTubFront(buf, gfx, p, t);
}

function drawHookScene(buf, state) {
  const { gfx, palette: p, t, beatProgress } = state;
  const wrinkle = easeOutCubic(clamp(beatProgress * 2.4, 0, 1));
  drawBather(buf, state, { expression: 'shock', pose: 'shock' });
  buf.drawLine(76, 146, 92, 134, '#ffffff');
  drawLens(gfx, p, 117, 118, wrinkle, t);
  if (wrinkle > 0.6) gfx.sprite(BANG, { Q: '#ff7a70' }, 83, 82 + Math.round(Math.sin(t * 9)), { scale: 2, outlineHex: p.outline });
  vignette(gfx);
  state.ui.callout({ label: 'NHĂN NHEO!', targetX: 120, targetY: 108, labelX: 104, labelY: 72, color: '#ffe0c2' });
}

function drawMythScene(buf, state) {
  const { gfx, palette: p, t, beatProgress } = state;
  drawBather(buf, state, { expression: 'think', pose: 'think' });
  for (const [x, y, r] of [[80, 136, 2.5], [86, 129, 4]]) gfx.solid([ellipsePoints(x, y, r, r)], PAPER, { outlineHex: p.outline });
  gfx.solid([ellipsePoints(114, 104, 37, 27, 2.6)], PAPER, { outlineHex: p.outline, roundness: 5 });
  // A sponge soaking up water and swelling: the popular guess
  const swell = lerp(0.72, 1.05, easeOutCubic(clamp(beatProgress * 2.6, 0, 1))) + Math.sin(t * 6) * 0.02;
  const w = 22 * swell;
  const h = 13 * swell;
  gfx.solid([smoothClosedPath([[114 - w, 108 - h], [114, 107 - h], [114 + w, 108 - h], [115 + w, 108], [114 + w, 108 + h], [114, 109 + h], [114 - w, 108 + h], [113 - w, 108]], 4)], SPONGE, { outlineHex: p.outline });
  for (let i = 0; i < 13; i += 1) {
    const x = 114 + (seededValue('sponge', i * 2) - 0.5) * w * 1.6;
    const y = 108 + (seededValue('sponge', i * 2 + 1) - 0.5) * h * 1.4;
    buf.fillCircle(x, y, 1 + (i % 2), SPONGE.shadow);
  }
  for (let i = 0; i < 3; i += 1) {
    const k = (t * 0.8 + i / 3) % 1;
    gfx.droplet({ x: 98 + i * 16, y: lerp(80, 94, k), size: 3, t, phase: i, outlineHex: p.outline });
  }
  if (beatProgress > 0.52) gfx.sprite(CROSS, { R: '#ff4a55' }, 101, 94, { scale: 3, outlineHex: '#ffffff' });
  vignette(gfx);
  state.ui.callout({ label: 'NHƯ BỌT BIỂN?', targetX: 116, targetY: 96, labelX: 92, labelY: 66, color: SPONGE.mid });
}

// ---------------------------------------------------------------------------
// The clue: a finger without its nerve stays smooth
// ---------------------------------------------------------------------------

function drawGlass(buf, gfx, p, x, t, finger) {
  gfx.groundShadow(x, 210, 27, 4);
  gfx.ditherFill(x - 24, 132, 48, 76, '#2f86a0', '#4bb4c6', 0.4);
  finger();
  buf.fillRect(x - 24, 132, 48, 76, '#8fe6f2', 0.2);
  for (let dx = -24; dx < 24; dx += 1) buf.fillRect(x + dx, 131 + Math.round(Math.sin(dx * 0.3 + t * 3)), 1, 2, '#e4ffff', 0.85);
  for (let i = 0; i < 6; i += 1) {
    const k = (t * 0.4 + i / 6) % 1;
    buf.fillCircle(x - 19 + ((i * 17) % 40), 204 - k * 68, 1, '#e4ffff', 0.7);
  }
  for (const s of [-1, 1]) {
    buf.fillRect(x + s * 25 - 1, 118, 3, 91, '#cfeaf4', 0.8);
    buf.drawLine(x + s * 27, 118, x + s * 27, 209, p.outline);
  }
  buf.fillRect(x - 26, 207, 53, 4, '#cfeaf4');
  buf.drawLine(x - 26, 211, x + 26, 211, p.outline);
  buf.fillRect(x - 20, 140, 2, 40, '#ffffff', 0.55);
}

function drawClueScene(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  gfx.ditherFill(0, 0, 180, 110, '#1b1a3d', '#2c2c5e', 0.5);
  gfx.ditherFill(0, 110, 180, 90, '#2c2c5e', '#414480', 0.5);
  for (let x = 8; x < 180; x += 20) for (let y = 54; y < 200; y += 20) buf.blendPixel(x, y, '#8f94e0', 0.5);
  for (const f of gfx.flakes({ seed: `${seed}:lab`, t, bounds: { x: 0, y: 50, w: 180, h: 140 }, count: 20, vy: -5, driftAmp: 5 })) buf.blendPixel(Math.round(f.x), Math.round(f.y), '#c9ccff', 0.6);
  gfx.solid([[[-6, 206], [186, 206], [186, 222], [-6, 222]]], WOOD, { outlineHex: p.outline, roundness: 4 });
  gfx.ditherFill(0, 222, 180, 98, '#3a2230', '#4c2e38', 0.4);

  const wrinkle = easeOutCubic(clamp(beatProgress * 2, 0, 1));
  for (const [x, cut] of [[44, false], [116, true]]) {
    drawGlass(buf, gfx, p, x, t, () => {
      drawFinger(buf, p, x, 198, 15, 230, cut ? 0 : wrinkle, -1);
      const line = (y0, y1) => gfx.solid(limbPolygons([[x - 2, y0], [x + 2, (y0 + y1) / 2], [x, y1]], 4, 4), cut ? tone('#4a4560', '#7d7896', '#b3b0c8') : NERVE, { outlineHex: p.outline });
      if (cut) {
        line(94, 112);
        line(124, 150);
      } else {
        line(94, 150);
        const k = (t * 1.4) % 1;
        buf.fillCircle(x, lerp(96, 148, k), 3, '#ffffff', 0.9);
      }
    });
  }
  gfx.sprite(CROSS, { R: '#ff4a55' }, 107, 109, { scale: 2, outlineHex: '#ffffff' });
  vignette(gfx);
  state.ui.callout({ label: 'CÒN THẦN KINH', targetX: 44, targetY: 104, labelX: 10, labelY: 72, color: NERVE.mid });
  state.ui.callout({ label: 'MẤT THẦN KINH', targetX: 118, targetY: 100, labelX: 90, labelY: 72, color: '#b3b0c8' });
  state.ui.callout({ label: 'VẪN PHẲNG', targetX: 116, targetY: 190, labelX: 94, labelY: 160, color: '#8fe6f2' });
}

// ---------------------------------------------------------------------------
// Inside the fingertip
// ---------------------------------------------------------------------------

const TIP_X = 82;
const TIP_Y = 146;

/** Fingertip silhouette in section; `shrink` pulls it in and ruffles its edge. */
function tipOutline(inset, shrink, ruffle) {
  const path = [];
  for (let i = 0; i <= 64; i += 1) {
    const a = Math.PI + (i / 64) * Math.PI;
    const fold = ruffle * shrink * (3.4 * Math.sin(i * 1.18) - 2.5);
    const r = 1 + (fold - inset - shrink * 3) / 58;
    path.push([TIP_X + Math.cos(a) * 58 * r, TIP_Y + Math.sin(a) * 66 * r]);
  }
  const side = 58 - inset - shrink * 3;
  for (let y = 156; y < 330; y += 6) path.push([TIP_X + side + ruffle * shrink * 2.4 * Math.sin(y * 0.55), y]);
  for (let y = 326; y > 150; y -= 6) path.push([TIP_X - side + ruffle * shrink * 2.4 * Math.sin(y * 0.55), y]);
  return path;
}

function drawFingertip(buf, state, { shrink, signal, showBrainOrder }) {
  const { gfx, palette: p, t, seed } = state;
  // Bath water around the finger
  for (let y = 0; y < 320; y += 16) gfx.ditherFill(0, y, 180, 16, '#1c5f7c', '#3aa0b4', 0.6 - y / 640);
  for (let i = 0; i < 16; i += 1) {
    const k = (t * (0.12 + (i % 4) * 0.04) + i / 16) % 1;
    const bx = seededValue(`${seed}:bubble`, i) * 178;
    buf.fillCircle(bx, 230 - k * 190, 1 + (i % 3), '#bff4ff', 0.4);
    buf.blendPixel(Math.round(bx - 1), Math.round(229 - k * 190), '#ffffff', 0.8);
  }

  gfx.solid([tipOutline(0, shrink, 1)], SKIN, { outlineHex: p.outline, roundness: 7 });
  gfx.solid([tipOutline(9, shrink * 1.7, 0.55)], PULP, { outlineHex: '#8c3048', roundness: 18 });
  // Fatty lobules give the pulp its texture
  for (let i = 0; i < 46; i += 1) {
    const x = TIP_X + (seededValue(`${seed}:fat`, i * 2) - 0.5) * 82 * (1 - shrink * 0.12);
    const y = 112 + seededValue(`${seed}:fat`, i * 2 + 1) * 108;
    buf.fillCircle(x, y, 2 + (i % 2), '#ffc2b0', 0.35);
    buf.blendPixel(Math.round(x - 1), Math.round(y - 1), '#fff0e0', 0.6);
  }
  gfx.solid([smoothClosedPath([[TIP_X - 11, 142], [TIP_X, 135], [TIP_X + 11, 142], [TIP_X + 8, 165], [TIP_X + 10, 330], [TIP_X - 10, 330], [TIP_X - 8, 165]])], BONE, { outlineHex: p.outline });

  // Two arteries squeezing shut, with red cells slowing down inside
  const half = lerp(7, 2.4, shrink);
  for (const s of [-1, 1]) {
    const pts = [[TIP_X + s * 25, 330], [TIP_X + s * 25, 190], [TIP_X + s * 26, 140], [TIP_X + s * 13, 112]];
    gfx.solid(limbPolygons(pts, half * 2, half * 1.5), VESSEL, { outlineHex: p.outline });
    for (let i = 0; i < 7; i += 1) {
      const k = (t * lerp(0.42, 0.12, shrink) + i / 7) % 1;
      const y = lerp(226, 122, k);
      const x = y > 140 ? TIP_X + s * 25.5 : TIP_X + s * lerp(13, 26, (y - 112) / 28);
      buf.fillCircle(x, y, Math.max(1, half * 0.42), '#ffb0a0');
    }
    // Arrows pressing on the vessel walls
    if (signal > 0.5 && !showBrainOrder) {
      for (const side of [-1, 1]) {
        const gap = half + 3 + ((t * 5) % 4);
        const ax = Math.round(TIP_X + s * 25 + side * gap);
        for (let r = 0; r < 4; r += 1) buf.fillRect(side > 0 ? ax + r : ax - r, 176 - r, 1, r * 2 + 1, '#fff0a0');
      }
    }
  }

  // Nerve branch wrapping toward each vessel
  gfx.solid(limbPolygons([[TIP_X + 1, 330], [TIP_X + 1, 200], [TIP_X, 172], [TIP_X - 1, 152]], 6, 4), NERVE, { outlineHex: p.outline });
  for (const s of [-1, 1]) gfx.solid(limbPolygons([[TIP_X, 172], [TIP_X + s * 10, 158], [TIP_X + s * 20, 152]], 3.6, 2.6), NERVE, { outlineHex: p.outline });
  if (signal > 0) {
    for (let i = 0; i < 4; i += 1) {
      const k = (t * 0.9 + i / 4) % 1;
      const y = lerp(222, 172, Math.min(1, k * 1.6));
      const out = Math.max(0, (k - 0.62) / 0.38);
      for (const s of out > 0 ? [-1, 1] : [0]) {
        const x = TIP_X + s * out * 20;
        const yy = y - out * 20;
        buf.fillCircle(x, yy, 2.4, '#fff0a0');
        buf.fillRect(Math.round(x), Math.round(yy), 1, 1, '#ffffff');
      }
    }
  }
}

function drawOrderScene(buf, state) {
  const { gfx, palette: p, t, beatProgress } = state;
  const signal = beatProgress > 0.4 ? 0.4 : 0;
  drawFingertip(buf, state, { shrink: 0, signal, showBrainOrder: true });
  // Water slipping in through the sweat ducts
  for (let i = 0; i < 5; i += 1) {
    const a = Math.PI * (1.18 + i * 0.16);
    const k = (t * 0.55 + i * 0.23) % 1;
    for (let r = 47; r < 60; r += 1) buf.fillRect(Math.round(TIP_X + Math.cos(a) * r + Math.sin(r * 0.9)), Math.round(TIP_Y + Math.sin(a) * r * 1.13), 2, 1, '#8c4a4e');
    const r = lerp(74, 44, k);
    gfx.droplet({ x: TIP_X + Math.cos(a) * r, y: TIP_Y + Math.sin(a) * r * 1.13, size: 4, t, phase: i, outlineHex: p.outline });
  }
  vignette(gfx);
  state.ui.callout({ label: 'LỖ MỒ HÔI', targetX: 108, targetY: 92, labelX: 104, labelY: 66, color: '#8fe6f2' });
  state.ui.callout({ label: 'THẦN KINH', targetX: TIP_X, targetY: 188, labelX: 12, labelY: 200, color: NERVE.mid });
}

function drawShrinkScene(buf, state, collapsed) {
  const { gfx, beatProgress } = state;
  const shrink = collapsed ? lerp(0.55, 1, easeOutCubic(clamp(beatProgress * 2.2, 0, 1))) : 0.55 * easeOutCubic(clamp((beatProgress - 0.08) * 2, 0, 1));
  drawFingertip(buf, state, { shrink, signal: 1, showBrainOrder: collapsed });
  if (collapsed) {
    const k = (state.t * 0.9) % 1;
    for (const a of [1.2, 1.35, 1.5, 1.65, 1.8]) {
      const r = lerp(76, 64, k);
      const x = TIP_X + Math.cos(Math.PI * a) * r;
      const y = TIP_Y + Math.sin(Math.PI * a) * r * 1.13;
      buf.drawLine(x, y, x - Math.cos(Math.PI * a) * 7, y - Math.sin(Math.PI * a) * 7, '#ffffff', 2);
    }
    state.ui.callout({ label: 'DA LÕM XUỐNG', targetX: 112, targetY: 100, labelX: 90, labelY: 66, color: '#ffe0c2' });
  } else {
    state.ui.callout({ label: 'MẠCH MÁU CO', targetX: 107, targetY: 170, labelX: 90, labelY: 198, color: VESSEL.highlight });
    state.ui.callout({ label: 'THỊT XẸP LẠI', targetX: 60, targetY: 118, labelX: 12, labelY: 72, color: PULP.highlight });
  }
  vignette(gfx);
}

// ---------------------------------------------------------------------------
// The marble test and the debate
// ---------------------------------------------------------------------------

function drawLab(buf, gfx, p, t, seed) {
  gfx.ditherFill(0, 0, 180, 120, '#1d2a48', '#2f4670', 0.45);
  gfx.ditherFill(0, 120, 180, 76, '#2f4670', '#43608c', 0.45);
  for (let x = 10; x < 180; x += 34) gfx.ditherFill(x, 40, 14, 154, null, '#6f94c455', 0.4);
  // Shelf with flasks
  gfx.solid([[[6, 104], [158, 104], [158, 109], [6, 109]]], WOOD, { outlineHex: p.outline, roundness: 2 });
  for (let i = 0; i < 6; i += 1) {
    const x = 18 + i * 25;
    const c = MARBLES[i % 3];
    gfx.solid([[[x - 2, 90], [x + 2, 90], [x + 2, 95], [x + 7, 103], [x - 7, 103], [x - 2, 95]]], c, { outlineHex: p.outline });
    const k = (t * 0.6 + i * 0.2) % 1;
    buf.fillCircle(x + Math.sin(t * 3 + i) * 2, 88 - k * 12, 1, c.highlight, 1 - k);
  }
  gfx.ditherFill(0, 196, 180, 124, '#232b44', '#36435f', 0.45);
  for (let y = 204; y < 320; y += 14) buf.drawLine(0, y, 179, y, '#171d30', 1, 0.8);
  for (const f of gfx.flakes({ seed: `${seed}:dust`, t, bounds: { x: 0, y: 60, w: 180, h: 130 }, count: 14, vy: -4, driftAmp: 4 })) buf.blendPixel(Math.round(f.x), Math.round(f.y), '#dfe9ff', 0.5);
}

/** One contestant's lane: marbles hop from a water bowl into a tray at `rate` per second. */
function drawLane(buf, gfx, p, y, wrinkle, rate, sceneTime, t) {
  gfx.ditherFill(8, y - 42, 144, 50, '#141a30', '#202a48', 0.5);
  buf.drawLine(8, y - 42, 151, y - 42, '#6f94c4', 1, 0.6);
  gfx.solid([[[8, y + 4], [152, y + 4], [152, y + 10], [8, y + 10]]], WOOD, { outlineHex: p.outline, roundness: 3 });
  // Bowl of water, tray
  gfx.solid([smoothClosedPath([[14, y - 14], [58, y - 14], [53, y + 2], [36, y + 5], [19, y + 2]])], tone('#2a7c98', '#56bcd0', '#d4fbff'), { outlineHex: p.outline });
  for (let i = 0; i < 6; i += 1) gfx.solid([ellipsePoints(21 + i * 6, y - 13 + Math.sin(t * 3 + i), 3.4, 3.4)], MARBLES[i % 3], { outlineHex: p.outline });
  gfx.solid([[[104, y - 6], [148, y - 6], [145, y + 5], [107, y + 5]]], WOOD, { outlineHex: p.outline, roundness: 3 });
  const phase = sceneTime * rate;
  const done = Math.min(8, Math.floor(phase));
  for (let i = 0; i < done; i += 1) gfx.solid([ellipsePoints(110 + (i % 5) * 8 + (i > 4 ? 4 : 0), y - (i > 4 ? 14 : 8), 3.6, 3.6)], MARBLES[i % 3], { outlineHex: p.outline });
  // Two fingertips carrying the current marble along an arc
  const k = phase % 1;
  const go = clamp(k / 0.6, 0, 1);
  const back = clamp((k - 0.6) / 0.4, 0, 1);
  const u = go < 1 ? go : 1 - back;
  const x = lerp(38, 124, u);
  const hy = y - 17 - Math.sin(u * Math.PI) * 12;
  if (go < 1) gfx.solid([ellipsePoints(x, hy + 2, 4.2, 4.2)], MARBLES[done % 3], { outlineHex: p.outline });
  for (const s of [-1, 1]) drawFinger(buf, p, x + s * 8, hy + 6, 5, 26, wrinkle, -1);
  gfx.solid([smoothClosedPath([[x - 14, hy - 14], [x - 13, hy - 24], [x, hy - 28], [x + 13, hy - 24], [x + 14, hy - 14], [x, hy - 11]])], SKIN, { outlineHex: p.outline, ambient: 0.2 });
  gfx.solid([[[x - 9, hy - 34], [x + 9, hy - 34], [x + 10, hy - 24], [x - 10, hy - 24]]], PAPER, { outlineHex: p.outline, roundness: 3 });
  if (go < 1) for (let i = 0; i < 2; i += 1) buf.fillRect(Math.round(x - 2 + i * 4), Math.round(hy + 9 + ((t * 14 + i * 3) % 7)), 1, 2, '#bff4ff');
}

function drawTestScene(buf, state) {
  const { gfx, palette: p, t, sceneTime, seed } = state;
  drawLab(buf, gfx, p, t, seed);
  drawLane(buf, gfx, p, 136, 1, 1.25, sceneTime, t);
  drawLane(buf, gfx, p, 200, 0, 0.8, sceneTime, t);
  vignette(gfx);
  state.ui.callout({ label: 'TAY NHĂN', targetX: 30, targetY: 122, labelX: 12, labelY: 80, color: '#b8ff9e' });
  state.ui.callout({ label: 'TAY PHẲNG', targetX: 30, targetY: 186, labelX: 12, labelY: 152, color: '#ffc4dc' });
}

function drawDebateScene(buf, state) {
  const { gfx, palette: p, t, seed } = state;
  drawLab(buf, gfx, p, t, seed);
  const turn = Math.floor(t * 1.4) % 2;
  gfx.character({ x: 42, y: 213, t, view: 'right', talking: turn === 0, expression: turn === 0 ? 'happy' : 'neutral', pose: turn === 0 ? 'point' : 'idle', outfit: 'labcoat', hairStyle: 'bob', hair: 'brown', rim: '#a9d8ff', outlineHex: p.outline });
  gfx.character({ x: 118, y: 213, t, seed: 1.7, view: 'left', talking: turn === 1, expression: turn === 1 ? 'disgust' : 'neutral', pose: turn === 1 ? 'point' : 'idle', outfit: 'labcoat', hairStyle: 'short', hair: 'black', skin: 'tan', rim: '#a9d8ff', outlineHex: p.outline });
  for (const [x, tail, art, map, on] of [[46, 50, TICK, { G: '#3fae4a' }, turn === 0], [114, 110, CROSS, { R: '#e0364a' }, turn === 1]]) {
    const y = 100 + (on ? Math.round(Math.sin(t * 8)) : 2);
    gfx.solid([ellipsePoints(x, y, 23, 17, 2.6), [[tail - 4, y + 13], [tail + 4, y + 13], [tail, y + 25]]], PAPER, { outlineHex: p.outline, roundness: 5 });
    gfx.sprite(art, map, x - 9, y - 8, { scale: 2, outlineHex: null });
  }
  vignette(gfx);
  state.ui.callout({ label: 'CÓ ÍCH!', targetX: 46, targetY: 86, labelX: 12, labelY: 66, color: '#b8ff9e' });
  state.ui.callout({ label: 'CHƯA CHẮC!', targetX: 114, targetY: 86, labelX: 100, labelY: 66, color: '#ff9a94' });
}

// ---------------------------------------------------------------------------
// Drying off
// ---------------------------------------------------------------------------

function drawDryScene(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawBathroom(buf, gfx, p, t, seed);
  // Towel rail
  buf.fillRect(8, 96, 46, 3, CHROME.mid);
  buf.fillRect(8, 98, 46, 1, CHROME.shadow);
  gfx.solid([smoothClosedPath([[14, 94], [44, 94], [45, 140 + Math.sin(t * 2)], [30, 143], [13, 140]], 4)], TOWEL, { outlineHex: p.outline, roundness: 6 });
  for (const y of [126, 130]) buf.fillRect(16, y, 27, 1, '#c8fff0');
  gfx.character({ x: 58, y: 213, t, talking: state.isSpeaking, expression: 'happy', pose: 'wave', rim: '#c4fbff', outlineHex: p.outline });
  drawLens(gfx, p, 117, 130, 1 - easeOutCubic(clamp(beatProgress * 1.8, 0, 1)), t);
  for (const s of gfx.particleBurst({ seed: `${seed}:shine`, t: beatProgress * 1.4, originX: 117, originY: 130, count: 22, speed: 40, gravity: 10, life: 1.5, spread: Math.PI * 2, baseAngle: 0 })) {
    buf.fillRect(Math.round(s.x), Math.round(s.y), 2, 2, s.size > 1 ? '#ffe45e' : '#7ce0d3', s.alpha);
  }
  vignette(gfx);
  if (showCallouts) state.ui.callout({ label: 'PHẲNG LẠI RỒI', targetX: 118, targetY: 116, labelX: 92, labelY: 82, color: '#7ce0d3' });
}

// ---------------------------------------------------------------------------
// Episode
// ---------------------------------------------------------------------------

const wrinkleMeter = (from, to) => [{ label: 'ĐỘ NHĂN', from, to, color: '#f5bd9c' }];
const bloodMeter = (from, to) => [{ label: 'MÁU TỚI TAY', from, to, color: '#d6334a' }];

export const episode = {
  scenes: [
    {
      id: 'wrinkle-hook',
      transitionIn: 'none',
      hudTime: { icon: 'clock', label: 'TẮM LÂU' },
      meters: wrinkleMeter(0.05, 1),
      dialogue: 'ỦA, MỚI NGÂM NƯỚC CHÚT MÀ TAY NHĂN NHƯ CỤ GIÀ?!',
      ttsText: 'Ủa, mới ngâm nước chút mà tay nhăn như cụ già?',
      minDuration: 3.6,
      sfxCues: [{ at: 0.08, name: 'pop' }, { at: 0.35, name: 'alert' }],
      draw: drawHookScene,
    },
    {
      id: 'sponge-myth',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'pause', label: 'TIN ĐỒN' },
      meters: [],
      dialogue: 'NHIỀU NGƯỜI NGHĨ DA HÚT NƯỚC NÊN NỞ RA. CHƯA ĐÚNG!',
      ttsText: 'Nhiều người nghĩ da hút nước nên nở ra. Chưa đúng!',
      minDuration: 3.8,
      sfxCues: [{ at: 0.1, name: 'pop' }, { at: 0.52, name: 'crack' }],
      draw: drawMythScene,
    },
    {
      id: 'nerve-clue',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'play', label: 'MANH MỐI' },
      meters: [],
      dialogue: 'NGÓN TAY BỊ ĐỨT THẦN KINH THÌ NGÂM MÃI VẪN KHÔNG NHĂN.',
      ttsText: 'Ngón tay bị đứt thần kinh thì ngâm mãi vẫn không nhăn.',
      minDuration: 4,
      sfxCues: [{ at: 0.3, name: 'spark' }, { at: 0.7, name: 'ding' }],
      draw: drawClueScene,
    },
    {
      id: 'inside-fingertip',
      transitionIn: 'zoom_dive',
      beats: [
        {
          id: 'order',
          hudTime: { icon: 'play', label: 'TRONG NGÓN TAY' },
          meters: bloodMeter(1, 1),
          dialogue: 'NƯỚC NGẤM QUA LỖ MỒ HÔI, THẦN KINH LIỀN PHÁT LỆNH.',
          ttsText: 'Nước ngấm qua lỗ mồ hôi, thần kinh liền phát lệnh.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }, { at: 0.42, name: 'pulse' }],
        },
        {
          id: 'squeeze',
          hudTime: { icon: 'play', label: 'SIẾT LẠI' },
          meters: bloodMeter(1, 0.7),
          dialogue: 'MẠCH MÁU CO LẠI, PHẦN THỊT ĐẦU NGÓN TAY XẸP BỚT.',
          ttsText: 'Mạch máu co lại, phần thịt đầu ngón tay xẹp bớt.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.15, name: 'jab' }],
        },
        {
          id: 'collapse',
          hudTime: { icon: 'play', label: 'NHĂN!' },
          meters: wrinkleMeter(0.3, 1),
          dialogue: 'LỚP DA BÊN NGOÀI BỊ KÉO LÕM THEO. THẾ LÀ NHĂN!',
          ttsText: 'Lớp da bên ngoài bị kéo lõm theo. Thế là nhăn!',
          minDuration: 3.6,
          sfxCues: [{ at: 0.4, name: 'crack' }, { at: 0.75, name: 'ding' }],
        },
      ],
      draw(buf, state) {
        if (state.beatIndex === 0) drawOrderScene(buf, state);
        else drawShrinkScene(buf, state, state.beatIndex === 2);
      },
    },
    {
      id: 'grip-science',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'marbles',
          hudTime: { icon: 'ff', label: 'THÍ NGHIỆM' },
          meters: [],
          dialogue: 'CÓ THÍ NGHIỆM THẤY TAY NHĂN GẮP BI ƯỚT NHANH HƠN,',
          ttsText: 'Có thí nghiệm thấy tay nhăn gắp bi ướt nhanh hơn,',
          minDuration: 4,
          sfxCues: [{ at: 0.2, name: 'pop' }, { at: 0.5, name: 'pop' }],
        },
        {
          id: 'debate',
          hudTime: { icon: 'pause', label: 'CÃI NHAU' },
          meters: [],
          dialogue: 'NHƯNG NHÓM KHÁC LẠI KHÔNG THẤY. KHOA HỌC CÒN ĐANG CÃI!',
          ttsText: 'Nhưng nhóm khác lại không thấy. Khoa học còn đang cãi!',
          minDuration: 4,
          sfxCues: [{ at: 0.1, name: 'alert' }],
        },
      ],
      draw(buf, state) {
        if (state.beatIndex === 0) drawTestScene(buf, state);
        else drawDebateScene(buf, state);
      },
    },
    {
      id: 'dry-off',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'clock', label: 'LAU KHÔ' },
      meters: wrinkleMeter(1, 0.05),
      dialogue: 'YÊN TÂM, LAU KHÔ MỘT LÚC LÀ TAY LẠI PHẲNG!',
      ttsText: 'Yên tâm, lau khô một lúc là tay lại phẳng!',
      minDuration: 3.4,
      sfxCues: [{ at: 0.5, name: 'ding' }],
      draw(buf, state) {
        drawDryScene(buf, state);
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
        drawDryScene(buf, { ...state, beatProgress: 0.95 }, { showCallouts: false });
      },
    },
  ],
};
