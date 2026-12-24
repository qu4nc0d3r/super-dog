/**
 * Episode (Vietnamese): "Kẻ đường thẳng tắp chỉ với thước cuộn"
 * Original script and art; topic inspired by a tool tip from the welder Rami Kaed: a pencil held by
 * the belt clip turns a locked tape measure into a marking gauge.
 * Pure stateless seek(t) PixelBuffer(180x320) art: no Math.random(), no cross-frame state.
 *
 * Geometry: every point drawn stays the same distance from the guiding edge, so the line is parallel
 * to that edge and only as straight as the edge itself.
 */

import { clamp, easeOutCubic, lerp } from '../../engine/core/easing.mjs';
import { seededValue } from '../../engine/core/random.mjs';
import { ellipsePoints, limbPolygons, smoothClosedPath } from '../../engine/gfx/shading.mjs';
import {
  CASE, CROSS, RED, RUBBER, STEEL, TICK, WOOD,
  drawBlade, drawPencil, drawTapeMeasure, drawVignette, drawWorkshop, tone,
} from '../../engine/gfx/workshop.mjs';

const EDGE = 22;
const LINE = 86;
const TOP = 82;
const BOTTOM = 188;
const INK = '#1d2f6e';

const ramp = (v, from, to) => easeOutCubic(clamp((v - from) / (to - from), 0, 1));

function drawLead(state, options) {
  const { gfx, palette: p, t } = state;
  gfx.character({ y: 213, t, talking: state.isSpeaking, rim: '#ffd9a0', outlineHex: p.outline, ...options });
}

/** Board seen from above; `edgeAt(y)` gives its left edge. */
function drawBoard(buf, state, edgeAt = () => EDGE) {
  const { gfx, palette: p, t, seed } = state;
  gfx.ditherFill(0, 0, 180, 320, '#1b2636', '#2f4256', 0.4);
  for (let y = 0; y < 320; y += 16) buf.drawLine(0, y, 60, y, '#101a28', 1, 0.8);
  const outline = [];
  for (let y = 58; y <= 226; y += 4) outline.push([edgeAt(y), y]);
  buf.fillPolygon([...outline.map(([x, y]) => [x - 5, y + 5]), [190, 231], [190, 63]], '#0c131d', 0.6);
  gfx.solid([[...outline, [190, 226], [190, 58]]], tone('#a8713c', '#dfae6e', '#ffe0a4'), { outlineHex: p.outline, roundness: 6 });
  for (let i = 0; i < 15; i += 1) {
    const x = 34 + i * 10 + seededValue(`${seed}:grain`, i) * 5;
    for (let y = 64; y < 222; y += 1) buf.blendPixel(Math.round(x + Math.sin(y * 0.05 + i * 1.7) * 2.5), y, '#a06a36', (i % 3 ? 0.35 : 0.6));
  }
  for (const f of gfx.flakes({ seed: `${seed}:saw`, t, bounds: { x: 28, y: 64, w: 140, h: 150 }, count: 14, vy: 3, driftAmp: 3 })) buf.blendPixel(Math.round(f.x), Math.round(f.y), '#fff2cc', 0.8);
}

/**
 * Tape measure from above at height `y`: hook over the board edge, blade out to `reach`, pencil held
 * by the belt clip with its point at the case mouth.
 */
