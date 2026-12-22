import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  PALETTES,
  getPalette,
  BAYER_4X4,
  ditherFill,
  PixelBuffer,
  rasterizeHardAlpha,
  rasterizePath,
  drawSpriteGrid,
  selectSpriteFrame,
  drawOrganicSurface,
  sampleParticleBurst,
  sampleFlowAlongPath,
  sampleFloatingFlakes,
  drawRadarPulse,
  computeCameraTransform,
  applyCameraToBuffer,
  drawZoomDiveTransition,
  applyGlitchRewind,
  createGfxToolkit,
} from '../engine/gfx/index.mjs';
import { PIXEL_WIDTH, PIXEL_HEIGHT } from '../engine/core/constants.mjs';

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;

function pixelAt(buf, x, y) {
  const i = (y * buf.width + x) * 4;
  return [buf.data[i], buf.data[i + 1], buf.data[i + 2], buf.data[i + 3]];
}

function uniqueColorCount(buf, rect = { x: 0, y: 0, w: buf.width, h: buf.height }) {
  const colors = new Set();
  for (let y = rect.y; y < rect.y + rect.h; y += 1) {
    for (let x = rect.x; x < rect.x + rect.w; x += 1) {
      const [r, g, b, a] = pixelAt(buf, x, y);
      if (a > 0) {
        colors.add(`${r},${g},${b},${a}`);
      }
    }
  }
  return colors.size;
}

test('PALETTES defines all 5 16-bit SNES/GBA presets with valid #rrggbb tones and outline', () => {
  const expectedNames = [
    'medical_anatomy',
    'cosmic_space',
    'tech_circuit',
    'chemistry_heat',
    'nature_earth',
  ];
  const expectedToneKeys = ['primary', 'secondary', 'skin', 'highlight', 'danger'];

  for (const name of expectedNames) {
    const pal = PALETTES[name];
    assert.ok(pal, `Missing preset palette "${name}"`);
    for (const field of ['bg', 'bgDark', 'outline', 'accent', 'hudBg', 'hudBorder']) {
      assert.match(pal[field], HEX6_RE, `${name}.${field} must be valid #rrggbb`);
    }
    assert.ok(pal.tones && typeof pal.tones === 'object', `${name}.tones must exist`);
    for (const toneKey of expectedToneKeys) {
      const tone = pal.tones[toneKey];
      assert.ok(tone, `${name}.tones.${toneKey} must exist`);
      assert.match(tone.shadow, HEX6_RE, `${name}.tones.${toneKey}.shadow must be #rrggbb`);
      assert.match(tone.mid, HEX6_RE, `${name}.tones.${toneKey}.mid must be #rrggbb`);
      assert.match(tone.highlight, HEX6_RE, `${name}.tones.${toneKey}.highlight must be #rrggbb`);
      assert.notEqual(tone.shadow, tone.mid, `${name}.tones.${toneKey} shadow/mid must differ`);
      assert.notEqual(tone.mid, tone.highlight, `${name}.tones.${toneKey} mid/highlight must differ`);
    }
    assert.equal(getPalette(name), pal);
  }

  const customObj = { ...PALETTES.cosmic_space, accent: '#abcdef' };
  assert.equal(getPalette(customObj).accent, '#abcdef');
  assert.throws(() => getPalette('nonexistent_palette_xyz'), /Unknown palette/i);
});

