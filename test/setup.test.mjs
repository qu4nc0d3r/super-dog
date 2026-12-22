import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('root package.json is Node >=22.12 ESM with zero runtime dependencies', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.engines?.node, '>=22.12.0');
  assert.deepEqual(pkg.dependencies ?? {}, {});
  assert.ok(pkg.scripts?.test);
});

test('CI-only renderer/ci-deps pins exact seek2mp4@0.2.9 with lockfile', () => {
  const ciPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'renderer/ci-deps/package.json'), 'utf8'));
  assert.equal(ciPkg.dependencies?.seek2mp4, '0.2.9');
  assert.ok(fs.statSync(path.join(ROOT, 'renderer/ci-deps/package-lock.json')).size > 100);
});

test('SIL OFL Vietnamese pixel fonts and fonts.css are bundled locally within size budget', () => {
  for (const rel of [
    'engine/fonts/fusion-pixel-12px-proportional-latin.woff2',
    'engine/fonts/VT323-Regular.ttf',
    'engine/fonts/fonts.css',
    'engine/fonts/LICENSE-OFL.txt',
  ]) {
    const stat = fs.statSync(path.join(ROOT, rel));
    assert.ok(stat.size > 100, `${rel} must exist and be non-empty`);
  }
  const fusionSize = fs.statSync(path.join(ROOT, 'engine/fonts/fusion-pixel-12px-proportional-latin.woff2')).size;
  assert.ok(fusionSize < 2 * 1024 * 1024, `Fusion Pixel woff2 (${fusionSize} B) must stay under 2 MB`);
  const css = fs.readFileSync(path.join(ROOT, 'engine/fonts/fonts.css'), 'utf8');
  assert.match(css, /font-family:\s*['"]Fusion Pixel['"]/);
  assert.match(css, /font-family:\s*['"]VT323['"]/);
  assert.doesNotMatch(css, /https?:\/\//, 'fonts.css must not depend on external URLs');
});

test('.gitignore blocks media binaries, build outputs, caches, and Python venvs', () => {
  const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  for (const pattern of ['*.mp4', '*.wav', '*.m4a', '_site/', '.venv/', 'node_modules/', 'tmp/']) {
    assert.ok(gi.includes(pattern), `.gitignore missing ${pattern}`);
  }
});
