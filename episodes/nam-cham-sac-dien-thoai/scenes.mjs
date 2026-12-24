/**
 * Episode (Vietnamese): "Nam châm sạc được điện thoại? Sự thật là..."
 * Original script and art; topic inspired by a bench test from the welder Rami Kaed, who rebuilt the
 * viral setup and got no charge.
 * Pure stateless seek(t) PixelBuffer(180x320) art: no Math.random(), no cross-frame state.
 *
 * Facts: Faraday's law, a voltage is induced only while the magnetic flux through a coil changes, so
 * a magnet at rest beside a wire gives none. Generators keep a magnet and coils in relative motion.
 * How any given clip was faked is unknown, so the script only says what it could be.
 */

import { clamp, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { ellipsePoints, limbPolygons, smoothClosedPath } from '../../engine/gfx/shading.mjs';
import {
  CROSS, PAPER, RED, RUBBER, STEEL, TICK, WOOD,
  drawPixelText, drawVignette, drawWorkshop, pixelTextWidth, tone,
} from '../../engine/gfx/workshop.mjs';

const COPPER = tone('#8c3d18', '#dc7a35', '#ffc68a');
const BLUE = tone('#1d4f9c', '#3f8ce8', '#b4dcff');
const GREEN = tone('#1f7a44', '#43c46a', '#c0ffcc');
const BOLT = ['...YY', '..YY.', '.YY..', 'YYYYY', '..YY.', '.YY..', 'YY...'];

const ramp = (v, from, to) => easeOutCubic(clamp((v - from) / (to - from), 0, 1));

function drawLead(state, options) {
  const { gfx, palette: p, t } = state;
  gfx.character({ y: 213, t, talking: state.isSpeaking, rim: '#9fe8ff', outlineHex: p.outline, ...options });
}

function drawBench(buf, gfx, p, y) {
  gfx.solid([[[-6, y], [186, y], [186, y + 10], [-6, y + 10]]], WOOD, { outlineHex: p.outline, roundness: 4 });
  gfx.ditherFill(0, y + 11, 180, 320 - y, '#2b1d22', '#4a3230', 0.4);
  for (let x = 12; x < 180; x += 46) buf.drawLine(x, y + 12, x, 319, '#1d1418', 1, 0.8);
}

/** Phone standing upright, (x, y) = centre bottom. `level` 0..1, `on` lights the screen. */
function drawPhone(buf, state, x, y, { level = 0, on = true, charging = false, s = 1 } = {}) {
  const { gfx, palette: p, t } = state;
  const [w, h] = [34 * s, 62 * s];
  gfx.solid([smoothClosedPath([[x - w / 2, y - h + 3], [x - w / 2 + 3, y - h], [x + w / 2 - 3, y - h], [x + w / 2, y - h + 3], [x + w / 2, y - 3], [x + w / 2 - 3, y], [x - w / 2 + 3, y], [x - w / 2, y - 3]], 2)], RUBBER, { outlineHex: p.outline, roundness: 3 });
  const [sx, sy, sw, sh] = [Math.round(x - w / 2 + 3), Math.round(y - h + 5), Math.round(w - 6), Math.round(h - 10)];
  gfx.ditherFill(sx, sy, sw, sh, on ? '#12385a' : '#0b0f16', on ? '#1f6c8c' : '#161d28', 0.45);
  if (!on) {
    for (let i = 0; i < 10; i += 1) buf.blendPixel(sx + 3 + i, sy + 14 - i, '#8aa0b8', 0.6);
    return;
  }
  // Battery icon
  const [bx, by, bw, bh] = [Math.round(x - 8 * s), Math.round(y - h * 0.72), Math.round(16 * s), Math.round(26 * s)];
  buf.fillRect(bx, by, bw, bh, '#e8f6ff');
  buf.fillRect(bx + bw / 2 - 3, by - 3, 6, 3, '#e8f6ff');
  buf.fillRect(bx + 2, by + 2, bw - 4, bh - 4, '#0d2236');
  const fill = Math.max(1, Math.round((bh - 4) * level));
  buf.fillRect(bx + 2, by + bh - 2 - fill, bw - 4, fill, level < 0.2 ? '#ff4a55' : '#4ee06a');
  if (charging && Math.sin(t * 9) > -0.4) gfx.sprite(BOLT, { Y: '#ffe45e' }, Math.round(x - 2), by + Math.round(bh / 2) - 4, { scale: 1, outlineHex: '#0d2236' });
  const text = `${Math.round(level * 100)}%`;
  drawPixelText(buf, text, x - pixelTextWidth(text) / 2, y - 14, 1, '#ffffff');
}

function drawCharger(gfx, p, x, y) {
  for (const dy of [-4, 4]) gfx.solid([[[x - 14, y + dy - 1], [x - 7, y + dy - 1], [x - 7, y + dy + 2], [x - 14, y + dy + 2]]], STEEL, { outlineHex: p.outline });
  gfx.solid([[[x - 8, y - 9], [x + 9, y - 9], [x + 11, y - 6], [x + 11, y + 6], [x + 9, y + 9], [x - 8, y + 9]]], PAPER, { outlineHex: p.outline, roundness: 5 });
}

function drawCable(gfx, p, points) {
  gfx.solid(limbPolygons(points, 3, 3), PAPER, { outlineHex: p.outline });
}

/** The viral rig: ring magnet, two bolts wound with copper, wires to a charger's prongs. */
function drawRig(buf, state, x, y) {
  const { gfx, palette: p } = state;
  gfx.solid(limbPolygons([[x - 9, y - 16], [x + 4, y - 30], [x + 24, y - 23], [x + 33, y - 10]], 2.4, 2.4), COPPER, { outlineHex: p.outline });
  gfx.solid(limbPolygons([[x + 11, y - 12], [x + 21, y - 14], [x + 33, y - 3]], 2.4, 2.4), COPPER, { outlineHex: p.outline });
  gfx.solid([ellipsePoints(x, y + 2, 25, 12)], RUBBER, { outlineHex: p.outline, roundness: 7 });
  gfx.solid([ellipsePoints(x, y, 9, 4)], WOOD, { outlineHex: p.outline });
  for (const dx of [-14, 14]) {
    gfx.solid([[[x + dx - 3, y - 20], [x + dx + 3, y - 20], [x + dx + 3, y + 1], [x + dx - 3, y + 1]]], STEEL, { outlineHex: p.outline });
    gfx.solid([[[x + dx - 6, y - 25], [x + dx + 6, y - 25], [x + dx + 6, y - 19], [x + dx - 6, y - 19]]], STEEL, { outlineHex: p.outline });
    for (let i = 0; i < 4; i += 1) gfx.solid([ellipsePoints(x + dx, y - 14 + i * 4, 5, 2)], COPPER, { outlineHex: i % 2 ? null : p.outline });
  }
  drawCharger(gfx, p, x + 46, y - 7);
}

function drawHookScene(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawWorkshop(buf, gfx, p, t, seed);
  drawLead(state, { x: 36, expression: beatProgress < 0.4 ? 'happy' : 'shock', pose: beatProgress < 0.4 ? 'wave' : 'shock' });
  gfx.solid([[[70, 178], [186, 178], [186, 188], [70, 188]], [[78, 188], [86, 188], [86, 214], [78, 214]]], WOOD, { outlineHex: p.outline, roundness: 3 });
  drawCable(gfx, p, [[150, 168], [160, 160], [156, 140], [138, 142], [128, 134]]);
  drawRig(buf, state, 94, 174);
  drawPhone(buf, state, 124, 142, { level: lerp(0.1, 0.99, clamp(beatProgress * 1.1, 0, 1)), charging: true });
  for (const q of gfx.flow({ seed: `${seed}:fake`, t, points: [[94, 160], [140, 160], [156, 148], [124, 130]], count: 12, speed: 0.6, jitter: 3 })) buf.fillRect(Math.round(q.x), Math.round(q.y), 2, 2, '#ffe45e');
  drawVignette(gfx);
  if (showCallouts) state.ui.callout({ label: 'NAM CHÂM', targetX: 92, targetY: 178, labelX: 84, labelY: 196, color: '#ffe45e' });
}

function drawTestScene(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawWorkshop(buf, gfx, p, t, seed);
  gfx.character({ x: 38, y: 213, t, view: 'right', talking: state.isSpeaking, expression: beatProgress < 0.45 ? 'think' : 'disgust', pose: 'point', hairStyle: 'short', hair: 'black', skin: 'tan', top: BLUE, rim: '#ffd9a0', outlineHex: p.outline });
  gfx.solid([[[70, 178], [186, 178], [186, 188], [70, 188]], [[78, 188], [86, 188], [86, 214], [78, 214]]], WOOD, { outlineHex: p.outline, roundness: 3 });
  drawCable(gfx, p, [[150, 168], [160, 160], [156, 140], [138, 142], [128, 134]]);
  drawRig(buf, state, 94, 174);
  drawPhone(buf, state, 124, 142, { on: false });
  if (beatProgress > 0.45) gfx.sprite(CROSS, { R: '#ff4a55' }, 111, 98 + Math.round(Math.sin(t * 7)), { scale: 3, outlineHex: '#ffffff' });
  drawVignette(gfx);
  state.ui.callout({ label: 'KHÔNG LÊN PIN', targetX: 124, targetY: 134, labelX: 84, labelY: 196, color: '#ff9a94' });
}

/** Bar magnet (red / blue) centred at (x, y), with drifting field lines. */
function drawMagnet(buf, state, x, y, fieldMotion) {
  const { gfx, palette: p, t } = state;
  for (let ring = 0; ring < 3; ring += 1) {
    const [rx, ry] = [30 + ring * 9, 13 + ring * 9];
    for (let i = 0; i < 48; i += 1) {
      if (i % 4 === 3) continue;
      const a = ((i + fieldMotion * t * 8) / 48) * Math.PI * 2;
      buf.blendPixel(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), ring % 2 ? '#7ff0dc' : '#b4dcff', 0.85);
    }
  }
  gfx.solid([[[x - 24, y - 8], [x, y - 8], [x, y + 8], [x - 24, y + 8]]], BLUE, { outlineHex: p.outline, roundness: 4 });
  gfx.solid([[[x, y - 8], [x + 24, y - 8], [x + 24, y + 8], [x, y + 8]]], RED, { outlineHex: p.outline, roundness: 4 });
}

