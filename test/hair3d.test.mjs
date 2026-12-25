import assert from 'node:assert/strict';
import test from 'node:test';

import { HAIR_BACK, HAIR_FRONT, flow, growHair, rasterHair, shadeHair } from '../engine/gfx/xianxia/hair3d.mjs';

const view = { w: 180, h: 320, scale: 0.1, x: 88, y: 122 };

test('hair is a pure function of pose and time', () => {
  const at = (t, yaw) => rasterHair(shadeHair({ yaw }, { t }), HAIR_FRONT, view);
  const first = at(1.5, 0.1);
  at(4, -0.3);
  assert.deepEqual(at(1.5, 0.1), first);
  assert.notDeepEqual(at(1.5, -0.1), first);
  assert.notDeepEqual(at(2.5, 0.1), first);
  assert.ok(first.some((v) => v > 0));
});

test('every strand is finite', () => {
  assert.ok(growHair().every(({ curve }) => curve.every(Number.isFinite)));
  assert.ok(shadeHair({ yaw: 0.3, pitch: 0.1 }).colors.every(Number.isFinite));
});

test('neighbouring roots give neighbouring strands on each side of the parting', () => {
  for (const kind of [0, 1]) {
    for (const [from, to] of [[0.03, 0.55], [0.58, 0.97]]) {
      for (const v of [0, 0.4, 0.9]) {
        for (let u = from; u < to; u += 0.01) {
          const [a, b] = [flow(kind, u, v), flow(kind, u + 0.002, v)];
          for (const p of [0, 1, a.length - 1]) {
            const q = p === a.length - 1 ? b.length - 1 : p;
            assert.ok(Math.hypot(...a[p].map((x, k) => x - b[q][k])) < 40, `kind ${kind} u ${u.toFixed(2)} v ${v} point ${p}`);
          }
        }
      }
    }
  }
});

test('hair behind the face is hidden and hair in front of it is not', () => {
  const shaded = shadeHair({});
  const face = (z) => ({ box: [-400, -400, 400, 620], unit: 800, width: 1, height: 2, depth: Float32Array.from([z, z]) });
  const opaque = (z) => rasterHair(shaded, HAIR_FRONT, view, face(z)).filter((v, i) => i % 4 === 3 && v === 255).length;
  assert.ok(opaque(-900) < opaque(900));
  assert.ok(rasterHair(shaded, HAIR_BACK, view).some((v) => v > 0));
});