function drawGauge(buf, state, y, { edge = EDGE, reach = LINE, clip = 1, press = 0 } = {}) {
  const { gfx, palette: p } = state;
  const cx = reach + 1;
  buf.fillRect(cx - 2, y + 12, 50, 4, '#6e4420', 0.45);
  drawBlade(buf, p, edge, cx + 2, y - 5, 10);
  gfx.solid([[[edge - 5, y - 8], [edge, y - 8], [edge, y + 8], [edge - 5, y + 8]]], STEEL, { outlineHex: p.outline });
  gfx.solid([[[cx, y - 12], [cx + 46, y - 12], [cx + 46, y + 12], [cx, y + 12]]], RUBBER, { outlineHex: p.outline, roundness: 5 });
  gfx.solid([[[cx + 5, y - 9], [cx + 43, y - 9], [cx + 43, y + 9], [cx + 5, y + 9]]], CASE, { outlineHex: p.outline, roundness: 6 });
  gfx.solid([[[cx + 8, y - 5 + press], [cx + 19, y - 5 + press], [cx + 19, y + 5], [cx + 8, y + 5]]], RED, { outlineHex: p.outline });
  if (clip > 0) {
    const off = (1 - clip) * 34;
    drawPencil(buf, p, reach + off, y + 14 + off * 0.8, 46, 4, 46, 3);
  }
  gfx.solid([[[cx + 20, y + 10], [cx + 38, y + 10], [cx + 38, y + 21], [cx + 26, y + 21], [cx + 26, y + 14], [cx + 20, y + 14]]], STEEL, { outlineHex: p.outline, roundness: 2 });
}

function drawInk(buf, y0, y1, lineAt = () => LINE) {
  for (let y = y0; y < y1; y += 1) buf.fillRect(Math.round(lineAt(y)) - 1, y, 2, 1, INK);
}

function drawArrow(buf, x, y, dir, color) {
  buf.fillRect(x - 1, dir > 0 ? y - 16 : y, 3, 16, color);
  for (let r = 0; r < 7; r += 1) buf.fillRect(x - r, y + dir * (7 - r), r * 2 + 1, 1, color);
}

function drawHookScene(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawWorkshop(buf, gfx, p, t, seed);
  drawLead(state, { x: 38, expression: beatProgress < 0.4 ? 'think' : 'happy', pose: beatProgress < 0.4 ? 'think' : 'point' });
  // Board on an easel with a clean line being drawn
  gfx.solid([[[80, 86], [152, 86], [152, 150], [80, 150]]], tone('#a8713c', '#dfae6e', '#ffe0a4'), { outlineHex: p.outline, roundness: 5 });
  for (let i = 0; i < 5; i += 1) for (let x = 84; x < 149; x += 1) buf.blendPixel(x, Math.round(94 + i * 12 + Math.sin(x * 0.12 + i) * 2), '#a06a36', 0.45);
  const end = Math.round(lerp(88, 144, ramp(beatProgress, 0.1, 0.8)));
  buf.fillRect(88, 117, end - 88, 2, INK);
  drawPencil(buf, p, end, 117, 3, -8, 22, 3);
  drawTapeMeasure(buf, p, { x: 140, y: 208 + Math.sin(t * 2.4), w: 50 });
  drawVignette(gfx);
  if (showCallouts) state.ui.callout({ label: 'CHỈ CẦN CÁI NÀY', targetX: 116, targetY: 172, labelX: 72, labelY: 154, color: '#ffe45e' });
}

function drawWobblyScene(buf, state) {
  const { gfx, palette: p, t, beatProgress } = state;
  drawBoard(buf, state);
  const wobble = (y) => 82 + Math.sin(y * 0.13) * 9 + Math.sin(y * 0.31) * 4;
  const y = Math.round(lerp(TOP, BOTTOM, clamp(beatProgress * 1.6, 0, 1)));
  drawInk(buf, TOP, y, wobble);
  drawPencil(buf, p, wobble(y), y, 30, -30 + Math.sin(t * 20) * 2, 46, 4);
  if (beatProgress > 0.6) gfx.sprite(CROSS, { R: '#ff4a55' }, 34, 118, { scale: 4, outlineHex: '#ffffff' });
  drawVignette(gfx);
  if (beatProgress > 0.45) state.ui.callout({ label: 'NHƯ CON GIUN', targetX: wobble(110), targetY: 110, labelX: 100, labelY: 82, color: '#ff9a94' });
}