function drawBulb(buf, state, x, y, glow) {
  const { gfx, palette: p } = state;
  if (glow > 0.05) for (const [r, a] of [[24, 0.14], [18, 0.22], [13, 0.3]]) buf.fillCircle(x, y, r, '#ffe45e', a * glow);
  gfx.solid([ellipsePoints(x, y, 9, 10)], glow > 0.3 ? tone('#e0a020', '#ffe45e', '#ffffff') : tone('#3a4a60', '#6b7f98', '#c4d4e4'), { outlineHex: p.outline });
  gfx.solid([[[x - 5, y + 9], [x + 5, y + 9], [x + 4, y + 17], [x - 4, y + 17]]], STEEL, { outlineHex: p.outline });
}

function drawWhyScene(buf, state) {
  const { gfx, palette: p, t, seed, beatIndex, beatProgress } = state;
  gfx.surface('circuit_grid', { x: 0, y: 0, w: 180, h: 320 }, p, t * 0.4, seed);
  gfx.ditherFill(0, 0, 180, 320, null, '#0a1420d0', 0.75);
  if (beatIndex === 2) {
    drawPlant(buf, state);
    return;
  }
  const moving = beatIndex === 1;
  const swing = moving ? Math.sin(t * 5) : 0;
  const glow = moving ? Math.abs(Math.cos(t * 5)) * ramp(beatProgress, 0, 0.2) : 0;
  // Coil: back halves, magnet, then front halves
  const coil = (front) => {
    for (let i = 0; i < 6; i += 1) {
      const cx = 86 + i * 9;
      const pts = [];
      for (let k = 0; k <= 10; k += 1) {
        const a = (front ? Math.PI / 2 : -Math.PI / 2) + (k / 10 - 0.5) * Math.PI;
        pts.push([cx + Math.cos(a - (front ? Math.PI / 2 : -Math.PI / 2)) * (front ? 5 : -5), 154 + Math.sin(a - (front ? Math.PI / 2 : -Math.PI / 2)) * 27]);
      }
      gfx.solid(limbPolygons(pts, 3.6, 3.6), front ? COPPER : tone('#5a2812', '#954a20', '#c47c48'), { outlineHex: p.outline });
    }
  };
  gfx.solid(limbPolygons([[86, 128], [78, 108], [96, 100]], 3, 3), COPPER, { outlineHex: p.outline });
  gfx.solid(limbPolygons([[131, 128], [140, 108], [114, 100]], 3, 3), COPPER, { outlineHex: p.outline });
  drawBulb(buf, state, 105, 84, glow);
  coil(false);
  drawMagnet(buf, state, moving ? 82 + swing * 26 : 48, 154, moving ? Math.sign(Math.cos(t * 5)) : 0);
  coil(true);
  if (moving) {
    for (const q of gfx.flow({ seed: `${seed}:amp`, t, points: [[86, 128], [78, 108], [105, 100], [140, 108], [131, 128]], count: 14, speed: 0.9, jitter: 1 })) buf.fillRect(Math.round(q.x), Math.round(q.y), 2, 2, '#fff6a8');
    for (const s of [-1, 1]) {
      buf.fillRect(82 + (s < 0 ? -20 : 4), 196, 16, 3, '#ffe45e');
      for (let r = 0; r < 6; r += 1) buf.fillRect(82 + s * (26 - r), 197 - r, 1, r * 2 + 1, '#ffe45e');
    }
    state.ui.callout({ label: 'CÓ ĐIỆN!', targetX: 105, targetY: 80, labelX: 28, labelY: 84, color: '#ffe45e' });
  } else {
    state.ui.callout({ label: 'NẰM YÊN', targetX: 40, targetY: 160, labelX: 18, labelY: 196, color: '#b4dcff' });
    state.ui.callout({ label: 'KHÔNG ĐIỆN', targetX: 105, targetY: 84, labelX: 16, labelY: 84, color: '#ff9a94' });
  }
  drawVignette(gfx);
}

