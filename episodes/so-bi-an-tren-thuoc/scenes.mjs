/**
 * Episode (Vietnamese): "Con số bí ẩn trên vỏ thước cuộn để làm gì?"
 * Original script and art; topic inspired by a tool tip from the welder Rami Kaed.
 * Pure stateless seek(t) PixelBuffer(180x320) art: no Math.random(), no cross-frame state.
 *
 * Facts: the printed number is the case length, added to the reading for inside measurements; the
 * loose hook slides by its own thickness so hooked and pushed readings both start at true zero
 * (Home Depot "How to Read a Tape Measure"; Art of Manliness tape measure guide).
 * The 8 cm case is an example: the printed number differs between tapes.
 */

import { clamp, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { ellipsePoints, limbPolygons } from '../../engine/gfx/shading.mjs';
import {
  BLADE, CROSS, PAPER, STEEL, TICK, WOOD,
  drawBlade, drawPixelText, drawTapeMeasure, drawVignette, drawWorkshop, pixelTextWidth, tone,
} from '../../engine/gfx/workshop.mjs';

const FRAME = tone('#8c9ab4', '#dfe8f4', '#ffffff');
const LEFT = 20;
const RIGHT = 144;
const SILL = 196;

const ramp = (v, from, to) => easeOutCubic(clamp((v - from) / (to - from), 0, 1));

function drawLead(state, options) {
  const { gfx, palette: p, t } = state;
  gfx.character({ y: 213, t, talking: state.isSpeaking, rim: '#ffd9a0', outlineHex: p.outline, ...options });
}

function drawHookScene(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawWorkshop(buf, gfx, p, t, seed);
  drawLead(state, { x: 40, expression: beatProgress < 0.35 ? 'think' : 'shock', pose: beatProgress < 0.35 ? 'think' : 'point' });
  const bob = Math.sin(t * 2.4) * 2;
  gfx.radarPulse(112, Math.round(145 + bob), 46, (t * 0.7) % 1, '#ffe45e');
  drawTapeMeasure(buf, p, { x: 148, y: 154 + bob, w: 70, label: '8cm', labelGlow: Math.sin(t * 8) > 0 ? 1 : 0 });
  drawVignette(gfx);
  if (showCallouts) state.ui.callout({ label: 'SỐ GÌ ĐÂY?', targetX: 112, targetY: 148 + bob, labelX: 92, labelY: 176, color: '#ffe45e' });
}

/** Window opening whose inside width is being measured. */
function drawWindow(buf, state) {
  const { gfx, palette: p, t, seed } = state;
  drawWorkshop(buf, gfx, p, t, seed, { tools: false });
  gfx.solid([[[LEFT - 9, 66], [RIGHT + 9, 66], [RIGHT + 9, SILL + 12], [LEFT - 9, SILL + 12]]], FRAME, { outlineHex: p.outline, roundness: 5 });
  for (let y = 76; y < SILL; y += 12) gfx.ditherFill(LEFT, y, RIGHT - LEFT, 12, '#5fb4e0', '#d2f2fa', (y - 76) / 130);
  for (let i = 0; i < 3; i += 1) {
    const x = LEFT + 14 + ((t * 5 + i * 44) % 96);
    for (const [dx, dy, r] of [[-8, 1, 5], [0, -2, 7], [8, 1, 5]]) buf.fillCircle(x + dx, 96 + i * 13 + dy, r, '#ffffff', 0.75);
  }
  gfx.ditherFill(LEFT, 178, RIGHT - LEFT, SILL - 178, '#3f8a56', '#7cc46a', 0.5);
  buf.drawLine(LEFT, 76, LEFT, SILL, p.outline);
  buf.drawLine(RIGHT, 76, RIGHT, SILL, p.outline);
  buf.drawLine(LEFT, 76, RIGHT, 76, p.outline);
  buf.drawLine(LEFT, SILL, RIGHT, SILL, p.outline);
}

function drawBentScene(buf, state) {
  const { gfx, palette: p, t, beatProgress } = state;
  drawWindow(buf, state);
  // Blade pushed into the corner and curling up the frame
  drawBlade(buf, p, LEFT + 2, RIGHT - 20, SILL - 8, 7);
  const wob = Math.sin(t * 7) * 1.5;
  gfx.solid(limbPolygons([[RIGHT - 21, SILL - 5], [RIGHT - 11, SILL - 8 + wob], [RIGHT - 5, SILL - 17], [RIGHT - 5, 154]], 7, 7), BLADE, { outlineHex: p.outline });
  for (let y = 158; y < 180; y += 5) buf.drawLine(RIGHT - 8, y, RIGHT - 5, y, '#3a2c10');
  drawTapeMeasure(buf, p, { x: RIGHT - 1, y: 154, w: 38 });
  if (beatProgress > 0.45) gfx.sprite(CROSS, { R: '#ff4a55' }, 48, 118, { scale: 4, outlineHex: '#ffffff' });
  for (let i = 0; i < 3; i += 1) drawPixelText(buf, '?', 104 + i * 12, 164 - ((t * 10 + i * 6) % 14), 2, '#a01828');
  drawVignette(gfx);
  state.ui.callout({ label: 'CONG Ở GÓC', targetX: RIGHT - 9, targetY: SILL - 9, labelX: 30, labelY: 164, color: '#ff9a94' });
}

function drawRevealScene(buf, state) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawWorkshop(buf, gfx, p, t, seed, { tools: false });
  gfx.solid([[[-6, 182], [186, 182], [186, 226], [-6, 226]]], WOOD, { outlineHex: p.outline, roundness: 5 });
  gfx.groundShadow(84, 184, 60, 4);
  drawTapeMeasure(buf, p, { x: 134, y: 182, w: 102, label: '8cm', labelGlow: Math.sin(t * 8) > 0 ? 1 : 0 });
  const g = ramp(beatProgress, 0.1, 0.55);
  const half = 51 * g;
  buf.fillRect(83 - half, 195, half * 2, 3, '#fff6a8');
  for (const s of [-1, 1]) {
    const x = Math.round(83 + s * half);
    buf.fillRect(x - 1, 188, 3, 17, '#fff6a8');
    for (let r = 0; r < 5; r += 1) buf.fillRect(x - s * (r + 2), 196 - r, 1, r * 2 + 1, '#fff6a8');
  }
  for (const q of gfx.particleBurst({ seed: `${seed}:aha`, t: beatProgress * 1.6, originX: 83, originY: 166, count: 26, speed: 60, gravity: 20, life: 1.4, spread: Math.PI * 2, baseAngle: 0 })) {
    buf.fillRect(Math.round(q.x), Math.round(q.y), 2, 2, '#ffe45e', q.alpha);
  }
  drawVignette(gfx);
  state.ui.callout({ label: 'DÀI ĐÚNG 8 PHÂN', targetX: 83, targetY: 197, labelX: 58, labelY: 206, color: '#ffe45e' });
}