test('PixelBuffer defaults to 180x320 and supports clear, primitives, snapshot, and blitToContext', () => {
  const buf = new PixelBuffer();
  assert.equal(buf.width, PIXEL_WIDTH);
  assert.equal(buf.height, PIXEL_HEIGHT);
  assert.equal(buf.data.length, PIXEL_WIDTH * PIXEL_HEIGHT * 4);

  buf.clear('#102030');
  assert.deepEqual(pixelAt(buf, 0, 0), [0x10, 0x20, 0x30, 255]);

  buf.setPixel(5, 6, '#ff0088');
  assert.deepEqual(pixelAt(buf, 5, 6), [0xff, 0x00, 0x88, 255]);

  buf.blendPixel(5, 6, '#00ff00', 0.5);
  const blended = pixelAt(buf, 5, 6);
  assert.ok(blended[0] > 100 && blended[0] < 150, `Expected red blend ~128, got ${blended[0]}`);
  assert.ok(blended[1] > 100 && blended[1] < 150, `Expected green blend ~128, got ${blended[1]}`);
  assert.equal(blended[3], 255);

  buf.fillRect(10, 10, 4, 3, '#abcdef');
  assert.deepEqual(pixelAt(buf, 10, 10), [0xab, 0xcd, 0xef, 255]);
  assert.deepEqual(pixelAt(buf, 13, 12), [0xab, 0xcd, 0xef, 255]);
  assert.deepEqual(pixelAt(buf, 14, 12), [0x10, 0x20, 0x30, 255]);

  buf.drawLine(20, 20, 25, 25, '#ffffff');
  assert.deepEqual(pixelAt(buf, 20, 20), [255, 255, 255, 255]);
  assert.deepEqual(pixelAt(buf, 23, 23), [255, 255, 255, 255]);
  assert.deepEqual(pixelAt(buf, 25, 25), [255, 255, 255, 255]);

  buf.fillCircle(40, 40, 3, '#44aa66');
  assert.deepEqual(pixelAt(buf, 40, 40), [0x44, 0xaa, 0x66, 255]);
  assert.deepEqual(pixelAt(buf, 43, 40), [0x44, 0xaa, 0x66, 255]);
  assert.deepEqual(pixelAt(buf, 44, 40), [0x10, 0x20, 0x30, 255]);

  buf.fillPolygon(
    [
      { x: 60, y: 10 },
      { x: 70, y: 10 },
      { x: 65, y: 20 },
    ],
    '#ffaa00',
  );
  assert.deepEqual(pixelAt(buf, 65, 13), [0xff, 0xaa, 0x00, 255]);
  assert.deepEqual(pixelAt(buf, 60, 19), [0x10, 0x20, 0x30, 255]);

  const snap = buf.snapshot();
  assert.ok(snap instanceof Uint8ClampedArray);
  assert.equal(snap.length, buf.data.length);
  buf.setPixel(0, 0, '#ffffff');
  assert.equal(snap[0], 0x10, 'snapshot must be an independent copy');

  let blitted = null;
  const mockCtx = {
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
    putImageData(imgData, dx, dy) {
      blitted = { imgData, dx, dy };
    },
  };
  buf.blitToContext(mockCtx);
  assert.ok(blitted);
  assert.equal(blitted.dx, 0);
  assert.equal(blitted.dy, 0);
  assert.equal(blitted.imgData.width, PIXEL_WIDTH);
  assert.equal(blitted.imgData.height, PIXEL_HEIGHT);
  assert.deepEqual(blitted.imgData.data, buf.data);
});

test('PixelBuffer.applyAutoOutline adds 1px outline strictly around opaque neighbors without mutating interior', () => {
  const buf = new PixelBuffer(10, 10);
  buf.fillRect(3, 3, 4, 4, '#cc5577');
  buf.setPixel(4, 4, '#ffee99');

  buf.applyAutoOutline('#112233');

  // Interior pixels must remain completely untouched
  assert.deepEqual(pixelAt(buf, 3, 3), [0xcc, 0x55, 0x77, 255]);
  assert.deepEqual(pixelAt(buf, 4, 4), [0xff, 0xee, 0x99, 255]);
  assert.deepEqual(pixelAt(buf, 6, 6), [0xcc, 0x55, 0x77, 255]);

  // Cardinal 1px border pixels around [3..6, 3..6] must receive outline color
  for (let x = 3; x <= 6; x += 1) {
    assert.deepEqual(pixelAt(buf, x, 2), [0x11, 0x22, 0x33, 255], `top outline (${x},2)`);
    assert.deepEqual(pixelAt(buf, x, 7), [0x11, 0x22, 0x33, 255], `bottom outline (${x},7)`);
  }
  for (let y = 3; y <= 6; y += 1) {
    assert.deepEqual(pixelAt(buf, 2, y), [0x11, 0x22, 0x33, 255], `left outline (2,${y})`);
    assert.deepEqual(pixelAt(buf, 7, y), [0x11, 0x22, 0x33, 255], `right outline (7,${y})`);
  }

  // Pixels 2px away must remain transparent (no cascading outline)
  assert.deepEqual(pixelAt(buf, 1, 4), [0, 0, 0, 0]);
  assert.deepEqual(pixelAt(buf, 8, 4), [0, 0, 0, 0]);
  assert.deepEqual(pixelAt(buf, 4, 1), [0, 0, 0, 0]);
  assert.deepEqual(pixelAt(buf, 4, 8), [0, 0, 0, 0]);
});

