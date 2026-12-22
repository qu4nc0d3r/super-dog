import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  OUTPUT_HEIGHT,
  OUTPUT_WIDTH,
  PIXEL_HEIGHT,
  PIXEL_WIDTH,
} from '../engine/core/constants.mjs';
import { normalizeEpisode } from '../engine/core/normalize.mjs';
import {
  computeDefaultTiming,
  exportBeatsForTts,
  resolveTimelineState,
} from '../engine/core/timeline.mjs';
import { createStageCompositor } from '../engine/core/surface.mjs';
import { PixelBuffer, createGfxToolkit, getPalette } from '../engine/gfx/index.mjs';
import { createEpisodeRenderer } from '../engine/player.mjs';
import { validateEpisode } from '../renderer/validate-episode.mjs';
import { buildEpisodesCatalog, loadEpisodesFromDir } from '../site/build-site.mjs';

const ROOT = process.cwd();
const TATTOO_DIR = path.join(ROOT, 'episodes', 'tattoo-ink-skin');
const BLACK_HOLE_DIR = path.join(ROOT, 'episodes', 'black-hole-evaporation');

function createMockCanvas(width, height) {
  let canvasWidth = width;
  let canvasHeight = height;
  const ops = [];
  let lastImageData = null;

  const ctx = {
    canvas: null,
    imageSmoothingEnabled: true,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '12px monospace',
    textBaseline: 'top',
    textAlign: 'left',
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
    setTransform() {},
    translate() {},
    scale() {},
    rotate() {},
    clearRect(x, y, w, h) {
      ops.push({ op: 'clearRect', x, y, w, h });
    },
    fillRect(x, y, w, h) {
      ops.push({ op: 'fillRect', x, y, w, h, fillStyle: this.fillStyle });
    },
    strokeRect(x, y, w, h) {
      ops.push({ op: 'strokeRect', x, y, w, h, strokeStyle: this.strokeStyle });
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    bezierCurveTo() {},
    quadraticCurveTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    fill() {},
    stroke() {},
    setLineDash() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    measureText(text) {
      return { width: Array.from(String(text)).length * 6 };
    },
    fillText(text, x, y) {
      ops.push({ op: 'fillText', text: String(text), x, y, font: this.font });
    },
    drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
      ops.push({ op: 'drawImage', src, sx, sy, sw, sh, dx, dy, dw, dh });
    },
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
    putImageData(imageData, dx, dy) {
      lastImageData = {
        width: imageData.width,
        height: imageData.height,
        data: new Uint8ClampedArray(imageData.data),
      };
      ops.push({ op: 'putImageData', dx, dy });
    },
  };

  const canvas = {
    get width() {
      return canvasWidth;
    },
    set width(v) {
      canvasWidth = v;
    },
    get height() {
      return canvasHeight;
    },
    set height(v) {
      canvasHeight = v;
    },
    ctx,
    getContext(kind) {
      assert.equal(kind, '2d');
      return ctx;
    },
  };
  ctx.canvas = canvas;
  return canvas;
}

async function loadEpisodeBundle(dir) {
  const meta = JSON.parse(await fs.readFile(path.join(dir, 'meta.json'), 'utf8'));
  const scenesPath = path.join(dir, 'scenes.mjs');
  const scenesSource = await fs.readFile(scenesPath, 'utf8');
  const mod = await import(`${pathToFileURL(scenesPath).href}?test=${Date.now()}-${Math.random()}`);
  const episode = mod.episode ?? mod.default;
  return { meta, episode, scenesSource };
}

