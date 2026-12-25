import assert from 'node:assert/strict';
import test from 'node:test';

import { INK_ACCENTS, INK_CAST, INK_POSES, paintInkClouds, paintInkFigure, paintInkLandscape, paintInkPine, quantizeInk } from '../engine/gfx/xianxia/ink.mjs';

/** Canvas stand-in that logs every call and property write. */
function record(fn) {
  const log = [];
  const gradient = { addColorStop: (...args) => log.push(args) };
  const ctx = new Proxy({}, {
    get: (_, key) => (...args) => {
      log.push([key, ...args]);
      return /Gradient/.test(String(key)) ? gradient : undefined;
    },
    set: (_, key, value) => {
      if (typeof value !== 'object') log.push([key, value]);
      return true;
    },
  });
  fn(ctx);
  return JSON.stringify(log);
}

test('every figure and pose is a pure function of time', () => {
  for (const who of Object.keys(INK_CAST)) {
    assert.ok(INK_ACCENTS[INK_CAST[who].accent]);
    for (const pose of Object.keys(INK_POSES)) {
      const at = (t) => record((ctx) => paintInkFigure(ctx, { x: 90, y: 200, who, pose, t }));
      const first = at(1.2);
      const later = at(2.9);
      assert.equal(at(1.2), first);
      assert.notEqual(later, first);
      // JSON writes NaN and Infinity as null
      assert.ok(!first.includes('null'), `${who} ${pose}`);
    }
  }
});

test('unknown names are refused', () => {
  assert.throws(() => paintInkFigure({}, { x: 0, y: 0, pose: 'nope' }), /Unknown ink figure/);
  assert.throws(() => paintInkFigure({}, { x: 0, y: 0, who: 'nope' }), /Unknown ink figure/);
});

test('scenery is a pure function of time', () => {
  for (const paint of [paintInkLandscape, paintInkPine, paintInkClouds]) {
    const at = (t) => record((ctx) => paint(ctx, { t }));
    const first = at(1);
    assert.notEqual(at(3), first);
    assert.equal(at(1), first);
    assert.ok(!first.includes('null'));
  }
});

test('pixels are reduced to a small opaque palette', () => {
  const data = Uint8ClampedArray.from({ length: 64 * 64 * 4 }, (_, i) => (i * 37) % 256);
  quantizeInk(data, 64);
  const colors = new Set();
  for (let i = 0; i < data.length; i += 4) {
    colors.add(data.slice(i, i + 3).join());
    assert.equal(data[i + 3], 255);
  }
  assert.ok(colors.size > 5 && colors.size <= 30);
});
