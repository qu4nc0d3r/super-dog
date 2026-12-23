import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { buildRenderPlan } from '../renderer/render-episode.mjs';
import { resolveThumbnailTime } from '../renderer/thumbnail.mjs';
import { validateEpisode } from '../renderer/validate-episode.mjs';

const ROOT = process.cwd();

const timing = {
  totalDuration: 20,
  scenes: [
    { id: 'hook', start: 0, end: 5, beats: [{ id: 'hook-1', start: 0, end: 5 }] },
    {
      id: 'payoff',
      start: 5,
      end: 20,
      beats: [
        { id: 'a', start: 5, end: 10 },
        { id: 'b', start: 10, end: 20 },
      ],
    },
  ],
};

test('resolveThumbnailTime follows the chosen beat and defaults to 25% of the episode', () => {
  assert.equal(resolveThumbnailTime(undefined, timing), 5);
  assert.equal(resolveThumbnailTime({ scene: 'payoff', beat: 'b', at: 0.5 }, timing), 15);
  assert.equal(resolveThumbnailTime({ scene: 'payoff', at: 0.2 }, timing), 6, 'beat defaults to the first');
  assert.equal(resolveThumbnailTime({ scene: 'hook' }, timing), 4.75, 'at defaults to 0.95');
  assert.equal(
    resolveThumbnailTime({ scene: 'payoff', beat: 'b', at: 1 }, timing),
    19.95,
    'must stay on a real frame at the very end',
  );
  assert.throws(() => resolveThumbnailTime({ scene: 'nope' }, timing), /unknown scene "nope".*hook, payoff/);
  assert.throws(() => resolveThumbnailTime({ scene: 'payoff', beat: 'z' }, timing), /unknown beat "z".*a, b/);
});

test('buildRenderPlan extracts the thumbnail at the moment chosen in meta.json', () => {
  const plan = buildRenderPlan({
    episodeDir: path.join(ROOT, 'episodes', 'hot-shower-fart-smell'),
    outDir: path.join(ROOT, 'dist', 'x'),
    meta: { slug: 'hot-shower-fart-smell', fps: 30, thumbnail: { scene: 'payoff', beat: 'b', at: 0.5 } },
    port: 1234,
    totalDuration: 20,
    timing,
    env: {},
  });
  assert.equal(plan.thumbTimestamp, 15);
  assert.equal(plan.thumbCmd.args[plan.thumbCmd.args.indexOf('-ss') + 1], '15');
});

test('validateEpisode rejects a thumbnail that does not match the episode', async () => {
  const src = path.join(ROOT, 'episodes', 'hot-shower-fart-smell');
  const meta = JSON.parse(await fs.readFile(path.join(src, 'meta.json'), 'utf8'));
  // Keep the copy inside episodes/-like depth so relative engine imports resolve.
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-thumb-'));
  const dir = path.join(parent, 'episodes', meta.slug);
  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.symlink(path.join(ROOT, 'engine'), path.join(parent, 'engine'));
    await fs.copyFile(path.join(src, 'scenes.mjs'), path.join(dir, 'scenes.mjs'));
    const check = async (thumbnail) => {
      await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify({ ...meta, thumbnail }));
      return (await validateEpisode(dir)).errors.join('\n');
    };
    assert.equal(await check(undefined), '');
    assert.equal(await check({ scene: 'combo-verdict', at: 0.8 }), '');
    assert.match(await check('combo-verdict'), /"thumbnail" must be an object/);
    assert.match(await check({ scene: 'combo-verdict', at: 1.2 }), /"thumbnail\.at"/);
    assert.match(await check({ scene: 'missing' }), /unknown scene "missing"/);
    assert.match(await check({ scene: 'heat-convection-trap', beat: 'missing' }), /unknown beat "missing"/);
  } finally {
    await fs.rm(parent, { recursive: true, force: true });
  }
});