test('PixelBuffer.applyThreeToneShading shades opaque silhouette into shadow/mid/highlight without leaking transparency', () => {
  const buf = new PixelBuffer(20, 20);
  buf.fillCircle(10, 10, 6, '#ffffff');
  buf.applyThreeToneShading({
    shadowHex: '#223344',
    midHex: '#557799',
    highlightHex: '#aaccff',
  });

  // Exterior remains transparent
  assert.deepEqual(pixelAt(buf, 0, 0), [0, 0, 0, 0]);
  assert.deepEqual(pixelAt(buf, 19, 19), [0, 0, 0, 0]);

  // Top-left rim gets highlight, center gets mid, bottom-right rim gets shadow
  assert.deepEqual(pixelAt(buf, 6, 6), [0xaa, 0xcc, 0xff, 255]);
  assert.deepEqual(pixelAt(buf, 10, 10), [0x55, 0x77, 0x99, 255]);
  assert.deepEqual(pixelAt(buf, 14, 14), [0x22, 0x33, 0x44, 255]);
});

test('PixelBuffer.compositeFrom alpha-blends child buffer WITHOUT wiping uncovered background pixels', () => {
  const bg = new PixelBuffer(12, 12);
  bg.clear('#224466');

  const fg = new PixelBuffer(6, 6);
  fg.fillRect(1, 1, 2, 2, '#ee8822'); // opaque region
  fg.setPixel(4, 4, '#ffffff', 0.5); // semi-transparent region

  bg.compositeFrom(fg, 3, 4);

  // Uncovered background pixels inside and outside child bounds stay intact
  assert.deepEqual(pixelAt(bg, 0, 0), [0x22, 0x44, 0x66, 255]);
  assert.deepEqual(pixelAt(bg, 3, 4), [0x22, 0x44, 0x66, 255]);
  assert.deepEqual(pixelAt(bg, 8, 9), [0x22, 0x44, 0x66, 255]);

  // Opaque foreground pixels copied at offset (3+1, 4+1)
  assert.deepEqual(pixelAt(bg, 4, 5), [0xee, 0x88, 0x22, 255]);
  assert.deepEqual(pixelAt(bg, 5, 6), [0xee, 0x88, 0x22, 255]);

  // Semi-transparent pixel blended with background rather than replacing it
  const semi = pixelAt(bg, 7, 8);
  assert.ok(semi[0] > 0x22 && semi[0] < 0xff, `Expected blended R, got ${semi[0]}`);
  assert.equal(semi[3], 255);
});

test('ditherFill with ratio = 0.5 yields exact 50% checkerboard counts across 8x8', () => {
  assert.equal(BAYER_4X4.length, 4);
  for (const row of BAYER_4X4) {
    assert.equal(row.length, 4);
  }

  const buf = new PixelBuffer(8, 8);
  ditherFill(buf, 0, 0, 8, 8, '#112233', '#ddeeff', 0.5);

  let countA = 0;
  let countB = 0;
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const p = pixelAt(buf, x, y);
      const isA = p[0] === 0x11 && p[1] === 0x22 && p[2] === 0x33 && p[3] === 255;
      const isB = p[0] === 0xdd && p[1] === 0xee && p[2] === 0xff && p[3] === 255;
      assert.ok(isA || isB, `Unexpected dither color at (${x},${y}): ${p}`);
      if (isA) countA += 1;
      if (isB) countB += 1;

      // Verify exact alternating checkerboard at ratio = 0.5
      if (x > 0) {
        const left = pixelAt(buf, x - 1, y);
        assert.notDeepEqual(p, left, `Checkerboard violation horizontally at (${x},${y})`);
      }
      if (y > 0) {
        const up = pixelAt(buf, x, y - 1);
        assert.notDeepEqual(p, up, `Checkerboard violation vertically at (${x},${y})`);
      }
    }
  }
  assert.equal(countA, 32);
  assert.equal(countB, 32);
});

test('rasterizeHardAlpha thresholds semi-transparent edges (alpha < 128 -> 0, >= 128 -> 255)', () => {
  const width = 4;
  const height = 2;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const alphas = [0, 64, 127, 128, 190, 255, 10, 200];
  for (let i = 0; i < alphas.length; i += 1) {
    rgba[i * 4] = 10;
    rgba[i * 4 + 1] = 20;
    rgba[i * 4 + 2] = 30;
    rgba[i * 4 + 3] = alphas[i];
  }

  const out = rasterizeHardAlpha(rgba, width, height, '#ff8844');
  assert.ok(out instanceof PixelBuffer);
  assert.equal(out.width, width);
  assert.equal(out.height, height);

  for (let i = 0; i < alphas.length; i += 1) {
    const x = i % width;
    const y = Math.floor(i / width);
    const px = pixelAt(out, x, y);
    if (alphas[i] < 128) {
      assert.deepEqual(px, [0, 0, 0, 0], `alpha ${alphas[i]} must become transparent`);
    } else {
      assert.deepEqual(px, [0xff, 0x88, 0x44, 255], `alpha ${alphas[i]} must become opaque #ff8844`);
    }
  }
});

