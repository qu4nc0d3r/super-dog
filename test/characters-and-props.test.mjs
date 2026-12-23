import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CELL_MOODS,
  EXPRESSIONS,
  HAIR_STYLES,
  HAIR_TONES,
  MOLECULE_KINDS,
  OUTFITS,
  POSES,
  PixelBuffer,
  SKIN_TONES,
  applyVolumeShading,
  createGfxToolkit,
  drawCell,
  drawCharacter,
  drawGasCloud,
  drawMolecule,
  makeRamp,
  parseHexColor,
} from '../engine/gfx/index.mjs';

const TONE = { shadow: '#803020', mid: '#c06040', highlight: '#f0a080' };

function paint(fn, w = 180, h = 320) {
  const buf = new PixelBuffer(w, h);
  fn(buf);
  return Buffer.from(buf.data);
}

const character = (options) => paint((buf) => drawCharacter(buf, { x: 90, y: 200, ...options }));

function bounds(pixels, w = 180) {
  const box = { left: Infinity, right: -1, top: Infinity, bottom: -1 };
  for (let i = 0; i * 4 < pixels.length; i += 1) {
    if (pixels[i * 4 + 3] === 0) continue;
    const x = i % w;
    const y = Math.floor(i / w);
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y);
  }
  return box;
}

test('applyVolumeShading lights a ball from the top left using all five ramp steps', () => {
  const layer = new PixelBuffer(41, 41);
  layer.fillCircle(20, 20, 18, TONE.mid);
  applyVolumeShading(layer, TONE);
  const luma = (x, y) => layer.getPixel(x, y).slice(0, 3).reduce((a, b) => a + b, 0);
  assert.ok(luma(12, 10) > luma(20, 24), 'top left must be brighter than the center');
  assert.ok(luma(20, 20) > luma(31, 32), 'center must be brighter than the bottom right');

  const used = new Set();
  for (let y = 0; y < 41; y += 1) {
    for (let x = 0; x < 41; x += 1) {
      const [r, g, b, a] = layer.getPixel(x, y);
      if (a > 0) used.add(`${r},${g},${b}`);
    }
  }
  const ramp = Object.values(makeRamp(TONE)).map((hex) => parseHexColor(hex).slice(0, 3).join(','));
  assert.deepEqual([...used].sort(), ramp.sort());
});

test('drawCharacter is deterministic and every expression, pose, hair style, and outfit looks different', () => {
  assert.ok(character({ t: 1.3, talking: true }).equals(character({ t: 1.3, talking: true })));
  const variants = {
    expression: EXPRESSIONS,
    pose: POSES,
    hairStyle: HAIR_STYLES,
    outfit: OUTFITS,
    skin: Object.keys(SKIN_TONES),
    hair: Object.keys(HAIR_TONES),
    view: ['front', 'right', 'left'],
  };
  for (const [option, values] of Object.entries(variants)) {
    const images = new Set(values.map((value) => character({ [option]: value }).toString('base64')));
    assert.equal(images.size, values.length, `${option} values must each change the drawing`);
  }
});

test('drawCharacter animates breathing, blinking, and lip sync from t alone', () => {
  assert.ok(!character({ t: 0.6 }).equals(character({ t: 1.8 })), 'breathing');
  assert.ok(!character({ t: 2.85 }).equals(character({ t: 2.95 })), 'blinking');
  const mouths = new Set([0, 0.05, 0.1, 0.15, 0.2].map((t) => character({ t, talking: true }).toString('base64')));
  assert.ok(mouths.size > 1, 'lip sync');
});

test('drawCharacter never clips: every combination stays inside its own layer', () => {
  for (const view of ['front', 'right', 'left']) {
    for (const pose of POSES) {
      for (const hairStyle of HAIR_STYLES) {
        for (const t of [0, 0.2, 0.6]) {
          const box = bounds(character({ view, pose, hairStyle, t, expression: 'shock' }));
          const where = `${view}/${pose}/${hairStyle}`;
          assert.ok(box.left > 90 - 52 && box.right < 90 + 51, `${where} touches a side: ${JSON.stringify(box)}`);
          assert.ok(box.top > 200 - 98, `${where} touches the top`);
        }
      }
    }
  }
});

test('drawCharacter, drawMolecule, and drawCell reject unknown options by name', () => {
  assert.throws(() => character({ expression: 'smug' }), /unknown expression "smug".*neutral/);
  assert.throws(() => character({ pose: 'fly' }), /unknown pose/);
  assert.throws(() => character({ hairStyle: 'mohawk' }), /unknown hairStyle/);
  assert.throws(() => character({ skin: 'plaid' }), /unknown skin/);
  assert.throws(() => character({ x: undefined }), /numeric x and y/);
  const buf = new PixelBuffer(20, 20);
  assert.throws(() => drawMolecule(buf, { x: 5, y: 5, kind: 'unobtainium' }), /unknown kind/);
  assert.throws(() => drawCell(buf, { x: 5, y: 5, tone: TONE, mood: 'bored' }), /unknown mood/);
});

test('props draw distinct variants and the toolkit exposes every shared helper', () => {
  const distinct = (images) => new Set(images.map((i) => i.toString('base64'))).size;
  assert.equal(
    distinct(MOLECULE_KINDS.map((kind) => paint((b) => drawMolecule(b, { x: 30, y: 30, kind }), 60, 60))),
    MOLECULE_KINDS.length,
  );
  assert.equal(
    distinct(CELL_MOODS.map((mood) => paint((b) => drawCell(b, { x: 30, y: 30, tone: TONE, mood }), 60, 60))),
    CELL_MOODS.length,
  );
  const cloud = (t) => paint((b) => drawGasCloud(b, { x: 40, y: 40, radius: 16, t }), 80, 80);
  assert.ok(cloud(0.5).equals(cloud(0.5)));
  assert.ok(!cloud(0).equals(cloud(0.5)));

  const calls = {
    character: [{ x: 90, y: 200 }],
    gasCloud: [{ x: 60, y: 60 }],
    molecule: [{ x: 60, y: 60 }],
    droplet: [{ x: 60, y: 60 }],
    cell: [{ x: 60, y: 60, tone: TONE }],
    showerhead: [{ x: 100, y: 80 }],
    solid: [[[[10, 10], [40, 10], [40, 40], [10, 40]]], TONE, { outlineHex: '#000000' }],
    groundShadow: [60, 60, 20, 5],
  };
  for (const [name, args] of Object.entries(calls)) {
    const pixels = paint((buf) => createGfxToolkit(buf)[name](...args));
    assert.ok(pixels.some((v) => v !== 0), `gfx.${name} drew nothing`);
  }
});