function drawMeasureScene(buf, state) {
  const { gfx, palette: p, t, beatIndex, beatProgress } = state;
  drawWindow(buf, state);
  const w = 40;
  const span = RIGHT - LEFT - w - 3;
  const out = beatIndex === 0 ? span * ramp(beatProgress, 0.3, 0.85) : span;
  const slide = beatIndex === 0 ? lerp(-26, 0, ramp(beatProgress, 0, 0.25)) : 0;
  drawTapeMeasure(buf, p, { x: RIGHT - 1 + slide, y: SILL - 2, w, out: out + slide > 3 ? out : 0, label: '8cm', labelGlow: beatIndex === 1 && Math.sin(t * 8) > 0 ? 1 : 0 });
  if (beatIndex === 0) {
    state.ui.callout({ label: 'ÁP SÁT VỎ', targetX: RIGHT - 4, targetY: 172, labelX: 98, labelY: 128, color: '#ffe45e' });
    if (beatProgress > 0.75) state.ui.callout({ label: 'CHẠM BÊN KIA', targetX: LEFT + 4, targetY: SILL - 6, labelX: 24, labelY: 152, color: '#7ff0dc' });
  } else {
    gfx.solid([[[LEFT + 4, 86], [RIGHT - 4, 86], [RIGHT - 4, 122], [LEFT + 4, 122]]], tone('#101b2c', '#1d2f48', '#35506e'), { outlineHex: '#ffe45e', roundness: 3 });
    const parts = [['92', '#fff6a8', 0], ['+8', '#ff9a94', 0.22], ['=100', '#8dff9a', 0.5]];
    let x = LEFT + 11;
    for (const [text, color, from] of parts) {
      if (beatProgress >= from) drawPixelText(buf, text, x, 96, 3, color);
      x += pixelTextWidth(text, 3) + 4;
    }
    if (beatProgress > 0.55) gfx.sprite(TICK, { G: '#4ee06a' }, 34, 134 + Math.round(Math.sin(t * 6)), { scale: 3, outlineHex: p.outline });
    state.ui.callout({ label: 'THƯỚC CHỈ 92', targetX: 101, targetY: SILL - 6, labelX: 22, labelY: 164, color: '#fff6a8' });
  }
  drawVignette(gfx);
}