test('rasterizePath draws onto scratchCtx, applies hard alpha, 3-tone shading, 1px outline, and composites non-destructively', () => {
  const target = new PixelBuffer(16, 16);
  target.clear('#102030');

  const scratchPixels = new Uint8ClampedArray(16 * 16 * 4);
  const mockScratchCtx = {
    canvas: { width: 16, height: 16 },
    save() {},
    restore() {},
    setTransform() {},
    clearRect() {
      scratchPixels.fill(0);
    },
    fillTestBlock() {
      for (let y = 5; y < 11; y += 1) {
        for (let x = 5; x < 11; x += 1) {
          const i = (y * 16 + x) * 4;
          scratchPixels[i] = 255;
          scratchPixels[i + 1] = 255;
          scratchPixels[i + 2] = 255;
          scratchPixels[i + 3] = 220;
        }
      }
      // Semi-transparent fringe pixel that must be stripped (< 128)
      const fringe = (4 * 16 + 4) * 4;
      scratchPixels[fringe + 3] = 90;
    },
    getImageData() {
      return { width: 16, height: 16, data: new Uint8ClampedArray(scratchPixels) };
    },
  };

  const tone = PALETTES.medical_anatomy.tones.skin;
  rasterizePath(target, mockScratchCtx, {
    drawPathFn: (ctx) => ctx.fillTestBlock(),
    fillHex: tone.mid,
    outlineHex: '#110022',
    tone,
  });

  // Uncovered background stays intact (including where anti-aliased alpha 90 fringe was stripped)
  assert.deepEqual(pixelAt(target, 0, 0), [0x10, 0x20, 0x30, 255]);
  assert.deepEqual(pixelAt(target, 4, 4), [0x10, 0x20, 0x30, 255]);

  // 1px dark outline appears adjacent to rasterized block
  assert.deepEqual(pixelAt(target, 6, 4), [0x11, 0x00, 0x22, 255]);
  assert.deepEqual(pixelAt(target, 4, 6), [0x11, 0x00, 0x22, 255]);

  // Interior has zero semi-transparent pixels and has 3-tone shading
  assert.equal(pixelAt(target, 8, 8)[3], 255);
  assert.ok(uniqueColorCount(target, { x: 5, y: 5, w: 6, h: 6 }) >= 2);
});

test('drawSpriteGrid renders 4x4 ASCII matrix with flipX mirroring, transparent dots, and optional outline', () => {
  const buf = new PixelBuffer(12, 12);
  buf.clear('#101010');

  const grid = [
    'A...',
    'AB..',
    '..B.',
    '...C',
  ];
  const cmap = {
    A: '#ff0000',
    B: '#00ff00',
    C: '#0000ff',
  };

  drawSpriteGrid(buf, grid, cmap, 2, 3, { scale: 1, flipX: true });

  // Row 0 mirrored: '...A' -> (2,3) transparent bg, (5,3) red
  assert.deepEqual(pixelAt(buf, 2, 3), [0x10, 0x10, 0x10, 255]);
  assert.deepEqual(pixelAt(buf, 5, 3), [0xff, 0x00, 0x00, 255]);
  // Row 1 mirrored: '..BA' -> (4,4) green, (5,4) red
  assert.deepEqual(pixelAt(buf, 4, 4), [0x00, 0xff, 0x00, 255]);
  assert.deepEqual(pixelAt(buf, 5, 4), [0xff, 0x00, 0x00, 255]);
  // Row 2 mirrored: '.B..' -> (3,5) green
  assert.deepEqual(pixelAt(buf, 3, 5), [0x00, 0xff, 0x00, 255]);
  // Row 3 mirrored: 'C...' -> (2,6) blue
  assert.deepEqual(pixelAt(buf, 2, 6), [0x00, 0x00, 0xff, 255]);

  // Outline test preserves uncovered background
  const buf2 = new PixelBuffer(12, 12);
  buf2.clear('#203040');
  drawSpriteGrid(buf2, ['AA', 'AA'], { A: '#ffaa00' }, 4, 4, { scale: 1, outlineHex: '#050505' });
  assert.deepEqual(pixelAt(buf2, 4, 4), [0xff, 0xaa, 0x00, 255]);
  assert.deepEqual(pixelAt(buf2, 4, 3), [0x05, 0x05, 0x05, 255]);
  assert.deepEqual(pixelAt(buf2, 0, 0), [0x20, 0x30, 0x40, 255]);

  // selectSpriteFrame is pure and cycles at fps
  const frames = ['f0', 'f1', 'f2'];
  assert.equal(selectSpriteFrame(frames, 0.0, 6), 'f0');
  assert.equal(selectSpriteFrame(frames, 0.2, 6), 'f1');
  assert.equal(selectSpriteFrame(frames, 0.4, 6), 'f2');
  assert.equal(selectSpriteFrame(frames, 0.51, 6), 'f0');
  assert.equal(selectSpriteFrame(frames, 0.2, 6), 'f1');
});