function assertPureOutOfOrderRendering(meta, episode, timing) {
  const outputCanvas = createMockCanvas(OUTPUT_WIDTH, OUTPUT_HEIGHT);
  const compositor = createStageCompositor(outputCanvas, {
    createCanvas: (w, h) => createMockCanvas(w, h),
  });

  const renderer = createEpisodeRenderer({
    meta,
    episode,
    timing,
    compositor,
    safeZone: false,
  });

  const frame0 = renderer.getFrame0Snapshot();
  assert.equal(frame0.length, PIXEL_WIDTH * PIXEL_HEIGHT * 4);

  const total = timing.totalDuration;
  const probeTimes = [
    0,
    Number((total * 0.17).toFixed(3)),
    Number((total * 0.43).toFixed(3)),
    Number((total * 0.72).toFixed(3)),
    Number(Math.max(0, total - 0.5).toFixed(3)),
  ];

  // Forward / scrambled pass A
  const passA = new Map();
  for (const t of [probeTimes[3], probeTimes[1], probeTimes[4], probeTimes[0], probeTimes[2]]) {
    const state = resolveTimelineState(episode, timing, t);
    renderer.renderFrame(t);
    passA.set(t, {
      state,
      pixels: new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data),
    });
  }

  // Reverse / scrambled pass B
  for (const t of [probeTimes[2], probeTimes[0], probeTimes[4], probeTimes[1], probeTimes[3]]) {
    const state = resolveTimelineState(episode, timing, t);
    renderer.renderFrame(t);
    const pixels = new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data);
    const prev = passA.get(t);
    assert.deepEqual(state, prev.state, `resolveTimelineState mismatch at t=${t}`);
    assert.deepEqual(pixels, prev.pixels, `Out-of-order pixel render mismatch at t=${t}`);
  }

  // Verify seamless glitch_rewind loop converges byte-identically to frame 0 on final frame
  const lastScene = timing.scenes[timing.scenes.length - 1];
  const fps = timing.fps || 30;
  renderer.renderFrame(Math.max(lastScene.start, lastScene.end - 1 / fps));
  const finalFrame = new Uint8ClampedArray(compositor.pixelCtx.lastImageData.data);
  assert.deepEqual(
    finalFrame,
    frame0,
    `${meta.slug}: final glitch_rewind frame must converge byte-identically to frame 0`,
  );
}

test('episodes/tattoo-ink-skin passes validation, bilingual VI contract, multi-beat scenes, transitions, and pure seek(t)', async () => {
  const result = await validateEpisode(TATTOO_DIR);
  assert.equal(result.ok, true, `Validation errors: ${result.errors.join('; ')}`);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);

  const { meta, episode, scenesSource } = await loadEpisodeBundle(TATTOO_DIR);
  assert.equal(meta.slug, 'tattoo-ink-skin');
  assert.equal(meta.lang, 'vi');
  assert.equal(meta.fps, 30);
  assert.equal(meta.palette, 'medical_anatomy');
  assert.equal(meta.musicMood, 'curious_science');
  assert.equal(meta.tts.enabled, false);
  assert.equal(meta.tts.voice, 'Hải Đăng');
  const codeOnly = scenesSource.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  assert.equal(/\bMath\.random\s*\(/.test(codeOnly), false, 'scenes.mjs must not use Math.random()');

  const normalized = normalizeEpisode(episode);
  assert.ok(
    normalized.scenes.length >= 6,
    `Expected >= 6 scenes in tattoo-ink-skin, got ${normalized.scenes.length}`,
  );
  assert.ok(
    normalized.scenes.some((s) => s.beats.length >= 2),
    'tattoo-ink-skin must contain at least one multi-beat scene (beats.length >= 2)',
  );
  assert.ok(
    normalized.scenes.some((s) => s.transitionIn === 'zoom_dive'),
    'tattoo-ink-skin must use zoom_dive transition',
  );
  assert.ok(
    normalized.scenes.some((s) => s.transitionIn === 'glitch_rewind'),
    'tattoo-ink-skin must use glitch_rewind transition',
  );
  assert.equal(
    normalized.scenes[normalized.scenes.length - 1].transitionIn,
    'glitch_rewind',
    'tattoo-ink-skin final scene must be glitch_rewind for seamless looping',
  );

  assert.ok(
    result.summary.totalDuration >= 30 && result.summary.totalDuration <= 46,
    `Expected tattoo-ink-skin duration in [30, 46]s, got ${result.summary.totalDuration}s`,
  );

  const timing = computeDefaultTiming(meta, episode, { estimateTts: false });
  assertPureOutOfOrderRendering(meta, episode, timing);
});