/** Close-up of the blade end; `shift` 0 = hook pushed in, 1 = hook pulled out by its thickness. */
function drawHookEnd(buf, state, y, shift, x = 62) {
  const { gfx, palette: p } = state;
  const hx = x - 7 + lerp(7, 0, shift);
  drawBlade(buf, p, x, 188, y, 20);
  drawPixelText(buf, '1', x + 28, y + 11, 1, '#3a2c10');
  gfx.solid([[[hx, y - 4], [hx + 7, y - 4], [hx + 7, y + 34], [hx, y + 34]], [[hx, y - 4], [hx + 46, y - 4], [hx + 46, y + 7], [hx, y + 7]]], STEEL, { outlineHex: p.outline, roundness: 3 });
  for (const dx of [18, 32]) {
    gfx.solid([ellipsePoints(x + dx, y + 2, 4, 3)], tone('#1c2634', '#33445a', '#61778f'), { outlineHex: p.outline });
    gfx.solid([ellipsePoints(x + dx + 1, y + 2, 2.4, 2.4)], BLADE, { outlineHex: p.outline });
  }
}

function drawHookTipScene(buf, state) {
  const { gfx, palette: p, t, seed, beatIndex, beatProgress } = state;
  drawWorkshop(buf, gfx, p, t, seed, { tools: false });
  if (beatIndex === 0) {
    drawLead(state, { x: 40, expression: beatProgress < 0.5 ? 'disgust' : 'happy', pose: 'point' });
    drawHookEnd(buf, state, 122, 0.5 + Math.sin(t * 9) * 0.5, 92);
    for (const s of [-1, 1]) {
      for (let r = 0; r < 7; r += 1) buf.fillRect(96 + s * (22 - r), 176 - r, 1, r * 2 + 1, '#ffe45e');
      buf.fillRect(s < 0 ? 81 : 97, 175, 15, 3, '#ffe45e');
    }
    state.ui.callout({ label: 'LẮC QUA LẮC LẠI', targetX: 100, targetY: 121, labelX: 72, labelY: 90, color: '#ffe45e' });
  } else {
    const k = ramp(beatProgress, 0.05, 0.35);
    // Outside: hooked over a board. Inside: pushed against a wall. Zero line stays put.
    gfx.solid([[[62, 119], [188, 119], [188, 136], [62, 136]]], WOOD, { outlineHex: p.outline, roundness: 3 });
    drawHookEnd(buf, state, 97, k);
    gfx.solid([[[38, 152], [62, 152], [62, 214], [38, 214]]], tone('#7a4a3c', '#c07a58', '#eab48a'), { outlineHex: p.outline, roundness: 3 });
    drawHookEnd(buf, state, 170, 1 - k);
    for (let y = 88; y < 212; y += 5) buf.fillRect(61, y, 2, 3, '#ff4a55');
    state.ui.callout({ label: 'MÓC NGOÀI', targetX: 58, targetY: 118, labelX: 10, labelY: 78, color: '#7ff0dc' });
    state.ui.callout({ label: 'ĐẨY VÀO TƯỜNG', targetX: 66, targetY: 190, labelX: 78, labelY: 148, color: '#ffc49a' });
    state.ui.callout({ label: 'SỐ 0', targetX: 62, targetY: 142, labelX: 10, labelY: 138, color: '#ff9a94' });
  }
  drawVignette(gfx);
}

function drawEndScene(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawWorkshop(buf, gfx, p, t, seed);
  drawLead(state, { x: 42, expression: 'happy', pose: 'wave' });
  gfx.solid([ellipsePoints(116, 206, 34, 6)], PAPER, { outlineHex: p.outline });
  const flip = Math.sin(t * 2) * 2;
  drawTapeMeasure(buf, p, { x: 146, y: 200 + flip, w: 60, label: '?cm', labelGlow: Math.sin(t * 8) > 0 ? 1 : 0 });
  for (const q of gfx.particleBurst({ seed: `${seed}:end`, t: beatProgress * 1.5, originX: 116, originY: 160, count: 20, speed: 45, gravity: 10, life: 1.5, spread: Math.PI * 2, baseAngle: 0 })) {
    buf.fillRect(Math.round(q.x), Math.round(q.y), 2, 2, '#7ff0dc', q.alpha);
  }
  drawVignette(gfx);
  if (showCallouts) state.ui.callout({ label: 'THƯỚC NHÀ BẠN?', targetX: 116, targetY: 196 + flip, labelX: 78, labelY: 126, color: '#ffe45e' });
}

const errorMeter = (from, to) => [{ label: 'SAI SỐ', from, to, color: '#e0364a' }];

