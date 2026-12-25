import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  OUTPUT_WIDTH,
  OUTPUT_HEIGHT,
  PIXEL_WIDTH,
  PIXEL_HEIGHT,
  TEXT_WIDTH,
  TEXT_HEIGHT,
  SAFE_ZONE,
  SAFE_ZONE_TEXT,
  REEL_BUTTONS_TEXT,
  WATERMARK_TEXT,
  WATERMARK_TEXT_RECT,
  drawWatermark,
  isRectInsideSafeZone,
  drawSafeZoneOverlay,
  DIALOGUE_FONT_PX,
  DIALOGUE_LINE_HEIGHT,
  MAX_DIALOGUE_CHARS_PER_LINE,
  MAX_DIALOGUE_LINES,
  DIALOGUE_BOX_TEXT_RECT,
  wrapDialogueText,
  sliceTypewriterText,
  drawDialogueBox,
  drawHud,
  drawCallouts,
  computeCalloutLayout,
} from '../engine/ui/index.mjs';
import { createStageCompositor } from '../engine/core/surface.mjs';
import {
  parsePlayerParams,
  createEpisodeRenderer,
} from '../engine/player.mjs';
import { computeDefaultTiming } from '../engine/core/timeline.mjs';
import { PALETTES, PixelBuffer } from '../engine/gfx/index.mjs';

const ROOT = process.cwd();