test('episodes/black-hole-evaporation passes validation, EN Kokoro-82M contract, dialogue-free zoom_dive beat, digits/units, and pure seek(t)', async () => {
  const result = await validateEpisode(BLACK_HOLE_DIR);
  assert.equal(result.ok, true, `Validation errors: ${result.errors.join('; ')}`);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);

  const { meta, episode, scenesSource } = await loadEpisodeBundle(BLACK_HOLE_DIR);
  assert.equal(meta.slug, 'black-hole-evaporation');
  assert.equal(meta.lang, 'en');
  assert.equal(meta.fps, 30);
  assert.equal(meta.palette, 'cosmic_space');
  assert.equal(meta.musicMood, 'cosmic_wonder');
  assert.equal(meta.tts.enabled, true);
  assert.equal(meta.tts.voice, 'af_heart');
  const codeOnly = scenesSource.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  assert.equal(/\bMath\.random\s*\(/.test(codeOnly), false, 'scenes.mjs must not use Math.random()');

  const normalized = normalizeEpisode(episode);
  assert.ok(
    normalized.scenes.length >= 4,
    `Expected >= 4 scenes in black-hole-evaporation, got ${normalized.scenes.length}`,
  );
  assert.ok(
    normalized.scenes.some((s) => s.transitionIn === 'zoom_dive'),
    'black-hole-evaporation must use zoom_dive transition',
  );
  assert.equal(
    normalized.scenes[normalized.scenes.length - 1].transitionIn,
    'glitch_rewind',
    'black-hole-evaporation final scene must be glitch_rewind for seamless looping',
  );

  // [Review Focus #3] Verify dialogue-free transition beat end-to-end across normalize, TTS export, and timing
  const diveScene = normalized.scenes.find(
    (s) => s.transitionIn === 'zoom_dive' && s.beats.some((b) => b.dialogue.trim() === ''),
  );
  assert.ok(diveScene, 'black-hole-evaporation must include a dialogue-free zoom_dive transition beat');
  const silentBeat = diveScene.beats.find((b) => b.dialogue.trim() === '');

  const ttsExport = exportBeatsForTts(meta, episode);
  const exportedDiveScene = ttsExport.scenes.find((s) => s.id === diveScene.id);
  const exportedSilentBeat = exportedDiveScene?.beats.find((b) => b.id === silentBeat.id);
  assert.equal(exportedSilentBeat?.text, '', 'Dialogue-free transition beat must export empty TTS text');

  const estTiming = computeDefaultTiming(meta, episode, { estimateTts: true });
  const timedDiveScene = estTiming.scenes.find((s) => s.id === diveScene.id);
  const timedSilentBeat = timedDiveScene?.beats.find((b) => b.id === silentBeat.id);
  assert.equal(timedSilentBeat?.speechStart, null, 'Dialogue-free transition beat must have speechStart === null');
  assert.equal(timedSilentBeat?.speechEnd, null, 'Dialogue-free transition beat must have speechEnd === null');
  assert.ok(
    Math.abs((timedSilentBeat.end - timedSilentBeat.start) - silentBeat.minDuration) < 1e-6,
    'Dialogue-free transition beat must preserve exact minDuration',
  );

  // Verify authentic English digits/units for Kokoro-82M verification
  const allSpokenText = result.summary.beats
    .map((b) => `${b.dialogue} ${b.ttsText}`)
    .join(' ');
  assert.match(allSpokenText, /100%/, 'black-hole-evaporation must include "100%" for Kokoro-82M digits/units verification');
  assert.match(
    allSpokenText,
    /60\s+billion\s+years/i,
    'black-hole-evaporation must include "60 billion years" for Kokoro-82M digits/units verification',
  );

  assert.ok(
    result.summary.totalDuration >= 14 && result.summary.totalDuration <= 24,
    `Expected black-hole-evaporation duration in [14, 24]s, got ${result.summary.totalDuration}s`,
  );

  const timing = computeDefaultTiming(meta, episode, { estimateTts: false });
  assertPureOutOfOrderRendering(meta, episode, timing);
});

test('site/build-site discovers and catalogs both reference episodes cleanly', async () => {
  const episodes = await loadEpisodesFromDir(path.join(ROOT, 'episodes'));
  const slugs = episodes.map((e) => e.slug).sort();
  assert.ok(slugs.includes('tattoo-ink-skin'), 'loadEpisodesFromDir should include tattoo-ink-skin');
  assert.ok(slugs.includes('black-hole-evaporation'), 'loadEpisodesFromDir should include black-hole-evaporation');

  const catalog = buildEpisodesCatalog({ episodes, releases: [] });
  assert.ok(catalog.some((e) => e.slug === 'tattoo-ink-skin' && e.lang === 'vi'));
  assert.ok(catalog.some((e) => e.slug === 'black-hole-evaporation' && e.lang === 'en'));
});