function drawSetupScene(buf, state) {
  const { gfx, beatIndex, beatProgress, t } = state;
  drawBoard(buf, state);
  if (beatIndex === 0) {
    drawGauge(buf, state, 128, { clip: ramp(beatProgress, 0.15, 0.55), reach: 60 });
    if (beatProgress > 0.55) gfx.radarPulse(90, 144, 22, (t * 0.9) % 1, '#ffe45e');
    state.ui.callout({ label: 'CÁI KẸP CÀI LƯNG', targetX: 92, targetY: 146, labelX: 64, labelY: 176, color: '#7ff0dc' });
    drawVignette(gfx);
    return;
  }
  const reach = lerp(60, LINE, ramp(beatProgress, 0.05, 0.4));
  const locked = beatProgress > 0.55;
  drawGauge(buf, state, 128, { reach, press: locked ? 2 : 0 });
  if (locked) gfx.radarPulse(Math.round(reach) + 14, 128, 24, (t * 0.9) % 1, '#ff9a94');
  // Dimension line from the edge to the pencil point
  buf.fillRect(EDGE, 162, Math.round(reach - EDGE), 2, '#7a1020');
  for (const x of [EDGE, Math.round(reach)]) buf.fillRect(x - 1, 156, 2, 13, '#7a1020');
  if (beatProgress > 0.4) state.ui.callout({ label: '10 PHÂN', targetX: 52, targetY: 163, labelX: 32, labelY: 178, color: '#fff6a8' });
  if (locked) state.ui.callout({ label: 'BẤM KHÓA', targetX: LINE + 14, targetY: 126, labelX: 94, labelY: 92, color: '#ff9a94' });
  drawVignette(gfx);
}

function drawSlideScene(buf, state) {
  const { gfx, palette: p, t, beatIndex, beatProgress, seed } = state;
  drawBoard(buf, state);
  if (beatIndex === 0) {
    const y = Math.round(lerp(TOP, BOTTOM - 14, clamp((beatProgress - 0.08) / 0.8, 0, 1)));
    drawInk(buf, TOP + 14, y + 14);
    drawGauge(buf, state, y);
    drawArrow(buf, 148, 176 + Math.round((t * 12) % 8), 1, '#ffe45e');
    for (const q of gfx.particleBurst({ seed: `${seed}:dust${Math.floor(t * 3)}`, t: ((t * 3) % 1) * 0.5, originX: LINE, originY: y + 14, count: 8, speed: 24, gravity: 0, life: 0.5, spread: Math.PI * 2, baseAngle: 0 })) buf.fillRect(Math.round(q.x), Math.round(q.y), 1, 1, INK, q.alpha);
    state.ui.callout({ label: 'MÓC BÁM MÉP', targetX: EDGE - 2, targetY: y, labelX: 12, labelY: 200, color: '#7ff0dc' });
  } else {
    drawInk(buf, 66, 222);
    for (let i = 0; i < 4; i += 1) {
      const y = 86 + i * 32;
      if (beatProgress < i * 0.12) continue;
      buf.fillRect(EDGE + 2, y, LINE - EDGE - 5, 2, '#a01828');
      for (const [x, d] of [[EDGE + 2, 1], [LINE - 3, -1]]) for (let r = 0; r < 5; r += 1) buf.fillRect(x + d * r, y + 1 - r, 1, r * 2 + 1, '#a01828');
      state.ui.callout({ label: '10', targetX: 54, targetY: y, labelX: 46, labelY: y - 12, color: '#fff6a8' });
    }
    if (beatProgress > 0.5) gfx.sprite(TICK, { G: '#2fc454' }, 104, 124 + Math.round(Math.sin(t * 6)), { scale: 4, outlineHex: p.outline });
    state.ui.callout({ label: 'SONG SONG', targetX: LINE, targetY: 96, labelX: 104, labelY: 82, color: '#8dff9a' });
  }
  drawVignette(gfx);
}

