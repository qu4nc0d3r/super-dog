import assert from 'node:assert/strict';
import test from 'node:test';

import { poseHead, renderHead } from '../engine/gfx/xianxia/head3d.mjs';

const stubCanvas = (w, h) => {
  const canvas = { w, h, data: null };
  return [canvas, { createImageData: () => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (img) => { canvas.data = img.data; } }];
};
const render = (options) => renderHead(stubCanvas, { unit: 8, ...options });
const LID = 159;
const LOWER_LID = 145;

test('renderHead is deterministic and fills the face', () => {
  const a = render({ pose: { yaw: 0.2 }, jaw: 0.4 });
  const b = render({ pose: { yaw: 0.2 }, jaw: 0.4 });
  assert.deepEqual(a.canvas.data, b.canvas.data);
  let filled = 0;
  for (let i = 3; i < a.canvas.data.length; i += 4) filled += a.canvas.data[i] ? 1 : 0;
  assert.ok(filled > 0.3 * a.canvas.w * a.canvas.h, `only ${filled} pixels`);
});

test('lids close and the jaw opens without moving the upper lip', () => {
  const rest = render({});
  const shut = render({ lids: 0 });
  const open = render({ jaw: 1 });
  assert.ok(rest.at(LOWER_LID)[1] - rest.at(LID)[1] > 25);
  assert.ok(Math.abs(shut.at(LOWER_LID)[1] - shut.at(LID)[1]) < 1);
  assert.equal(open.at(13)[1], rest.at(13)[1]);
  assert.ok(open.at(14)[1] - rest.at(14)[1] > 5);
});

test('poseHead leaves a neutral head alone and turns the nose with yaw', () => {
  assert.deepEqual(poseHead([10, 20, 30]).map(Math.round), [10, 20, 30]);
  assert.ok(poseHead([0, 130, -200], { yaw: 0.3 })[0] > 50);
});