/** Water wheel turning a generator. */
function drawPlant(buf, state) {
  const { gfx, palette: p, t, seed } = state;
  gfx.ditherFill(0, 0, 180, 120, '#4a9fd0', '#bce8f4', 0.45);
  gfx.ditherFill(0, 120, 180, 90, '#bce8f4', '#e8f8f0', 0.4);
  gfx.solid([smoothClosedPath([[-10, 214], [10, 150], [40, 128], [80, 156], [120, 136], [160, 150], [196, 214]])], tone('#2f6b4a', '#55a062', '#a4dc82'), { outlineHex: p.outline });
  gfx.solid([[[-6, 90], [30, 90], [40, 214], [-6, 214]]], tone('#66718c', '#a7b2c8', '#e8eef8'), { outlineHex: p.outline, roundness: 8 });
  // Falling water
  gfx.solid(limbPolygons([[18, 93], [44, 98], [54, 122], [55, 208]], 10, 14), BLUE, { outlineHex: null });
  for (const q of gfx.flow({ seed: `${seed}:water`, t, points: [[24, 92], [44, 98], [54, 122], [55, 206]], count: 40, speed: 0.9, jitter: 5 })) buf.fillRect(Math.round(q.x), Math.round(q.y), 2, 3, '#ffffff', 0.85);
  const [wx, wy] = [82, 162];
  const spin = t * 2.6;
  for (let i = 0; i < 8; i += 1) {
    const a = -spin + (i / 8) * Math.PI * 2;
    gfx.solid(limbPolygons([[wx, wy], [wx + Math.cos(a) * 34, wy + Math.sin(a) * 34]], 4, 6), WOOD, { outlineHex: p.outline });
  }
  gfx.solid([ellipsePoints(wx, wy, 9, 9)], STEEL, { outlineHex: p.outline });
  gfx.solid([[[104, 172], [150, 172], [150, 206], [104, 206]]], RED, { outlineHex: p.outline, roundness: 6 });
  gfx.solid([ellipsePoints(127, 189, 12, 12)], STEEL, { outlineHex: p.outline });
  const b = -spin;
  gfx.solid(limbPolygons([[127 - Math.cos(b) * 9, 189 - Math.sin(b) * 9], [127, 189]], 5, 5), BLUE, { outlineHex: p.outline });
  gfx.solid(limbPolygons([[127, 189], [127 + Math.cos(b) * 9, 189 + Math.sin(b) * 9]], 5, 5), RED, { outlineHex: p.outline });
  drawCable(gfx, p, [[140, 172], [144, 140], [136, 118]]);
  drawBulb(buf, state, 136, 98, 1);
  gfx.ditherFill(0, 208, 180, 112, '#1d5f94', '#3f9cc8', 0.5);
  for (let i = 0; i < 12; i += 1) buf.drawLine((i * 31 + t * 14) % 190 - 8, 211 + (i % 5) * 5, (i * 31 + t * 14) % 190, 211 + (i % 5) * 5, '#d2f2fa', 1, 0.7);
  drawVignette(gfx);
  state.ui.callout({ label: 'NƯỚC ĐẨY', targetX: 54, targetY: 120, labelX: 12, labelY: 72, color: '#b4dcff' });
  state.ui.callout({ label: 'QUAY LIÊN TỤC', targetX: 127, targetY: 178, labelX: 84, labelY: 126, color: '#ffe45e' });
}