function createMockCanvas(width = 0, height = 0) {
  const ops = [];
  let lastImageData = null;

  const ctx = {
    canvas: null,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    imageSmoothingEnabled: true,
    ops,
    get lastImageData() {
      return lastImageData;
    },
    save() {
      ops.push({ op: 'save' });
    },
    restore() {
      ops.push({ op: 'restore' });
    },
    setTransform(...args) {
      ops.push({ op: 'setTransform', args });
    },
    setLineDash(dash) {
      ops.push({ op: 'setLineDash', dash: [...dash] });
    },
    clearRect(x, y, w, h) {
      ops.push({ op: 'clearRect', x, y, w, h });
    },
    fillRect(x, y, w, h) {
      ops.push({ op: 'fillRect', x, y, w, h, fillStyle: this.fillStyle });
    },
    strokeRect(x, y, w, h) {
      ops.push({ op: 'strokeRect', x, y, w, h, strokeStyle: this.strokeStyle, lineWidth: this.lineWidth });
    },
    beginPath() {
      ops.push({ op: 'beginPath' });
    },
    moveTo(x, y) {
      ops.push({ op: 'moveTo', x, y });
    },
    lineTo(x, y) {
      ops.push({ op: 'lineTo', x, y });
    },
    stroke() {
      ops.push({ op: 'stroke', strokeStyle: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fill() {
      ops.push({ op: 'fill', fillStyle: this.fillStyle });
    },
    fillText(text, x, y) {
      ops.push({
        op: 'fillText',
        text,
        x,
        y,
        font: this.font,
        fillStyle: this.fillStyle,
        textBaseline: this.textBaseline,
        textAlign: this.textAlign,
      });
    },
    measureText(text) {
      const len = Array.from(String(text)).length;
      const px = parseInt(this.font, 10) || 12;
      return { width: len * Math.round(px * 0.55) };
    },
    createLinearGradient(x0, y0, x1, y1) {
      const stops = [];
      return {
        kind: 'linearGradient',
        coords: [x0, y0, x1, y1],
        stops,
        addColorStop(offset, color) {
          stops.push([offset, color]);
        },
      };
    },
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
    putImageData(imageData, x, y) {
      lastImageData = {
        width: imageData.width,
        height: imageData.height,
        data: new Uint8ClampedArray(imageData.data),
      };
      ops.push({ op: 'putImageData', width: imageData.width, height: imageData.height, x, y });
    },
    drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
      ops.push({
        op: 'drawImage',
        src,
        sx,
        sy,
        sw,
        sh,
        dx,
        dy,
        dw,
        dh,
        imageSmoothingEnabled: this.imageSmoothingEnabled,
      });
    },
  };

  const canvas = {
    width,
    height,
    ctx,
    getContext(kind) {
      assert.equal(kind, '2d');
      return ctx;
    },
  };
  ctx.canvas = canvas;
  return canvas;
}

test('Safe Zone constants match exact 1080x1920 and 360x640 coordinates and enclose DIALOGUE_BOX_TEXT_RECT', () => {
  assert.equal(OUTPUT_WIDTH, 1080);
  assert.equal(OUTPUT_HEIGHT, 1920);
  assert.equal(PIXEL_WIDTH, 180);
  assert.equal(PIXEL_HEIGHT, 320);
  assert.equal(TEXT_WIDTH, 360);
  assert.equal(TEXT_HEIGHT, 640);

  assert.deepEqual(SAFE_ZONE, { left: 48, top: 180, right: 920, bottom: 1500 });
  assert.deepEqual(SAFE_ZONE_TEXT, { left: 16, top: 60, right: 306, bottom: 500 });
  assert.equal(Object.isFrozen(SAFE_ZONE), true);
  assert.equal(Object.isFrozen(SAFE_ZONE_TEXT), true);

  // DIALOGUE_BOX_TEXT_RECT scaled x3 must lie strictly inside SAFE_ZONE
  const rect = DIALOGUE_BOX_TEXT_RECT;
  assert.deepEqual(rect, { x: 18, y: 434, w: 264, h: 64 });
  assert.ok(rect.x * 3 >= SAFE_ZONE.left, `x*3 (${rect.x * 3}) must be >= 48`);
  assert.ok(rect.y * 3 >= SAFE_ZONE.top, `y*3 (${rect.y * 3}) must be >= 180`);
  assert.ok((rect.x + rect.w) * 3 <= SAFE_ZONE.right, `(x+w)*3 (${(rect.x + rect.w) * 3}) must be <= 920`);
  assert.ok((rect.y + rect.h) * 3 <= SAFE_ZONE.bottom, `(y+h)*3 (${(rect.y + rect.h) * 3}) must be <= 1500`);

  assert.equal(isRectInsideSafeZone(rect, 'text'), true);
  assert.equal(
    isRectInsideSafeZone({ x: rect.x * 3, y: rect.y * 3, w: rect.w * 3, h: rect.h * 3 }, 'output'),
    true,
  );
  assert.equal(isRectInsideSafeZone({ x: 47, y: 180, w: 100, h: 100 }, 'output'), false);
  assert.equal(isRectInsideSafeZone({ x: 48, y: 179, w: 100, h: 100 }, 'output'), false);
  assert.equal(isRectInsideSafeZone({ x: 800, y: 200, w: 121, h: 100 }, 'output'), false);
  assert.equal(isRectInsideSafeZone({ x: 100, y: 1500, w: 100, h: 61 }, 'output'), false);
  assert.equal(isRectInsideSafeZone({ x: 18, y: 64, w: -5, h: 20 }, 'text'), false);
  assert.equal(isRectInsideSafeZone(null, 'output'), false);

  const mockCanvas = createMockCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  drawSafeZoneOverlay(mockCanvas.ctx);
  const fills = mockCanvas.ctx.ops.filter((o) => o.op === 'fillRect');
  const strokes = mockCanvas.ctx.ops.filter((o) => o.op === 'strokeRect');
  assert.ok(fills.length >= 4, 'Safe zone overlay should shade all 4 exclusion margins');
  assert.ok(strokes.length >= 1, 'Safe zone overlay should outline the safe zone box');
});

test('Locked dialogue typography constants are immutable and exact', () => {
  assert.equal(DIALOGUE_FONT_PX, 12);
  assert.equal(DIALOGUE_LINE_HEIGHT, 16);
  assert.equal(MAX_DIALOGUE_LINES, 3);
  assert.equal(MAX_DIALOGUE_CHARS_PER_LINE, 26);
});

test('[Review Focus #1] wrapDialogueText accepts valid Vietnamese text and flags overflowing Vietnamese text', () => {
  const okText = 'TẾ BÀO DỌN DẸP ĂN MỰC NHƯNG KHÔNG PHÁ ĐƯỢC.';
  const okResult = wrapDialogueText(okText);
  assert.equal(okResult.overflows, false);
  assert.ok(okResult.lines.length >= 1 && okResult.lines.length <= MAX_DIALOGUE_LINES);
  for (const line of okResult.lines) {
    assert.ok(
      Array.from(line).length <= MAX_DIALOGUE_CHARS_PER_LINE,
      `Wrapped line "${line}" exceeds ${MAX_DIALOGUE_CHARS_PER_LINE} chars`,
    );
  }
  assert.equal(okResult.lines.join(' '), okText);

  const longText =
    'NHỮNG TẾ BÀO ĐẠI THỰC BÀO ĐANG LIÊN TỤC BẢO VỆ LỚP BIỂU BÌ VÀ HẠ BÌ CỦA BẠN SUỐT HÀNG CHỤC NĂM TRỜI KHÔNG NGỪNG NGHỈ';
  const longResult = wrapDialogueText(longText);
  assert.equal(longResult.overflows, true);
  assert.ok(longResult.lines.length > MAX_DIALOGUE_LINES);

  // Decomposed NFD Vietnamese should normalize to NFC so diacritics do not inflate char counts
  const nfdText = okText.normalize('NFD');
  const nfdResult = wrapDialogueText(nfdText);
  assert.equal(nfdResult.overflows, false);
  assert.deepEqual(nfdResult.lines, okResult.lines);

  // Empty / whitespace text
  assert.deepEqual(wrapDialogueText(''), { lines: [], overflows: false });
  assert.deepEqual(wrapDialogueText('   \n  '), { lines: [], overflows: false });

  // Single over-long token gets split cleanly rather than exceeding maxCharsPerLine
  const tokenRes = wrapDialogueText('ABCDEFGHIJKLMNOPQRSTUVWXYZ1234', 10);
  assert.equal(tokenRes.lines.length, 3);
  assert.equal(tokenRes.overflows, false);
  for (const line of tokenRes.lines) {
    assert.ok(Array.from(line).length <= 10);
  }
});

test('sliceTypewriterText slices by Unicode code points without splitting surrogate pairs and completes at >= 0.999', () => {
  const sample = '🧬 TẾ BÀO 🔥 100%';
  const codePoints = Array.from(sample);

  assert.deepEqual(sliceTypewriterText(sample, 0), { visibleText: '', complete: false });

  for (let i = 1; i < 10; i += 1) {
    const p = i / 10;
    const res = sliceTypewriterText(sample, p);
    assert.equal(res.complete, false, `progress=${p} should not be complete`);
    // Verify no unpaired UTF-16 surrogates exist in visibleText
    assert.equal(
      res.visibleText.isWellFormed(),
      true,
      `visibleText at progress=${p} split a surrogate pair`,
    );
    assert.equal(res.visibleText, codePoints.slice(0, Array.from(res.visibleText).length).join(''));
  }

  assert.deepEqual(sliceTypewriterText(sample, 0.999), { visibleText: sample, complete: true });
  assert.deepEqual(sliceTypewriterText(sample, 1.0), { visibleText: sample, complete: true });
  assert.deepEqual(sliceTypewriterText(sample, 1.5), { visibleText: sample, complete: true });
  assert.deepEqual(sliceTypewriterText('', 0.2), { visibleText: '', complete: true });
});

test('drawDialogueBox renders locked 12px Fusion Pixel text inside Safe Zone with blinking indicator on completion', () => {
  const emptyCanvas = createMockCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  drawDialogueBox(emptyCanvas.ctx, {
    text: '   ',
    progress: 1,
    t: 0,
    palette: PALETTES.medical_anatomy,
  });
  assert.equal(emptyCanvas.ctx.ops.length, 0, 'Empty dialogue must not draw a dialogue box');

  const partialCanvas = createMockCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  drawDialogueBox(partialCanvas.ctx, {
    text: 'CƠ THỂ COI MỰC XĂM LÀ KẺ XÂM NHẬP.',
    progress: 0.5,
    t: 0.1,
    palette: PALETTES.medical_anatomy,
  });
  const partialTexts = partialCanvas.ctx.ops.filter((o) => o.op === 'fillText');
  assert.ok(partialTexts.length > 0);
  for (const op of partialTexts) {
    assert.match(op.font, /\b12px\b/, 'Dialogue font size must be locked at 12px');
    assert.match(op.font, /Fusion Pixel/, 'Dialogue font family must be Fusion Pixel');
    assert.notEqual(op.text, '▼', 'Incomplete typewriter must not show blinking arrow');
  }

  const completeCanvas = createMockCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  drawDialogueBox(completeCanvas.ctx, {
    text: 'CƠ THỂ COI MỰC XĂM LÀ KẺ XÂM NHẬP.',
    progress: 1.0,
    t: 0.0,
    palette: PALETTES.medical_anatomy,
  });
  const completeTexts = completeCanvas.ctx.ops.filter((o) => o.op === 'fillText');
  assert.ok(
    completeTexts.some((o) => o.text === '▼'),
    'Completed dialogue at blink-on phase must draw ▼ indicator',
  );

  // Every fillRect drawn by dialogue box must remain inside SAFE_ZONE_TEXT
  const rects = completeCanvas.ctx.ops.filter((o) => o.op === 'fillRect');
  assert.ok(rects.length > 5, 'Dialogue box should draw drop shadow, fill, and double pixel border');
  for (const r of rects) {
    assert.equal(
      isRectInsideSafeZone({ x: r.x, y: r.y, w: r.w, h: r.h }, 'text'),
      true,
      `Dialogue rect ${JSON.stringify(r)} leaked outside SAFE_ZONE_TEXT`,
    );
  }
});

test('drawHud anchors strictly inside SAFE_ZONE_TEXT top-left (18, 64) using 16px VT323', () => {
  const emptyCanvas = createMockCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  drawHud(emptyCanvas.ctx, { hudTime: null, meters: [], palette: PALETTES.medical_anatomy });
  assert.equal(emptyCanvas.ctx.ops.length, 0, 'HUD without hudTime or meters should draw nothing');

  const canvas = createMockCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  drawHud(canvas.ctx, {
    hudTime: { icon: 'ff', label: 'GIỜ 6' },
    meters: [{ label: 'SƯNG', value: 0.72, color: '#e63946' }],
    palette: PALETTES.medical_anatomy,
  });

  const textOps = canvas.ctx.ops.filter((o) => o.op === 'fillText');
  assert.ok(textOps.some((o) => o.text.includes('GIỜ 6')));
  assert.ok(textOps.some((o) => o.text.includes('SƯNG')));
  for (const op of textOps) {
    assert.match(op.font, /\b16px\b/, 'HUD font size must be 16px');
    assert.match(op.font, /VT323/, 'HUD font family must be VT323');
    assert.ok(op.x >= 18, `HUD text x (${op.x}) must be >= 18`);
    assert.ok(op.y >= 64, `HUD text y (${op.y}) must be >= 64`);
  }

  for (const r of canvas.ctx.ops.filter((o) => o.op === 'fillRect')) {
    assert.equal(
      isRectInsideSafeZone({ x: r.x, y: r.y, w: r.w, h: r.h }, 'text'),
      true,
      `HUD rect ${JSON.stringify(r)} leaked outside SAFE_ZONE_TEXT`,
    );
  }

  // Verify meter translucent dark RPG backing plate + 1px outline are drawn behind meter text
  const backingIdx = canvas.ctx.ops.findIndex(
    (o) => o.op === 'fillRect' && o.fillStyle === 'rgba(8, 14, 28, 0.80)',
  );
  const meterTextIdx = canvas.ctx.ops.findIndex(
    (o) => o.op === 'fillText' && o.text === 'SƯNG',
  );
  assert.ok(backingIdx !== -1, 'Meter must render translucent dark RPG backing plate');
  assert.ok(
    backingIdx < meterTextIdx,
    'Meter backing plate must be drawn before meter label text',
  );

  // Stress-test long meter label + many stacked meters: every backing plate & bar must stay inside SAFE_ZONE_TEXT and above dialogue box
  const stressCanvas = createMockCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  drawHud(stressCanvas.ctx, {
    hudTime: { icon: 'play', label: 'NGÀY 100' },
    meters: Array.from({ length: 20 }, (_, idx) => ({
      label: idx === 0 ? 'CHỈ SỐ PHẢN ỨNG VIÊM CỰC KỲ DÀI VƯỢT QUÁ CHIỀU RỘNG BÌNH THƯỜNG' : `M${idx}`,
      value: 0.48,
      color: '#e63946',
    })),
    palette: PALETTES.medical_anatomy,
  });

  const stressPlates = stressCanvas.ctx.ops.filter(
    (o) => o.op === 'fillRect' && o.fillStyle === 'rgba(8, 14, 28, 0.80)',
  );
  assert.ok(stressPlates.length >= 1 && stressPlates.length < 20, 'Height clamping should stop stacking meters before dialogue box');
  for (const r of stressCanvas.ctx.ops.filter((o) => o.op === 'fillRect')) {
    assert.equal(
      isRectInsideSafeZone({ x: r.x, y: r.y, w: r.w, h: r.h }, 'text'),
      true,
      `Stress HUD rect ${JSON.stringify(r)} leaked outside SAFE_ZONE_TEXT`,
    );
    assert.ok(
      r.y + r.h <= DIALOGUE_BOX_TEXT_RECT.y - 8,
      `Stress HUD rect bottom (${r.y + r.h}) encroached on dialogue box (${DIALOGUE_BOX_TEXT_RECT.y})`,
    );
  }
});

test('drawCallouts scales 180x320 targets x2 to 360x640, clamps label boxes inside SAFE_ZONE_TEXT, and uses 12px VT323', () => {
  const layoutNear = computeCalloutLayout({ x: 50, y: 120, label: 'MỰC XĂM' });
  assert.equal(layoutNear.targetX, 100);
  assert.equal(layoutNear.targetY, 240);
  assert.equal(isRectInsideSafeZone(layoutNear.box, 'text'), true);

  // Extreme out-of-bounds target & explicit label coords must still clamp strictly inside SAFE_ZONE_TEXT
  const layoutTopLeft = computeCalloutLayout({
    x: 2,
    y: 5,
    labelX: -50,
    labelY: -50,
    label: 'BIỂU BÌ',
  });
  assert.equal(isRectInsideSafeZone(layoutTopLeft.box, 'text'), true);

  const layoutBottomRight = computeCalloutLayout({
    x: 175,
    y: 310,
    labelX: 200,
    labelY: 400,
    label: 'ĐẠI THỰC BÀO',
  });
  assert.equal(isRectInsideSafeZone(layoutBottomRight.box, 'text'), true);

  const canvas = createMockCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  const rendered = drawCallouts(
    canvas.ctx,
    [
      { x: 50, y: 120, label: 'MỰC XĂM' },
      { targetX: 170, targetY: 300, label: 'ĐẠI THỰC BÀO' },
    ],
    PALETTES.medical_anatomy,
  );
  assert.equal(rendered.length, 2);

  const textOps = canvas.ctx.ops.filter((o) => o.op === 'fillText');
  assert.ok(textOps.some((o) => o.text === 'MỰC XĂM'));
  assert.ok(textOps.some((o) => o.text === 'ĐẠI THỰC BÀO'));
  for (const op of textOps) {
    assert.match(op.font, /\b12px\b/, 'Callout label font size must be 12px');
    assert.match(op.font, /VT323/, 'Callout label font family must be VT323');
  }
  const strokeOps = canvas.ctx.ops.filter((o) => o.op === 'stroke');
  assert.ok(strokeOps.length >= 2, 'Callouts must draw leader lines');
});

test('text stays clear of the Reel button column and the copyright mark', () => {
  const box = DIALOGUE_BOX_TEXT_RECT;
  assert.ok(box.x + box.w + 2 <= REEL_BUTTONS_TEXT.left);

  const low = computeCalloutLayout({ x: 170, y: 200, labelX: 170, labelY: 215, label: 'BÀN TAY' });
  assert.ok(low.box.x + low.box.w <= REEL_BUTTONS_TEXT.left);

  const high = computeCalloutLayout({ x: 170, y: 40, labelX: 170, labelY: 0, label: 'BÀN TAY' });
  assert.ok(high.box.y >= WATERMARK_TEXT_RECT.y + WATERMARK_TEXT_RECT.h);

  const canvas = createMockCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  drawWatermark(canvas.ctx);
  assert.equal(WATERMARK_TEXT, 'GIẢI MÃ QUANH TA');
  assert.ok(canvas.ctx.ops.some((o) => o.op === 'fillText' && o.text === WATERMARK_TEXT));
  for (const r of canvas.ctx.ops.filter((o) => o.op === 'fillRect')) {
    assert.equal(isRectInsideSafeZone(r, 'text'), true);
  }
});

test('createStageCompositor wires 180x320 pixel/scratch + 360x640 text and composites 6x/3x with smoothing disabled', () => {
  const outputCanvas = createMockCanvas(10, 10);
  const compositor = createStageCompositor(outputCanvas, {
    createCanvas: (w, h) => createMockCanvas(w, h),
  });

  assert.equal(outputCanvas.width, OUTPUT_WIDTH);
  assert.equal(outputCanvas.height, OUTPUT_HEIGHT);
  assert.equal(compositor.pixelCanvas.width, PIXEL_WIDTH);
  assert.equal(compositor.pixelCanvas.height, PIXEL_HEIGHT);
  assert.equal(compositor.scratchCanvas.width, PIXEL_WIDTH);
  assert.equal(compositor.scratchCanvas.height, PIXEL_HEIGHT);
  assert.equal(compositor.textCanvas.width, TEXT_WIDTH);
  assert.equal(compositor.textCanvas.height, TEXT_HEIGHT);

  compositor.outputCtx.imageSmoothingEnabled = true;
  compositor.composite();

  const draws = compositor.outputCtx.ops.filter((o) => o.op === 'drawImage');
  assert.equal(draws.length, 2);
  assert.equal(draws[0].src, compositor.pixelCanvas);
  assert.equal(draws[0].sw, PIXEL_WIDTH);
  assert.equal(draws[0].sh, PIXEL_HEIGHT);
  assert.equal(draws[0].dw, OUTPUT_WIDTH);
  assert.equal(draws[0].dh, OUTPUT_HEIGHT);
  assert.equal(draws[0].imageSmoothingEnabled, false);

  assert.equal(draws[1].src, compositor.textCanvas);
  assert.equal(draws[1].sw, TEXT_WIDTH);
  assert.equal(draws[1].sh, TEXT_HEIGHT);
  assert.equal(draws[1].dw, OUTPUT_WIDTH);
  assert.equal(draws[1].dh, OUTPUT_HEIGHT);
  assert.equal(draws[1].imageSmoothingEnabled, false);
});

test('createEpisodeRenderer manages unified PixelBuffer lifecycle, single blit, zoom_dive, glitch_rewind, and deterministic out-of-order seek', () => {
  const outputCanvas = createMockCanvas(OUTPUT_WIDTH, OUTPUT_HEIGHT);
  const compositor = createStageCompositor(outputCanvas, {
    createCanvas: (w, h) => createMockCanvas(w, h),
  });

  const meta = { slug: 'unit-demo', fps: 30, lang: 'vi', palette: 'medical_anatomy' };
  const seenStates = [];

  const episode = {
    scenes: [
      {
        id: 'intro',
        transitionIn: 'none',
        hudTime: { icon: 'play', label: 'GIỜ 1' },
        dialogue: 'MỞ ĐẦU.',
        minDuration: 2.0,
        draw(buf, state) {
          assert.ok(buf instanceof PixelBuffer);
          assert.equal(state.buf, buf);
          assert.equal(typeof state.gfx.ditherFill, 'function');
          assert.equal(typeof state.ui.callout, 'function');
          assert.equal(state.palette.name, 'medical_anatomy');
          seenStates.push(state);
          buf.clear('#224466');
          buf.fillRect(20, 40, 40, 40, '#ff8844');
          state.ui.callout({ x: 40, y: 60, label: 'MỰC XĂM' });
        },
      },
      {
        id: 'dive',
        transitionIn: 'zoom_dive',
        hudTime: { icon: 'ff', label: 'GIỜ 2' },
        dialogue: 'LẶN SÂU.',
        minDuration: 2.0,
        draw(buf) {
          buf.clear('#102030');
          buf.fillRect(70, 120, 40, 40, '#66ddaa');
        },
      },
      {
        id: 'rewind',
        transitionIn: 'glitch_rewind',
        hudTime: { icon: 'rewind', label: 'TUA LẠI' },
        dialogue: '',
        minDuration: 1.5,
        draw(buf) {
          buf.clear('#882244');
          buf.fillRect(10, 10, 80, 80, '#ffff66');
        },
      },
    ],
  };

  const timing = computeDefaultTiming(meta, episode);
  const renderer = createEpisodeRenderer({
    meta,
    episode,
    timing,
    compositor,
    safeZone: true,
  });

  // Frame 0 snapshot captured cleanly during init
  const frame0 = renderer.getFrame0Snapshot();
  assert.equal(frame0.length, PIXEL_WIDTH * PIXEL_HEIGHT * 4);

  // Seek to intro (t=0.5), verify single blitToContext and composite
  compositor.pixelCtx.ops.length = 0;
  compositor.textCtx.ops.length = 0;
  compositor.outputCtx.ops.length = 0;

  renderer.renderFrame(0.5);
  assert.equal(
    compositor.pixelCtx.ops.filter((o) => o.op === 'putImageData').length,
    1,
    'player must blit PixelBuffer onto pixelCtx exactly ONCE per seek(t)',
  );
  assert.equal(
    compositor.outputCtx.ops.filter((o) => o.op === 'drawImage').length,
    2,
    'player must composite pixelCanvas + textCanvas onto outputCanvas',
  );
  assert.ok(
    compositor.textCtx.ops.some((o) => o.op === 'fillText' && o.text === 'MỰC XĂM'),
    'Queued scene callout must be rendered on textCtx',
  );
  assert.ok(
    compositor.textCtx.ops.some((o) => o.op === 'strokeRect'),
    'safeZone=true must draw Safe Zone overlay on textCtx',
  );

  // Out-of-order determinism check: seek dive(intro) -> intro -> dive(intro)
  const diveStart = timing.scenes[1].start;
  renderer.renderFrame(diveStart + 0.2);
  const diveMidA = new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data);

  renderer.renderFrame(0.0);
  const frame0Seek = new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data);
  assert.deepEqual(frame0Seek, frame0, 'seek(0) must match pre-rendered frame0Snapshot');

  renderer.renderFrame(diveStart + 0.2);
  const diveMidB = new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data);
  assert.deepEqual(diveMidA, diveMidB, 'Out-of-order seek(t) must be byte-identical');

  // Zoom dive must alter scene during sceneTime < 0.45 and leave raw scene intact after 0.45
  renderer.renderFrame(diveStart + 0.8);
  const diveSettled = new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data);
  assert.notDeepEqual(diveMidA, diveSettled, 'zoom_dive must visually affect sceneTime < 0.45');
  // At settled time, pixel (0, 0) should be exact scene clear color #102030
  assert.deepEqual(Array.from(diveSettled.slice(0, 4)), [0x10, 0x20, 0x30, 255]);

  // Glitch rewind at end of final scene must converge byte-identically to frame 0
  const rewindStart = timing.scenes[2].start;
  const rewindEnd = timing.scenes[2].end;

  renderer.renderFrame(rewindStart + 0.75);
  const rewindMid = new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data);
  assert.notDeepEqual(rewindMid, frame0, 'Mid-rewind should still show glitch transition');

  renderer.renderFrame(rewindEnd - 1 / 30);
  const rewindFinalFrame = new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data);
  assert.deepEqual(
    rewindFinalFrame,
    frame0,
    'Final frame of glitch_rewind scene must converge byte-identically to frame 0',
  );

  renderer.renderFrame(timing.totalDuration);
  const rewindAtEnd = new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data);
  assert.deepEqual(rewindAtEnd, frame0, 't=totalDuration on glitch_rewind must match frame 0');
});