test('[Review Focus #2] stateless particles and computeCameraTransform are deep-identical out of order (t = 3.2 -> 0.5 -> 3.2)', () => {
  const burstParams = {
    seed: 'ink-splash',
    originX: 90,
    originY: 160,
    count: 14,
    speed: 45,
    gravity: 65,
    life: 5.0,
  };
  const b1 = sampleParticleBurst({ ...burstParams, t: 3.2 });
  const bMid = sampleParticleBurst({ ...burstParams, t: 0.5 });
  const b2 = sampleParticleBurst({ ...burstParams, t: 3.2 });
  assert.ok(b1.length > 0);
  assert.deepEqual(b1, b2);
  assert.notDeepEqual(b1, bMid);

  const flowParams = {
    seed: 'bloodstream',
    points: [
      { x: 10, y: 120 },
      { x: 90, y: 140 },
      { x: 170, y: 110 },
    ],
    count: 10,
    speed: 28,
  };
  const f1 = sampleFlowAlongPath({ ...flowParams, t: 3.2 });
  const fMid = sampleFlowAlongPath({ ...flowParams, t: 0.5 });
  const f2 = sampleFlowAlongPath({ ...flowParams, t: 3.2 });
  assert.equal(f1.length, 10);
  assert.deepEqual(f1, f2);
  assert.notDeepEqual(f1, fMid);

  const flakeParams = {
    seed: 'scab-flakes',
    bounds: { x: 10, y: 20, w: 160, h: 120 },
    count: 12,
    vy: 15,
  };
  const fl1 = sampleFloatingFlakes({ ...flakeParams, t: 3.2 });
  const flMid = sampleFloatingFlakes({ ...flakeParams, t: 0.5 });
  const fl2 = sampleFloatingFlakes({ ...flakeParams, t: 3.2 });
  assert.equal(fl1.length, 12);
  assert.deepEqual(fl1, fl2);
  assert.notDeepEqual(fl1, flMid);
  for (const flake of fl1) {
    assert.ok(flake.x >= 10 && flake.x < 170);
    assert.ok(flake.y >= 20 && flake.y < 140);
  }

  const camParams = { zoom: 1.5, panX: -8, panY: 12, shakeAmp: 3, seed: 'needle-jab' };
  const c1 = computeCameraTransform({ ...camParams, t: 3.2 });
  const cMid = computeCameraTransform({ ...camParams, t: 0.5 });
  const c2 = computeCameraTransform({ ...camParams, t: 3.2 });
  assert.deepEqual(c1, c2);
  assert.notDeepEqual(c1, cMid);
  assert.equal(c1.scale, 1.5);
});

test('drawOrganicSurface supports all 6 textured kinds deterministically and clips strictly to rect', () => {
  const kinds = [
    'epidermis_bricks',
    'collagen_waves',
    'blood_vessel',
    'skin_pores',
    'circuit_grid',
    'starfield_dither',
  ];
  const rect = { x: 10, y: 12, w: 64, h: 40 };

  for (const kind of kinds) {
    const bufA = new PixelBuffer(90, 70);
    const bufB = new PixelBuffer(90, 70);
    const pal = kind === 'starfield_dither'
      ? PALETTES.cosmic_space
      : kind === 'circuit_grid'
        ? PALETTES.tech_circuit
        : PALETTES.medical_anatomy;

    drawOrganicSurface(bufA, kind, rect, pal, 2.4, 'surface-seed');
    drawOrganicSurface(bufB, kind, rect, pal, 0.3, 'surface-seed');
    bufB.clear();
    drawOrganicSurface(bufB, kind, rect, pal, 2.4, 'surface-seed');

    assert.deepEqual(bufA.data, bufB.data, `${kind} must be deterministic across out-of-order t`);
    assert.ok(
      uniqueColorCount(bufA, rect) >= 3,
      `${kind} must render rich multi-tone 16-bit texture (>= 3 colors), not a flat fill`,
    );

    // Strictly clipped: pixels outside rect must stay untouched transparent
    assert.deepEqual(pixelAt(bufA, 9, 12), [0, 0, 0, 0], `${kind} bled left of rect`);
    assert.deepEqual(pixelAt(bufA, 74, 12), [0, 0, 0, 0], `${kind} bled right of rect`);
    assert.deepEqual(pixelAt(bufA, 10, 11), [0, 0, 0, 0], `${kind} bled above rect`);
    assert.deepEqual(pixelAt(bufA, 10, 52), [0, 0, 0, 0], `${kind} bled below rect`);
  }
});