function drawTrickScene(buf, state) {
  const { gfx, palette: p, t, seed, beatProgress } = state;
  drawWorkshop(buf, gfx, p, t, seed, { tools: false });
  drawBench(buf, gfx, p, 186);
  const lift = ramp(beatProgress, 0.3, 0.6) * 36;
  // Hidden battery under a fake wooden block
  gfx.solid([[[14, 158], [76, 158], [76, 186], [14, 186]]], tone('#101820', '#1d2935', '#33485c'), { outlineHex: p.outline });
  gfx.solid([[[22, 166], [62, 166], [62, 181], [22, 181]], [[62, 170], [66, 170], [66, 177], [62, 177]]], GREEN, { outlineHex: p.outline, roundness: 5 });
  gfx.sprite(BOLT, { Y: '#ffe45e' }, 38, 170, { scale: 1, outlineHex: p.outline });
  gfx.solid([[[14, 152 - lift], [76, 152 - lift], [76, 186 - lift - (lift ? 6 : 0)], [14, 186 - lift - (lift ? 6 : 0)]]], WOOD, { outlineHex: p.outline, roundness: 4 });
  drawCable(gfx, p, [[76, 178], [92, 183], [106, 178]]);
  drawPhone(buf, state, 120, 186, { level: 0.77, charging: true });
  // Editing scissors: snip on the frame strip above
  gfx.solid([[[84, 76], [152, 76], [152, 98], [84, 98]]], RUBBER, { outlineHex: p.outline, roundness: 2 });
  for (let i = 0; i < 9; i += 1) for (const y of [78, 94]) buf.fillRect(87 + i * 7, y, 3, 2, '#e8f6ff');
  for (let i = 0; i < 3; i += 1) gfx.ditherFill(87 + i * 21, 82, 19, 10, '#2f7fa8', '#8fe0ea', 0.3 + i * 0.2);
  const open = 0.25 + Math.abs(Math.sin(t * 6)) * 0.4;
  for (const s of [-1, 1]) {
    const a = -Math.PI / 2 + s * open;
    gfx.solid(limbPolygons([[118, 106], [118 + Math.cos(a) * 24, 106 + Math.sin(a) * 24]], 5, 2), STEEL, { outlineHex: p.outline });
    gfx.solid([ellipsePoints(118 - s * 6, 114, 5, 5)], RED, { outlineHex: p.outline });
    buf.fillCircle(118 - s * 6, 114, 2, '#24415a');
  }
  drawVignette(gfx);
  if (lift > 20) state.ui.callout({ label: 'GIẤU PIN?', targetX: 42, targetY: 172, labelX: 22, labelY: 92, color: '#8dff9a' });
  state.ui.callout({ label: 'CẮT GHÉP?', targetX: 142, targetY: 86, labelX: 98, labelY: 64, color: '#ff9a94' });
}