function drawCurvedScene(buf, state) {
  const { gfx, beatProgress, t } = state;
  const edgeAt = (y) => EDGE + 7 + Math.sin((y - 60) * 0.045) * 9;
  drawBoard(buf, state, edgeAt);
  const y = Math.round(lerp(TOP, BOTTOM - 14, clamp((beatProgress - 0.05) / 0.7, 0, 1)));
  const lineAt = (v) => edgeAt(v - 14) + LINE - EDGE;
  drawInk(buf, TOP + 14, y + 14, lineAt);
  drawGauge(buf, state, y, { edge: edgeAt(y), reach: edgeAt(y) + LINE - EDGE });
  if (Math.sin(t * 9) > 0) for (let v = 66; v < 220; v += 6) buf.fillRect(Math.round(edgeAt(v)), v, 2, 3, '#ff4a55');
  drawVignette(gfx);
  state.ui.callout({ label: 'MÉP CONG', targetX: edgeAt(196), targetY: 196, labelX: 38, labelY: 204, color: '#ff9a94' });
}

function drawEndScene(buf, state, { showCallouts = true } = {}) {
  const { gfx, palette: p, t, beatProgress, seed } = state;
  drawWorkshop(buf, gfx, p, t, seed);
  drawLead(state, { x: 42, expression: 'happy', pose: 'wave' });
  // Finished shelf: a payoff for the straight cut line
  gfx.solid([[[82, 112], [152, 112], [152, 119], [82, 119]]], WOOD, { outlineHex: p.outline, roundness: 3 });
  for (const x of [90, 142]) gfx.solid(limbPolygons([[x, 120], [x, 130]], 4, 4), STEEL, { outlineHex: p.outline });
  gfx.solid([[[90, 94], [106, 94], [104, 111], [92, 111]]], RED, { outlineHex: p.outline });
  for (const [dx, dy] of [[-6, -10], [0, -15], [6, -10]]) {
    gfx.solid([smoothClosedPath([[98, 94], [98 + dx - 3, 94 + dy / 2], [98 + dx + Math.sin(t * 2 + dx), 94 + dy], [98 + dx + 3, 94 + dy / 2]])], tone('#1f7a44', '#43c46a', '#c0ffcc'), { outlineHex: p.outline });
  }
  for (const [i, c] of [CASE, STEEL, RED].entries()) gfx.solid([[[118 + i * 9, 92 + i * 2], [126 + i * 9, 92 + i * 2], [126 + i * 9, 111], [118 + i * 9, 111]]], c, { outlineHex: p.outline });
  gfx.solid([ellipsePoints(116, 207, 34, 5)], WOOD, { outlineHex: p.outline });
  drawTapeMeasure(buf, p, { x: 142, y: 204, w: 52 });
  drawPencil(buf, p, 82, 186 + Math.sin(t * 3) * 2, 6, -20, 26, 3);
  for (const q of gfx.particleBurst({ seed: `${seed}:end`, t: beatProgress * 1.5, originX: 116, originY: 104, count: 22, speed: 45, gravity: 10, life: 1.5, spread: Math.PI * 2, baseAngle: 0 })) buf.fillRect(Math.round(q.x), Math.round(q.y), 2, 2, '#ffe45e', q.alpha);
  drawVignette(gfx);
  if (showCallouts) state.ui.callout({ label: 'KỆ THẲNG TẮP', targetX: 120, targetY: 116, labelX: 86, labelY: 136, color: '#ffe45e' });
}

const straight = (from, to) => [{ label: 'ĐỘ THẲNG', from, to, color: '#4ee06a' }];