test('drawRadarPulse, applyCameraToBuffer, drawZoomDiveTransition, and applyGlitchRewind work cleanly', () => {
  const pulseBuf = new PixelBuffer(40, 40);
  drawRadarPulse(pulseBuf, 20, 20, 14, 0.4, '#ff6644');
  assert.ok(uniqueColorCount(pulseBuf) >= 1, 'drawRadarPulse should draw ring pixels');

  const camBuf = new PixelBuffer(20, 20);
  camBuf.clear('#111111');
  camBuf.fillRect(8, 8, 4, 4, '#eecc44');
  applyCameraToBuffer(camBuf, { scale: 2, tx: 0, ty: 0 }, '#000000');
  // 4x4 centered square zoomed 2x covers [6..13, 6..13]
  assert.deepEqual(pixelAt(camBuf, 7, 7), [0xee, 0xcc, 0x44, 255]);
  assert.deepEqual(pixelAt(camBuf, 12, 12), [0xee, 0xcc, 0x44, 255]);

  const diveBuf = new PixelBuffer(60, 80);
  diveBuf.clear('#24162b');
  drawZoomDiveTransition(diveBuf, 0.5, PALETTES.medical_anatomy, 'dive-1');
  assert.ok(uniqueColorCount(diveBuf) >= 3, 'zoom dive should draw crisp multi-color speed-lines');

  // applyGlitchRewind converges byte-identically to frame0Pixels at progress = 1.0
  const frame0 = new PixelBuffer(32, 32);
  ditherFill(frame0, 0, 0, 32, 32, '#1d2b53', '#ff77a8', 0.5);
  frame0.fillCircle(16, 16, 7, '#00e436');
  const frame0Pixels = frame0.snapshot();

  const rewindBuf = new PixelBuffer(32, 32);
  rewindBuf.clear('#5f574f');
  applyGlitchRewind(rewindBuf, frame0Pixels, 0.5, 'rewind-seed');
  assert.notDeepEqual(rewindBuf.data, frame0Pixels, 'mid-rewind should still be glitching');

  applyGlitchRewind(rewindBuf, frame0Pixels, 1.0, 'rewind-seed');
  assert.deepEqual(rewindBuf.data, frame0Pixels, 'rewind at progress=1.0 must be byte-identical to frame0Pixels');
});