function drawDangerScene(buf, state) {
  const { gfx, palette: p, t, seed, beatProgress } = state;
  drawWorkshop(buf, gfx, p, t, seed);
  gfx.ditherFill(0, 0, 180, 196, null, '#c01828', 0.12 + 0.1 * Math.max(0, Math.sin(t * 9)));
  drawLead(state, { x: 38, expression: 'shock', pose: 'shock' });
  // Wall socket with a charger wrapped in bare wire
  gfx.solid([[[86, 96], [146, 96], [146, 156], [86, 156]]], PAPER, { outlineHex: p.outline, roundness: 6 });
  gfx.solid([[[100, 110], [134, 110], [134, 144], [100, 144]]], tone('#7f8db0', '#c2cde4', '#ffffff'), { outlineHex: p.outline, roundness: 9 });
  for (let i = 0; i < 4; i += 1) gfx.solid(limbPolygons([[97, 115 + i * 7], [117, 119 + i * 7], [137, 114 + i * 7]], 3, 3), COPPER, { outlineHex: p.outline });
  gfx.solid(limbPolygons([[137, 135], [146, 152], [138, 170 + Math.sin(t * 5) * 2], [124, 176]], 3, 3), COPPER, { outlineHex: p.outline });
  for (const q of gfx.particleBurst({ seed: `${seed}:zap${Math.floor(t * 2)}`, t: (t * 2) % 1 * 0.7, originX: 117, originY: 126, count: 26, speed: 70, gravity: 60, life: 0.7, spread: Math.PI * 2, baseAngle: 0 })) {
    buf.fillRect(Math.round(q.x), Math.round(q.y), 2, 2, q.size > 1 ? '#ffe45e' : '#ffffff', q.alpha);
  }
  for (let i = 0; i < 3; i += 1) {
    if (Math.sin(t * 17 + i * 2) > 0) gfx.sprite(BOLT, { Y: '#ffe45e' }, 88 + i * 21, 80 + (i % 2) * 6, { scale: 2, outlineHex: '#c02030' });
  }
  if (beatProgress > 0.4) gfx.gasCloud({ x: 122, y: 100, radius: 13, t, phase: 1, tone: tone('#4a4452', '#7d7688', '#b4aec0'), density: 0.7 });
  drawVignette(gfx);
  state.ui.callout({ label: 'DÂY TRẦN = NGUY HIỂM', targetX: 124, targetY: 176, labelX: 60, labelY: 186, color: '#ff9a94' });
}