test('parsePlayerParams handles episode, timing, render, and safeZone query params', () => {
  assert.deepEqual(
    parsePlayerParams('?episode=tattoo-ink-skin&timing=..%2Fassets%2Ftiming.json&render=1&safeZone=1'),
    {
      episode: 'tattoo-ink-skin',
      timing: '../assets/timing.json',
      render: true,
      safeZone: true,
    },
  );
  assert.deepEqual(parsePlayerParams('?episode=demo'), {
    episode: 'demo',
    timing: null,
    render: false,
    safeZone: false,
  });
});

test('engine/player.html uses relative paths for fonts.css and player.mjs and hides #controls when render=1', () => {
  const htmlPath = path.join(ROOT, 'engine/player.html');
  const html = fs.readFileSync(htmlPath, 'utf8');

  assert.match(html, /href=["']\.\/fonts\/fonts\.css["']/, 'player.html must link ./fonts/fonts.css relatively');
  assert.match(html, /src=["']\.\/player\.mjs["']/, 'player.html must load ./player.mjs relatively');
  assert.doesNotMatch(html, /https?:\/\//, 'player.html must not rely on external network assets');
  assert.match(html, /id=["']controls["']/, 'player.html must define #controls for interactive playback');
  assert.match(html, /id=["']stage["']/, 'player.html must define #stage canvas');
  assert.match(html, /render-mode/, 'player.html must support render-mode hiding');
  assert.match(html, /#controls[\s\S]*display:\s*none/, 'render-mode CSS must hide #controls');
  assert.match(html, /params\.get\(['"]render['"]\)/, 'player.html must check render query param before paint');
  assert.match(html, /window\.__fx/, 'player.html must initialize window.__fx synchronously');
  assert.match(html, /window\.ready/, 'player.html must initialize window.ready Promise synchronously');
});

test('engine/ui/, engine/core/surface.mjs, and engine/player.mjs contain zero node:* imports', () => {
  const files = [
    'engine/ui/safe-zone.mjs',
    'engine/ui/hud.mjs',
    'engine/ui/dialogue.mjs',
    'engine/ui/callouts.mjs',
    'engine/ui/index.mjs',
    'engine/core/surface.mjs',
    'engine/player.mjs',
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.doesNotMatch(src, /from\s+['"]node:/, `${rel} must not import node:* modules`);
    assert.doesNotMatch(src, /import\s*\(\s*['"]node:/, `${rel} must not dynamically import node:* modules`);
  }
});

test('portrait layer composites between pixel art and UI, only on frames that use it, and rewinds to frame 0', () => {
  const compositor = createStageCompositor(createMockCanvas(OUTPUT_WIDTH, OUTPUT_HEIGHT), {
    createCanvas: (w, h) => createMockCanvas(w, h),
  });
  const meta = { slug: 'fine-demo', fps: 30, lang: 'vi', palette: 'xianxia_jade' };
  const scene = (id, transitionIn, fill) => ({
    id,
    transitionIn,
    hudTime: { icon: 'play', label: 'A' },
    dialogue: '',
    minDuration: 2,
    draw(buf, state) {
      if (fill) state.fineLayer().fillRect(100, 200, 60, 60, fill);
    },
  });
  const episode = { scenes: [scene('a', 'none', '#ff0000'), scene('b', 'hard_cut', null), scene('c', 'zoom_dive', '#00ff00'), scene('d', 'glitch_rewind', null)] };
  const timing = computeDefaultTiming(meta, episode);
  const renderer = createEpisodeRenderer({ meta, episode, timing, compositor });
  const at = (t) => {
    compositor.outputCtx.ops.length = 0;
    renderer.renderFrame(t);
    return compositor.outputCtx.ops.filter((o) => o.op === 'drawImage').map((o) => o.src);
  };
  const finePixels = () => new Uint8ClampedArray(compositor.fineCtx.lastImageData.data);
  const { pixelCanvas, fineCanvas, textCanvas } = compositor;

  assert.deepEqual(at(0).map((c) => [pixelCanvas, fineCanvas, textCanvas].indexOf(c)), [0, 1, 2]);
  const first = finePixels();
  assert.deepEqual(at(timing.scenes[1].start + 1).map((c) => [pixelCanvas, fineCanvas, textCanvas].indexOf(c)), [0, 2]);

  at(timing.scenes[2].start + 0.4);
  const diving = finePixels();
  at(timing.scenes[2].start + 1);
  assert.notDeepEqual(diving, finePixels(), 'zoom_dive must move the portrait layer');

  at(timing.scenes[3].end - 1 / 30);
  assert.deepEqual(finePixels(), first, 'glitch_rewind must end on the portrait of frame 0');
});