export const episode = {
  scenes: [
    {
      id: 'line-hook',
      transitionIn: 'none',
      hudTime: { icon: 'play', label: 'MẸO THỢ' },
      meters: [],
      dialogue: 'KHÔNG CÓ THƯỚC DÀI, LÀM SAO KẺ ĐƯỜNG THẲNG TẮP?',
      ttsText: 'Không có thước dài, làm sao kẻ đường thẳng tắp?',
      minDuration: 3.6,
      sfxCues: [{ at: 0.08, name: 'pop' }, { at: 0.42, name: 'ding' }],
      draw: (buf, state) => drawHookScene(buf, state),
    },
    {
      id: 'freehand',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'pause', label: 'KẺ TAY KHÔNG' },
      meters: straight(0.9, 0.15),
      dialogue: 'KẺ TAY KHÔNG THÌ NÉT CONG QUEO NHƯ CON GIUN.',
      ttsText: 'Kẻ tay không thì nét cong queo như con giun.',
      minDuration: 3.4,
      sfxCues: [{ at: 0.6, name: 'crack' }],
      draw: drawWobblyScene,
    },
    {
      id: 'setup',
      transitionIn: 'zoom_dive',
      beats: [
        {
          id: 'clip-pencil',
          hudTime: { icon: 'play', label: 'BƯỚC 1' },
          meters: [],
          dialogue: 'LẤY THƯỚC CUỘN, LUỒN BÚT CHÌ VÀO CÁI KẸP CÀI LƯNG.',
          ttsText: 'Lấy thước cuộn, luồn bút chì vào cái kẹp cài lưng.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.05, name: 'zoom_whoosh' }, { at: 0.5, name: 'jab' }],
        },
        {
          id: 'lock',
          hudTime: { icon: 'play', label: 'BƯỚC 2' },
          meters: [],
          dialogue: 'MÓC THƯỚC VÀO MÉP GỖ, KÉO NGÒI BÚT RA 10 PHÂN RỒI KHÓA.',
          ttsText: 'Móc thước vào mép gỗ, kéo ngòi bút ra mười phân rồi khóa.',
          minDuration: 4.2,
          sfxCues: [{ at: 0.2, name: 'pop' }, { at: 0.56, name: 'jab' }],
        },
      ],
      draw: drawSetupScene,
    },
    {
      id: 'slide',
      transitionIn: 'hard_cut',
      beats: [
        {
          id: 'pull',
          hudTime: { icon: 'ff', label: 'BƯỚC 3' },
          meters: straight(0.15, 1),
          dialogue: 'GIỜ CHỈ VIỆC KÉO CẢ THƯỚC DỌC THEO MÉP. THẲNG TẮP!',
          ttsText: 'Giờ chỉ việc kéo cả thước dọc theo mép. Thẳng tắp!',
          minDuration: 4,
          sfxCues: [{ at: 0.1, name: 'zoom_whoosh' }, { at: 0.85, name: 'ding' }],
        },
        {
          id: 'parallel',
          hudTime: { icon: 'play', label: 'VÌ SAO?' },
          meters: [],
          dialogue: 'VÌ CHỖ NÀO NGÒI BÚT CŨNG CÁCH MÉP ĐÚNG 10 PHÂN.',
          ttsText: 'Vì chỗ nào ngòi bút cũng cách mép đúng mười phân.',
          minDuration: 3.8,
          sfxCues: [{ at: 0.1, name: 'pop' }, { at: 0.5, name: 'ding' }],
        },
      ],
      draw: drawSlideScene,
    },
    {
      id: 'curved-edge',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'pause', label: 'LƯU Ý' },
      meters: [],
      dialogue: 'NHƯNG MÉP CONG THÌ NÉT CŨNG CONG. NHỚ CHỌN MÉP THẲNG!',
      ttsText: 'Nhưng mép cong thì nét cũng cong. Nhớ chọn mép thẳng!',
      minDuration: 3.8,
      sfxCues: [{ at: 0.1, name: 'alert' }],
      draw: drawCurvedScene,
    },
    {
      id: 'finish',
      transitionIn: 'hard_cut',
      hudTime: { icon: 'clock', label: 'XONG!' },
      meters: [],
      dialogue: 'LƯU LẠI ĐI, LÚC ĐÓNG KỆ SẼ CẦN. BẠN ĐÃ THỬ CHƯA?',
      ttsText: 'Lưu lại đi, lúc đóng kệ sẽ cần. Bạn đã thử chưa?',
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