test('createGfxToolkit exposes all bound helpers and engine/gfx has zero node:* imports', () => {
  const buf = new PixelBuffer(40, 40);
  buf.clear('#121224');
  const toolkit = createGfxToolkit(buf, null);

  assert.equal(toolkit.buf, buf);
  for (const key of [
    'ditherFill',
    'sprite',
    'surface',
    'rasterizePath',
    'particleBurst',
    'flow',
    'flakes',
    'radarPulse',
    'createLayer',
    'composite',
  ]) {
    assert.equal(typeof toolkit[key], 'function', `toolkit.${key} must be a function`);
  }

  const layer = toolkit.createLayer();
  assert.ok(layer instanceof PixelBuffer);
  assert.equal(layer.width, 40);
  assert.equal(layer.height, 40);
  layer.fillRect(5, 5, 4, 4, '#ffaa22');
  toolkit.composite(layer, 2, 3);
  assert.deepEqual(pixelAt(buf, 7, 8), [0xff, 0xaa, 0x22, 255]);
  assert.deepEqual(pixelAt(buf, 0, 0), [0x12, 0x12, 0x24, 255]);

  toolkit.ditherFill(0, 0, 8, 8, '#102030', '#405060', 0.5);
  assert.equal(uniqueColorCount(buf, { x: 0, y: 0, w: 8, h: 8 }), 2);

  // Enforce zero node:* imports so engine/gfx works identically in browser HTML5 Canvas
  const gfxDir = path.join(process.cwd(), 'engine', 'gfx');
  const files = fs.readdirSync(gfxDir).filter((f) => f.endsWith('.mjs'));
  assert.ok(files.length >= 7);
  for (const file of files) {
    const src = fs.readFileSync(path.join(gfxDir, file), 'utf8');
    assert.doesNotMatch(src, /from\s+['"]node:/, `${file} must not import node:* modules`);
    assert.doesNotMatch(src, /\brequire\s*\(/, `${file} must not call require()`);
  }
});

test('edge cases: ditherFill extremes, rising flakes, vertical blood_vessel, unknown surface kind, transition determinism', () => {
  const b0 = new PixelBuffer(8, 8);
  ditherFill(b0, 0, 0, 8, 8, '#112233', '#ddeeff', 0);
  assert.deepEqual(pixelAt(b0, 0, 0), [0x11, 0x22, 0x33, 255]);
  assert.equal(uniqueColorCount(b0), 1);

  ditherFill(b0, 0, 0, 8, 8, '#112233', '#ddeeff', 1);
  assert.deepEqual(pixelAt(b0, 7, 7), [0xdd, 0xee, 0xff, 255]);
  assert.equal(uniqueColorCount(b0), 1);

  // Rising flakes (negative vy) stay wrapped inside bounds
  const rising = sampleFloatingFlakes({
    seed: 'embers',
    t: 4.7,
    bounds: { x: 5, y: 10, w: 50, h: 40 },
    count: 15,
    vy: -22,
  });
  assert.equal(rising.length, 15);
  for (const fl of rising) {
    assert.ok(fl.x >= 5 && fl.x < 55, `flake x=${fl.x} out of bounds`);
    assert.ok(fl.y >= 10 && fl.y < 50, `flake y=${fl.y} out of bounds`);
  }

  // Vertical blood vessel orientation & unknown surface error
  const vert = new PixelBuffer(40, 80);
  drawOrganicSurface(vert, 'blood_vessel', { x: 8, y: 4, w: 20, h: 72 }, PALETTES.medical_anatomy, 1.1, 'v-vessel');
  assert.ok(uniqueColorCount(vert, { x: 8, y: 4, w: 20, h: 72 }) >= 3);
  assert.throws(
    () => drawOrganicSurface(vert, 'invalid_surface', { x: 0, y: 0, w: 10, h: 10 }, PALETTES.medical_anatomy, 0, 0),
    /Unknown organic surface kind/i,
  );

  // Transition determinism across out-of-order calls
  const dA = new PixelBuffer(40, 60);
  dA.clear('#201030');
  drawZoomDiveTransition(dA, 0.45, PALETTES.cosmic_space, 'z-seed');

  const dB = new PixelBuffer(40, 60);
  dB.clear('#201030');
  drawZoomDiveTransition(dB, 0.8, PALETTES.cosmic_space, 'z-seed');
  dB.clear('#201030');
  drawZoomDiveTransition(dB, 0.45, PALETTES.cosmic_space, 'z-seed');
  assert.deepEqual(dA.data, dB.data);

  const f0 = new PixelBuffer(24, 24);
  f0.clear('#2244aa');
  const f0Snap = f0.snapshot();
  const gA = new PixelBuffer(24, 24);
  gA.clear('#aa4422');
  applyGlitchRewind(gA, f0Snap, 0.5, 'g-seed');

  const gB = new PixelBuffer(24, 24);
  gB.clear('#aa4422');
  applyGlitchRewind(gB, f0Snap, 0.2, 'g-seed');
  gB.clear('#aa4422');
  applyGlitchRewind(gB, f0Snap, 0.5, 'g-seed');
  assert.deepEqual(gA.data, gB.data);
});

test('drawRadarPulse plots all 4 cardinal ring points identically without top gap or bottom double-blend', () => {
  const buf = new PixelBuffer(40, 40);
  buf.clear('#102030');
  // progress = 0.4 => easeOutCubic(0.4) = 0.784 => r = round(lerp(1, 14, 0.784)) = 11
  drawRadarPulse(buf, 20, 20, 14, 0.4, '#ff6644');
  const r = 11;
  const bg = [0x10, 0x20, 0x30, 255];
  const top = pixelAt(buf, 20, 20 - r);
  const bottom = pixelAt(buf, 20, 20 + r);
  const left = pixelAt(buf, 20 - r, 20);
  const right = pixelAt(buf, 20 + r, 20);

  assert.notDeepEqual(top, bg, 'top cardinal pixel (12 o\'clock) must be plotted');
  assert.deepEqual(top, right, 'top and right cardinal pixels must have identical RGBA');
  assert.deepEqual(bottom, right, 'bottom cardinal pixel must not be double-blended');
  assert.deepEqual(left, right, 'left and right cardinal pixels must have identical RGBA');
});

test('applyCameraToBuffer samples pixel centers symmetrically for sub-pixel shake and ±1px pan', () => {
  const makeMarker = () => {
    const b = new PixelBuffer(11, 11);
    b.clear('#111111');
    b.setPixel(5, 5, '#ffdd33');
    return b;
  };

  // Sub-pixel symmetric shake (+0.1 vs -0.1): both stay centered with 0px shift
  const subPos = makeMarker();
  applyCameraToBuffer(subPos, { scale: 1, tx: 0.1, ty: 0.1 }, '#000000');
  const subNeg = makeMarker();
  applyCameraToBuffer(subNeg, { scale: 1, tx: -0.1, ty: -0.1 }, '#000000');
  assert.deepEqual(pixelAt(subPos, 5, 5), [0xff, 0xdd, 0x33, 255]);
  assert.deepEqual(pixelAt(subNeg, 5, 5), [0xff, 0xdd, 0x33, 255]);
  assert.deepEqual(subPos.data, subNeg.data);

  // Integer symmetric pan (+1 vs -1) on both axes
  const panRight = makeMarker();
  applyCameraToBuffer(panRight, { scale: 1, tx: 1, ty: 0 }, '#000000');
  assert.deepEqual(pixelAt(panRight, 6, 5), [0xff, 0xdd, 0x33, 255]);
  assert.deepEqual(pixelAt(panRight, 5, 5), [0x11, 0x11, 0x11, 255]);

  const panLeft = makeMarker();
  applyCameraToBuffer(panLeft, { scale: 1, tx: -1, ty: 0 }, '#000000');
  assert.deepEqual(pixelAt(panLeft, 4, 5), [0xff, 0xdd, 0x33, 255]);
  assert.deepEqual(pixelAt(panLeft, 5, 5), [0x11, 0x11, 0x11, 255]);

  const panDown = makeMarker();
  applyCameraToBuffer(panDown, { scale: 1, tx: 0, ty: 1 }, '#000000');
  assert.deepEqual(pixelAt(panDown, 5, 6), [0xff, 0xdd, 0x33, 255]);

  const panUp = makeMarker();
  applyCameraToBuffer(panUp, { scale: 1, tx: 0, ty: -1 }, '#000000');
  assert.deepEqual(pixelAt(panUp, 5, 4), [0xff, 0xdd, 0x33, 255]);
});

test('rasterizePath resets scratchCtx via beginPath() and guarantees restore() even when drawPathFn throws', () => {
  const target = new PixelBuffer(8, 8);
  const events = [];
  const mockCtx = {
    canvas: { width: 8, height: 8 },
    save() { events.push('save'); },
    setTransform() { events.push('setTransform'); },
    clearRect() { events.push('clearRect'); },
    beginPath() { events.push('beginPath'); },
    restore() { events.push('restore'); },
    getImageData() {
      return { width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4) };
    },
  };

  rasterizePath(target, mockCtx, {
    drawPathFn: () => { events.push('draw'); },
    fillHex: '#ffffff',
  });
  assert.deepEqual(events, ['save', 'setTransform', 'clearRect', 'beginPath', 'draw', 'restore']);

  events.length = 0;
  assert.throws(
    () =>
      rasterizePath(target, mockCtx, {
        drawPathFn: () => {
          events.push('draw-throws');
          throw new Error('boom');
        },
        fillHex: '#ffffff',
      }),
    /boom/,
  );
  assert.ok(events.includes('beginPath'), 'beginPath must run before drawPathFn');
  assert.equal(events[events.length - 1], 'restore', 'restore must run in finally even on throw');
});

test('PixelBuffer.drawLine safely ignores non-finite coordinates without infinite-looping', () => {
  const buf = new PixelBuffer(10, 10);
  buf.clear('#112233');
  const before = buf.snapshot();

  buf.drawLine(NaN, 1, 5, 5, '#ffffff');
  buf.drawLine(1, NaN, 5, 5, '#ffffff');
  buf.drawLine(1, 1, Infinity, 5, '#ffffff');
  buf.drawLine(1, 1, 5, -Infinity, '#ffffff');

  assert.deepEqual(buf.data, before, 'non-finite drawLine calls must be no-ops');
});