export const episode = {
  scenes: [
    {
      id: 'number-hook',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'BÍ ẨN' },
      meters: [],
      dialogue: 'CON SỐ IN TRÊN VỎ THƯỚC CUỘN NÀY ĐỂ LÀM GÌ, BẠN BIẾT KHÔNG?',
      ttsText: 'Con số in trên vỏ thước cuộn này để làm gì, bạn biết không?',
      minDuration: 3.8,
      sfxCues: [{ at: 0.08, name: 'pop' }, { at: 0.38, name: 'alert' }],
      draw: (buf, state) => drawHookScene(buf, state),
    },
    {
      id: 'bent-corner',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'pause', label: 'CÁCH SAI' },
      meters: errorMeter(0.1, 0.85),
      dialogue: 'ĐO LÒNG CỬA SỔ MÀ BẺ CONG THƯỚC VÀO GÓC LÀ DỄ ĐỌC SAI.',
      ttsText: 'Đo lòng cửa sổ mà bẻ cong thước vào góc là dễ đọc sai.',
      minDuration: 3.8,
      sfxCues: [{ at: 0.45, name: 'crack' }],
      draw: drawBentScene,
    },
    {
      id: 'case-length',
      transitionIn: 'zoom_dive',
      hudTime: { icon: 'play', label: 'GIẢI MÃ' },
      meters: [],
      dialogue: 'CON SỐ ĐÓ CHÍNH LÀ CHIỀU DÀI CỦA CÁI VỎ THƯỚC!',
      ttsText: 'Con số đó chính là chiều dài của cái vỏ thước!',
      minDuration: 3.4,
      sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }, { at: 0.55, name: 'ding' }],
      draw: drawRevealScene,
    },
    {
      id: 'inside-measure',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'butt-case',
          hudTime: { icon: 'play', label: 'CÁCH ĐÚNG' },
          meters: [],
          dialogue: 'ÁP SÁT VỎ VÀO MỘT BÊN, KÉO LƯỠI THƯỚC CHẠM BÊN KIA.',
          ttsText: 'Áp sát vỏ vào một bên, kéo lưỡi thước chạm bên kia.',
          minDuration: 4,
          sfxCues: [{ at: 0.22, name: 'jab' }, { at: 0.8, name: 'jab' }],
        },
        {
          id: 'add-case',
          hudTime: { icon: 'play', label: 'CỘNG VÀO' },
          meters: errorMeter(0.85, 0),
          dialogue: 'THƯỚC CHỈ 92, CỘNG VỎ 8, LÀ ĐÚNG 100 PHÂN!',
          ttsText: 'Thước chỉ chín mươi hai, cộng vỏ tám, là đúng một trăm phân!',
          minDuration: 4,
          sfxCues: [{ at: 0.22, name: 'pop' }, { at: 0.52, name: 'ding' }],
        },
      ],
      draw: drawMeasureScene,
    },
    {
      id: 'loose-hook',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'wobble',
          hudTime: { icon: 'play', label: 'THÊM MẸO' },
          meters: [],
          dialogue: 'CÒN CÁI MÓC ĐẦU THƯỚC LỎNG LẺO? CỐ Ý ĐẤY, KHÔNG HỎNG ĐÂU!',
          ttsText: 'Còn cái móc đầu thước lỏng lẻo? Cố ý đấy, không hỏng đâu!',
          minDuration: 3.8,
          sfxCues: [{ at: 0.15, name: 'pop' }, { at: 0.4, name: 'pop' }],
        },
        {
          id: 'true-zero',
          hudTime: { icon: 'play', label: 'CHUẨN SỐ 0' },
          meters: [],
          dialogue: 'NÓ XÊ DỊCH ĐÚNG BỀ DÀY CỦA MÓC, ĐO NGOÀI HAY TRONG ĐỀU CHUẨN.',
          ttsText: 'Nó xê dịch đúng bề dày của móc, đo ngoài hay đo trong đều chuẩn.',
          minDuration: 4.2,
          sfxCues: [{ at: 0.2, name: 'jab' }, { at: 0.6, name: 'ding' }],
        },
      ],
      draw: drawHookTipScene,
    },
    {
      id: 'your-tape',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'clock', label: 'ĐẾN LƯỢT BẠN' },
      meters: [],
      dialogue: 'LẬT THƯỚC NHÀ BẠN XEM: VỎ DÀI BAO NHIÊU PHÂN?',
      ttsText: 'Lật thước nhà bạn xem: vỏ dài bao nhiêu phân?',
      minDuration: 3.4,
      sfxCues: [{ at: 0.4, name: 'ding' }],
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