function drawEndScene(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, seed, beatProgress } = state;
  drawWorkshop(buf, gfx, p, t, seed);
  drawLead(state, { x: 38, expression: 'happy', pose: 'wave' });
  gfx.solid([[[70, 190], [186, 190], [186, 200], [70, 200]], [[78, 200], [86, 200], [86, 214], [78, 214]]], WOOD, { outlineHex: p.outline, roundness: 3 });
  drawCable(gfx, p, [[92, 158], [92, 146], [106, 142], [114, 180], [124, 182]]);
  gfx.solid([smoothClosedPath([[78, 160], [81, 157], [103, 157], [106, 160], [106, 187], [103, 190], [81, 190], [78, 187]], 2)], tone('#1d4f5e', '#2f9aa0', '#9ff4e4'), { outlineHex: p.outline, roundness: 6 });
  for (let i = 0; i < 4; i += 1) buf.fillCircle(84 + i * 5, 182, 1, i <= (t * 3) % 5 ? '#8dff9a' : '#174048');
  gfx.sprite(BOLT, { Y: '#ffe45e' }, 87, 164, { scale: 2, outlineHex: p.outline });
  drawPhone(buf, state, 134, 190, { level: lerp(0.15, 1, clamp(beatProgress * 1.05, 0, 1)), charging: true, s: 1.15 });
  gfx.sprite(TICK, { G: '#4ee06a' }, 122, 96 + Math.round(Math.sin(t * 6)), { scale: 3, outlineHex: p.outline });
  drawVignette(gfx);
  if (showCallouts) state.ui.callout({ label: 'PIN DỰ PHÒNG', targetX: 92, targetY: 160, labelX: 66, labelY: 128, color: '#7ff0dc' });
}

const trust = (from, to) => [{ label: 'ĐỘ TIN', from, to, color: '#ffe45e' }];