test('repeating particleBurst emitters keep seed aligned with cycle period across 30fps frames (no mid-flight teleporting)', async () => {
  const scratchCanvas = createMockCanvas(PIXEL_WIDTH, PIXEL_HEIGHT);

  async function verifyBurstContinuity(episodeDir, sceneId, beatId, spanSec) {
    const { meta, episode } = await loadEpisodeBundle(episodeDir);
    const normalized = normalizeEpisode(episode);
    const timing = computeDefaultTiming(meta, episode, { estimateTts: false });
    const palette = getPalette(meta.palette);

    const timedScene = timing.scenes.find((s) => s.id === sceneId);
    assert.ok(timedScene, `Missing timed scene "${sceneId}" in ${meta.slug}`);
    const timedBeat = beatId
      ? timedScene.beats.find((b) => b.id === beatId)
      : timedScene.beats[0];
    assert.ok(timedBeat, `Missing timed beat "${beatId ?? 'first'}" in ${meta.slug}/${sceneId}`);

    const sceneDef = normalized.scenes.find((s) => s.id === sceneId);
    const beatDef = sceneDef.beats.find((b) => b.id === timedBeat.id);

    const fps = meta.fps || 30;
    const startT = timedBeat.start + 0.05;
    const endT = Math.min(timedBeat.end - 0.05, startT + spanSec);
    const frameCount = Math.floor((endT - startT) * fps);
    assert.ok(frameCount >= 45, `Need >= 45 frames to straddle multiple burst cycles (got ${frameCount})`);

    let prevCalls = null;
    let wrapCount = 0;

    for (let f = 0; f <= frameCount; f += 1) {
      const t = Number((startT + f / fps).toFixed(6));
      const timelineState = resolveTimelineState(normalized, timing, t);
      const buf = new PixelBuffer(PIXEL_WIDTH, PIXEL_HEIGHT);
      buf.clear(palette.bgDark);

      const baseGfx = createGfxToolkit(buf, scratchCanvas.ctx);
      const recordedCalls = [];
      const spiedGfx = {
        ...baseGfx,
        particleBurst(opts) {
          recordedCalls.push({ seed: String(opts?.seed ?? ''), t: Number(opts?.t) });
          return baseGfx.particleBurst(opts);
        },
      };

      const state = {
        ...timelineState,
        scene: sceneDef,
        beat: beatDef,
        meta,
        buf,
        gfx: spiedGfx,
        ui: { callouts: [], callout() {} },
        palette,
        seed: `${meta.slug}:${sceneId}`,
      };

      sceneDef.draw(buf, state);

      assert.ok(
        recordedCalls.length >= 1,
        `${meta.slug}/${sceneId} should emit at least one particleBurst at t=${t}`,
      );

      if (prevCalls) {
        assert.equal(recordedCalls.length, prevCalls.length);
        for (let i = 0; i < recordedCalls.length; i += 1) {
          const prev = prevCalls[i];
          const curr = recordedCalls[i];
          assert.ok(curr.t >= 0, `${meta.slug}/${sceneId} particleBurst local t must be >= 0 (got ${curr.t})`);
          if (curr.t > prev.t) {
            assert.equal(
              curr.seed,
              prev.seed,
              `${meta.slug}/${sceneId} flipped particleBurst seed mid-flight at t=${t} (local t ${prev.t.toFixed(4)} -> ${curr.t.toFixed(4)}, seed "${prev.seed}" -> "${curr.seed}")`,
            );
          } else if (curr.t < prev.t) {
            assert.notEqual(
              curr.seed,
              prev.seed,
              `${meta.slug}/${sceneId} reused identical seed across burst wrap at t=${t} (seed "${curr.seed}")`,
            );
            wrapCount += 1;
          }
        }
      }

      prevCalls = recordedCalls;
    }

    assert.ok(
      wrapCount >= 2,
      `${meta.slug}/${sceneId} should exercise >= 2 complete burst cycles during 30fps sweep (saw ${wrapCount})`,
    );
  }

  // Straddles integer phase boundaries t*2.4 = 1.0, 2.0, 3.0, 4.0, 5.0 with P=0.6
  await verifyBurstContinuity(TATTOO_DIR, 'surface-tattooing', null, 2.5);
  // Straddles integer phase boundaries for P=0.62 needle ink spray
  await verifyBurstContinuity(TATTOO_DIR, 'hour-1-cross-section', null, 2.5);
  // Straddles integer phase boundaries for t*1.2 with P=0.85 quantum creation burst
  await verifyBurstContinuity(BLACK_HOLE_DIR, 'hawking-evaporation', 'quantum-pairs', 3.5);
});