export const episode = {
  scenes: [
    {
      id: 'magnet-hook',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'CLIP VIRAL' },
      meters: trust(0.6, 0.9),
      dialogue: 'NAM CHÂM VỚI HAI CON ỐC MÀ SẠC ĐẦY ĐIỆN THOẠI?!',
      ttsText: 'Nam châm với hai con ốc mà sạc đầy điện thoại?',
      minDuration: 3.6,
      sfxCues: [{ at: 0.08, name: 'spark' }, { at: 0.42, name: 'alert' }],
      draw: (buf, state) => drawHookScene(buf, state),
    },
    {
      id: 'bench-test',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'pause', label: 'LÀM THỬ' },
      meters: trust(0.9, 0.05),
      dialogue: 'MỘT NGƯỜI THỢ HÀN LẮP THỬ Y HỆT. KẾT QUẢ: IM RU!',
      ttsText: 'Một người thợ hàn lắp thử y hệt. Kết quả: im ru!',
      minDuration: 3.8,
      sfxCues: [{ at: 0.15, name: 'pop' }, { at: 0.46, name: 'crack' }],
      draw: drawTestScene,
    },
    {
      id: 'why-not',
      transitionIn: 'zoom_dive',
      beats: [
        {
          id: 'still',
          hudTime: { icon: 'pause', label: 'VÌ SAO?' },
          meters: [],
          dialogue: 'NAM CHÂM NẰM YÊN CẠNH CUỘN DÂY THÌ KHÔNG SINH RA ĐIỆN.',
          ttsText: 'Nam châm nằm yên cạnh cuộn dây thì không sinh ra điện.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }],
        },
        {
          id: 'moving',
          hudTime: { icon: 'ff', label: 'PHẢI CHUYỂN ĐỘNG' },
          meters: [],
          dialogue: 'PHẢI CHO NÓ CHUYỂN ĐỘNG LIÊN TỤC THÌ DÂY MỚI CÓ ĐIỆN.',
          ttsText: 'Phải cho nó chuyển động liên tục thì dây mới có điện.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.15, name: 'spark' }, { at: 0.6, name: 'pulse' }],
        },
        {
          id: 'plant',
          hudTime: { icon: 'ff', label: 'THỦY ĐIỆN' },
          meters: [],
          dialogue: 'VÌ THẾ THỦY ĐIỆN MỚI CẦN NƯỚC QUAY TUA BIN SUỐT NGÀY!',
          ttsText: 'Vì thế thủy điện mới cần nước quay tua bin suốt ngày!',
          minDuration: 3.8,
          sfxCues: [{ at: 0.1, name: 'zoom_whoosh' }, { at: 0.6, name: 'ding' }],
        },
      ],
      draw: drawWhyScene,
    },
    {
      id: 'the-trick',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'play', label: 'NGHI VẤN' },
      meters: [],
      dialogue: 'VẬY SAO CLIP LÊN PIN ĐƯỢC? CÓ THỂ HỌ GIẤU PIN HOẶC CẮT GHÉP.',
      ttsText: 'Vậy sao clip lên pin được? Có thể họ giấu pin, hoặc cắt ghép.',
      minDuration: 4,
      sfxCues: [{ at: 0.35, name: 'pop' }, { at: 0.7, name: 'ding' }],
      draw: drawTrickScene,
    },
    {
      id: 'danger',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'pause', label: 'CẢNH BÁO' },
      meters: [{ label: 'NGUY HIỂM', from: 0.4, to: 1, color: '#e0364a' }],
      dialogue: 'ĐỪNG QUẤN DÂY TRẦN VÀO CỦ SẠC RỒI CẮM ĐIỆN: DỄ GIẬT, DỄ CHÁY!',
      ttsText: 'Đừng quấn dây trần vào củ sạc rồi cắm điện: dễ giật, dễ cháy!',
      minDuration: 4,
      sfxCues: [{ at: 0.05, name: 'alert' }, { at: 0.4, name: 'spark' }],
      draw: drawDangerScene,
    },
    {
      id: 'real-answer',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'clock', label: 'CÁCH THẬT' },
      meters: [],
      dialogue: 'MẤT ĐIỆN MÀ CẦN SẠC? CỤC PIN DỰ PHÒNG LÀ ĐỦ!',
      ttsText: 'Mất điện mà cần sạc? Cục pin dự phòng là đủ!',
      minDuration: 3.4,
      sfxCues: [{ at: 0.5, name: 'ding' }],
      draw: (buf, state) => drawEndScene(buf, state),
    },
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      meters: [],
      dialogue: '',
      minDuration: 1.4,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw: (buf, state) => drawEndScene(buf, { ...state, beatProgress: 0.95 }, { showCallouts: false }),
    },
  ],
};
