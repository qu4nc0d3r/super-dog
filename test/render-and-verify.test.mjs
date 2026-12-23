import test from 'node:test';

import { hashEpisodeSource } from '../renderer/source-hash.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

import {
  parseVolumeDetect,
  evaluateMp4Probe,
  verifyMp4File,
  parseVerifyCliArgs,
} from '../renderer/verify-mp4.mjs';
import {
  applyMetaOverrides,
  buildRenderPlan,
  renderEpisode,
  parseRenderCliArgs,
} from '../renderer/render-episode.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeValidProbe({
  width = 1080,
  height = 1920,
  vCodec = 'h264',
  avgFrameRate = '30/1',
  rFrameRate = '30/1',
  aCodec = 'aac',
  sampleRate = '48000',
  duration = '36.400000',
  videoDuration = duration,
  audioDuration = duration,
  includeAudio = true,
  includeVideo = true,
} = {}) {
  const streams = [];
  if (includeVideo) {
    const vStream = {
      index: 0,
      codec_type: 'video',
      codec_name: vCodec,
      width,
      height,
      avg_frame_rate: avgFrameRate,
      r_frame_rate: rFrameRate,
    };
    if (videoDuration !== undefined && videoDuration !== null) {
      vStream.duration = videoDuration;
    }
    streams.push(vStream);
  }
  if (includeAudio) {
    const aStream = {
      index: streams.length,
      codec_type: 'audio',
      codec_name: aCodec,
      sample_rate: sampleRate,
      channels: 1,
    };
    if (audioDuration !== undefined && audioDuration !== null) {
      aStream.duration = audioDuration;
    }
    streams.push(aStream);
  }
  return {
    streams,
    format: {
      filename: '/tmp/out.mp4',
      format_name: 'mov,mp4,m4a,3gp,3g2,mj2',
      duration,
      size: String(Math.round(2.5 * 1024 * 1024)),
    },
  };
}

function makeFixtureMeta(overrides = {}) {
  return {
    slug: 'tattoo-ink-skin',
    title: 'Mực xăm tồn tại trong da thế nào?',
    topic: 'how tattoo ink stays in your skin',
    lang: 'vi',
    fps: 30,
    palette: 'medical_anatomy',
    musicMood: 'curious_science',
    tts: {
      enabled: false,
      voice: 'Hải Đăng',
      speed: 1.0,
      refAudio: null,
    },
    shortCopy: {
      caption: 'Vì sao hình xăm tồn tại cả đời?',
      hashtags: ['#16bit', '#khoahoc'],
    },
    createdAt: '2026-12-22',
    ...overrides,
  };
}

function makeFixtureScenesSource() {
  return `
export const episode = {
  scenes: [
    {
      id: 'intro-skin',
      transitionIn: 'none',
      beats: [
        {
          id: 'hour-1',
          hudTime: { icon: 'play', label: 'GIỜ 1' },
          meters: [{ label: 'SƯNG', from: 0.2, to: 0.65, color: '#e63946' }],
          dialogue: 'CƠ THỂ COI MỰC XĂM LÀ KẺ XÂM NHẬP.',
          ttsText: 'Cơ thể coi mực xăm là kẻ xâm nhập.',
          minDuration: 2.5,
          sfxCues: [{ at: 0.2, name: 'pulse' }],
        },
      ],
      draw(buf, state) {
        buf.clear(state.palette.bgDark);
      },
    },
    {
      id: 'rewind-loop',
      transitionIn: 'glitch_rewind',
      hudTime: { icon: 'rewind', label: 'TUA LẠI' },
      dialogue: '',
      minDuration: 1.5,
      sfxCues: [{ at: 0.1, name: 'glitch_rewind' }],
      draw(buf, state) {
        buf.clear(state.palette.bg);
      },
    },
  ],
};
`;
}

async function createTempEpisode({ meta = makeFixtureMeta(), scenesSrc = makeFixtureScenesSource() } = {}) {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-render-ep-'));
  const dir = path.join(parent, meta.slug);
  await fs.mkdir(dir);
  await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
  await fs.writeFile(path.join(dir, 'scenes.mjs'), scenesSrc, 'utf8');
  return dir;
}

// ---------------------------------------------------------------------------
// 1. parseVolumeDetect
// ---------------------------------------------------------------------------

test('parseVolumeDetect extracts mean_volume and max_volume from FFmpeg volumedetect stderr', () => {
  const stderr = [
    'ffmpeg version 6.1.1 Copyright (c) 2000-2023 the FFmpeg developers',
    '[Parsed_volumedetect_0 @ 0x55a1c0] n_samples: 1747200',
    '[Parsed_volumedetect_0 @ 0x55a1c0] mean_volume: -14.2 dB',
    '[Parsed_volumedetect_0 @ 0x55a1c0] max_volume: -1.0 dB',
    '[Parsed_volumedetect_0 @ 0x55a1c0] histogram_1db: 14',
  ].join('\n');

  const parsed = parseVolumeDetect(stderr);
  assert.equal(parsed.meanVolumeDb, -14.2);
  assert.equal(parsed.maxVolumeDb, -1.0);
});

test('parseVolumeDetect handles Buffer input, -inf dB, and missing volume lines', () => {
  const bufOut = parseVolumeDetect(
    Buffer.from('[Parsed_volumedetect_0 @ 0x1] mean_volume: -inf dB\nmax_volume: -inf dB\n', 'utf8'),
  );
  assert.equal(bufOut.meanVolumeDb, -Infinity);
  assert.equal(bufOut.maxVolumeDb, -Infinity);

  assert.deepEqual(parseVolumeDetect('no volume stats here'), {
    meanVolumeDb: null,
    maxVolumeDb: null,
  });
  assert.deepEqual(parseVolumeDetect(''), {
    meanVolumeDb: null,
    maxVolumeDb: null,
  });
  assert.deepEqual(parseVolumeDetect(null), {
    meanVolumeDb: null,
    maxVolumeDb: null,
  });
});

// ---------------------------------------------------------------------------
// 2. evaluateMp4Probe (Review Focus #4: all 6+ failure modes)
// ---------------------------------------------------------------------------

test('[Review Focus #4] evaluateMp4Probe passes valid 1080x1920 h264 30fps aac 48kHz MP4 within +-0.25s', () => {
  const resExact = evaluateMp4Probe({
    probeJson: makeValidProbe({ duration: '36.400000' }),
    fileSizeBytes: Math.round(2.5 * 1024 * 1024),
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
    expectedFps: 30,
  });
  assert.equal(resExact.ok, true);
  assert.deepEqual(resExact.errors, []);

  // Boundary within +-0.25s (+0.25s and -0.25s)
  const resPlus = evaluateMp4Probe({
    probeJson: makeValidProbe({ duration: '36.65' }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
  });
  assert.equal(resPlus.ok, true, `Expected +0.25s boundary to pass, got: ${resPlus.errors.join('; ')}`);

  const resMinus = evaluateMp4Probe({
    probeJson: makeValidProbe({ duration: '36.15' }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
  });
  assert.equal(resMinus.ok, true, `Expected -0.25s boundary to pass, got: ${resMinus.errors.join('; ')}`);
});

test('[Review Focus #4] evaluateMp4Probe rejects missing audio stream', () => {
  const res = evaluateMp4Probe({
    probeJson: makeValidProbe({ includeAudio: false }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: null,
    expectedDuration: 36.4,
  });
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => /missing audio stream/i.test(e)),
    `Expected missing audio error, got: ${JSON.stringify(res.errors)}`,
  );
});

test('[Review Focus #4] evaluateMp4Probe rejects silent audio (meanVolumeDb <= -60 dB)', () => {
  for (const silentDb of [-75.0, -60.0, -Infinity]) {
    const res = evaluateMp4Probe({
      probeJson: makeValidProbe(),
      fileSizeBytes: 2_500_000,
      meanVolumeDb: silentDb,
      expectedDuration: 36.4,
    });
    assert.equal(res.ok, false, `Expected ${silentDb} dB to fail`);
    assert.ok(
      res.errors.some((e) => /silent|mean_volume|-60/i.test(e)),
      `Expected silent audio error for ${silentDb}, got: ${JSON.stringify(res.errors)}`,
    );
  }
});

test('[Review Focus #4] evaluateMp4Probe rejects wrong resolution (720x1280)', () => {
  const res = evaluateMp4Probe({
    probeJson: makeValidProbe({ width: 720, height: 1280 }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
  });
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => /720x1280|1080x1920|resolution/i.test(e)),
    `Expected resolution error, got: ${JSON.stringify(res.errors)}`,
  );
});

test('[Review Focus #4] evaluateMp4Probe rejects wrong FPS (60/1)', () => {
  const res = evaluateMp4Probe({
    probeJson: makeValidProbe({ avgFrameRate: '60/1', rFrameRate: '60/1' }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
    expectedFps: 30,
  });
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => /fps|frame rate/i.test(e)),
    `Expected FPS error, got: ${JSON.stringify(res.errors)}`,
  );
});

test('[Review Focus #4] evaluateMp4Probe rejects duration drift > 0.25s', () => {
  for (const badDuration of ['36.70', '35.90']) {
    const res = evaluateMp4Probe({
      probeJson: makeValidProbe({ duration: badDuration }),
      fileSizeBytes: 2_500_000,
      meanVolumeDb: -15.0,
      expectedDuration: 36.4,
    });
    assert.equal(res.ok, false, `Expected duration ${badDuration}s to fail`);
    assert.ok(
      res.errors.some((e) => /duration|drift/i.test(e)),
      `Expected duration drift error, got: ${JSON.stringify(res.errors)}`,
    );
  }
});

test('evaluateMp4Probe rejects truncated video stream even when container and audio durations match expectedDuration', () => {
  const res = evaluateMp4Probe({
    probeJson: makeValidProbe({
      duration: '36.400000',
      videoDuration: '20.000000',
      audioDuration: '36.400000',
    }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
  });
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => /video stream duration/i.test(e) && /drifts/i.test(e)),
    `Expected video stream duration drift error, got: ${JSON.stringify(res.errors)}`,
  );
  assert.equal(
    res.errors.some((e) => /audio stream duration/i.test(e)),
    false,
    `Did not expect audio stream duration error, got: ${JSON.stringify(res.errors)}`,
  );
});

test('evaluateMp4Probe rejects truncated audio stream even when container and video durations match expectedDuration', () => {
  const res = evaluateMp4Probe({
    probeJson: makeValidProbe({
      duration: '36.400000',
      videoDuration: '36.400000',
      audioDuration: '12.500000',
    }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
  });
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => /audio stream duration/i.test(e) && /drifts/i.test(e)),
    `Expected audio stream duration drift error, got: ${JSON.stringify(res.errors)}`,
  );
  assert.equal(
    res.errors.some((e) => /video stream duration/i.test(e)),
    false,
    `Did not expect video stream duration error, got: ${JSON.stringify(res.errors)}`,
  );
});

test('evaluateMp4Probe passes when per-stream durations are omitted in ffprobe JSON and format.duration is valid', () => {
  const res = evaluateMp4Probe({
    probeJson: makeValidProbe({
      duration: '36.400000',
      videoDuration: null,
      audioDuration: null,
    }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
  });
  assert.equal(res.ok, true, `Unexpected errors: ${res.errors.join('; ')}`);
});

test('[Review Focus #4] evaluateMp4Probe rejects file size <= 100 KB', () => {
  for (const badSize of [100 * 1024, 100_000, 12_345, 0]) {
    const res = evaluateMp4Probe({
      probeJson: makeValidProbe(),
      fileSizeBytes: badSize,
      meanVolumeDb: -15.0,
      expectedDuration: 36.4,
    });
    assert.equal(res.ok, false, `Expected size ${badSize} bytes to fail`);
    assert.ok(
      res.errors.some((e) => /size|100 KB|bytes/i.test(e)),
      `Expected file size error, got: ${JSON.stringify(res.errors)}`,
    );
  }
});

test('evaluateMp4Probe also rejects wrong codecs, wrong audio sample rate, missing video, and reports all errors', () => {
  const res = evaluateMp4Probe({
    probeJson: makeValidProbe({
      vCodec: 'vp9',
      aCodec: 'mp3',
      sampleRate: '44100',
      width: 720,
      height: 1280,
    }),
    fileSizeBytes: 50_000,
    meanVolumeDb: -80,
    expectedDuration: 36.4,
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.length >= 5, `Expected itemized multi-error report, got ${res.errors.length}: ${res.errors.join('; ')}`);

  const noVideo = evaluateMp4Probe({
    probeJson: makeValidProbe({ includeVideo: false }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
  });
  assert.equal(noVideo.ok, false);
  assert.ok(noVideo.errors.some((e) => /missing video stream/i.test(e)));
});

test('evaluateMp4Probe falls back to r_frame_rate when avg_frame_rate is 0/0', () => {
  const res = evaluateMp4Probe({
    probeJson: makeValidProbe({ avgFrameRate: '0/0', rFrameRate: '30/1' }),
    fileSizeBytes: 2_500_000,
    meanVolumeDb: -15.0,
    expectedDuration: 36.4,
  });
  assert.equal(res.ok, true, `Unexpected errors: ${res.errors.join('; ')}`);
});

// ---------------------------------------------------------------------------
// 3. verifyMp4File (with mock ffprobe/ffmpeg scripts, no real binaries required)
// ---------------------------------------------------------------------------

test('verifyMp4File integrates stat, timing.json, ffprobe JSON, and ffmpeg volumedetect', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-verify-'));
  try {
    const mp4Path = path.join(tmpDir, 'sample.mp4');
    const timingPath = path.join(tmpDir, 'sample-timing.json');
    await fs.writeFile(mp4Path, Buffer.alloc(150 * 1024, 1));
    await fs.writeFile(
      timingPath,
      JSON.stringify({ episodeSlug: 'sample', fps: 30, totalDuration: 36.4, scenes: [] }),
      'utf8',
    );

    const fakeFfprobe = path.join(tmpDir, 'fake-ffprobe.mjs');
    await fs.writeFile(
      fakeFfprobe,
      `#!/usr/bin/env node\nprocess.stdout.write(${JSON.stringify(JSON.stringify(makeValidProbe()))});\n`,
      { mode: 0o755 },
    );

    const fakeFfmpeg = path.join(tmpDir, 'fake-ffmpeg.mjs');
    await fs.writeFile(
      fakeFfmpeg,
      `#!/usr/bin/env node\nprocess.stderr.write('[Parsed_volumedetect_0 @ 0x1] mean_volume: -14.8 dB\\nmax_volume: -1.1 dB\\n');\n`,
      { mode: 0o755 },
    );

    const okResult = await verifyMp4File({
      mp4Path,
      timingPath,
      ffprobeBin: fakeFfprobe,
      ffmpegBin: fakeFfmpeg,
    });
    assert.equal(okResult.ok, true, `Expected pass, got: ${okResult.errors.join('; ')}`);
    assert.deepEqual(okResult.errors, []);

    const missingResult = await verifyMp4File({
      mp4Path: path.join(tmpDir, 'does-not-exist.mp4'),
      timingPath,
      ffprobeBin: fakeFfprobe,
      ffmpegBin: fakeFfmpeg,
    });
    assert.equal(missingResult.ok, false);
    assert.ok(missingResult.errors.some((e) => /not found|missing|enoent/i.test(e)));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('parseVerifyCliArgs parses <mp4> --timing <timing.json> and rejects missing args', () => {
  assert.deepEqual(parseVerifyCliArgs(['out/ep.mp4', '--timing', 'out/ep-timing.json']), {
    mp4Path: 'out/ep.mp4',
    timingPath: 'out/ep-timing.json',
  });
  assert.throws(() => parseVerifyCliArgs(['out/ep.mp4']), /--timing/i);
  assert.throws(() => parseVerifyCliArgs([]), /usage/i);
});

// ---------------------------------------------------------------------------
// 4. buildRenderPlan & applyMetaOverrides
// ---------------------------------------------------------------------------

test('buildRenderPlan resolves ci-deps seek2mp4, clean entry URL without render=1, and exact CLI args', () => {
  const episodeDir = path.join(REPO_ROOT, 'episodes', 'tattoo-ink-skin');
  const outDir = path.join(REPO_ROOT, 'dist', 'tattoo-ink-skin');
  const metaNoTts = makeFixtureMeta({ tts: { enabled: false, voice: 'Hải Đăng', speed: 1.0, refAudio: null } });

  const plan = buildRenderPlan({
    episodeDir,
    outDir,
    meta: metaNoTts,
    port: 43210,
    totalDuration: 36.4,
    env: {},
  });

  const expectedSeekBin = path.join(REPO_ROOT, 'renderer', 'ci-deps', 'node_modules', '.bin', 'seek2mp4');
  assert.equal(plan.seek2mp4Bin, expectedSeekBin);
  assert.equal(plan.seek2mp4Cmd.bin, expectedSeekBin);

  const expectedEntryUrl =
    'http://127.0.0.1:43210/engine/player.html?episode=tattoo-ink-skin&timing=/__timing.json';
  assert.equal(plan.entryUrl, expectedEntryUrl);
  assert.equal(plan.entryUrl.includes('render=1'), false, 'entryUrl must NOT include duplicate &render=1');

  assert.deepEqual(plan.seek2mp4Cmd.args, [
    'render',
    expectedEntryUrl,
    '-o',
    plan.paths.videoOnlyPath,
    '--width',
    '1080',
    '--height',
    '1920',
    '--fps',
    '30',
    '--duration',
    '36.4',
    '--query',
    'render=1',
    '--seek',
    'custom',
  ]);

  assert.equal(plan.ttsEnabled, false);
  assert.equal(plan.ttsCmd, null);
  assert.equal(plan.synthCmd.args.includes('--tts-dir'), false);
  assert.deepEqual(plan.muxCmd.args, [
    '-y',
    '-i',
    plan.paths.videoOnlyPath,
    '-i',
    plan.paths.soundtrackPath,
    '-c:v',
    'copy',
    '-c:a',
    'copy',
    '-movflags',
    '+faststart',
    plan.paths.mp4Path,
  ]);
  assert.equal(plan.paths.mp4Path, path.join(outDir, 'tattoo-ink-skin.mp4'));
  assert.equal(plan.paths.thumbPath, path.join(outDir, 'tattoo-ink-skin-thumb.png'));
  assert.equal(plan.paths.timingPath, path.join(outDir, 'tattoo-ink-skin-timing.json'));
  assert.equal(plan.thumbTimestamp, 9.1);
});

test('buildRenderPlan enables audio/tts.py iff effective tts.enabled === true and honors PYTHON_BIN & ciDepsDir', () => {
  const episodeDir = '/tmp/ext-ep/black-hole-evaporation';
  const outDir = '/tmp/dist/black-hole-evaporation';
  const ciDepsDir = '/custom/ci-deps';
  const metaTts = makeFixtureMeta({
    slug: 'black-hole-evaporation',
    lang: 'en',
    tts: { enabled: true, voice: 'af_heart', speed: 1.0, refAudio: null },
  });

  const plan = buildRenderPlan({
    episodeDir,
    outDir,
    meta: metaTts,
    port: 51234,
    totalDuration: 28.0,
    ciDepsDir,
    kokoroCacheDir: '/cache/kokoro-v1.1',
    env: { PYTHON_BIN: '.venv-en/bin/python' },
  });

  assert.equal(plan.seek2mp4Bin, path.join(ciDepsDir, 'node_modules', '.bin', 'seek2mp4'));
  assert.equal(plan.ttsEnabled, true);
  assert.ok(plan.ttsCmd);
  assert.equal(plan.ttsCmd.bin, '.venv-en/bin/python');
  assert.deepEqual(plan.ttsCmd.args, [
    path.join(REPO_ROOT, 'audio', 'tts.py'),
    '--episode-json',
    plan.paths.beatsJsonPath,
    '--meta',
    plan.paths.effectiveMetaPath,
    '--out-dir',
    plan.paths.ttsDir,
    '--timing-out',
    plan.paths.timingPath,
    '--kokoro-cache',
    '/cache/kokoro-v1.1',
  ]);
  assert.ok(plan.synthCmd.args.includes('--tts-dir'));
  assert.equal(
    plan.synthCmd.args[plan.synthCmd.args.indexOf('--tts-dir') + 1],
    plan.paths.ttsDir,
  );
});

test('applyMetaOverrides applies tts and voice without mutating meta, and falls back to the default voice for the language', () => {
  const viMeta = makeFixtureMeta({
    tts: { enabled: false, voice: 'Hải Đăng', speed: 1.0, refAudio: null },
  });
  const overridden = applyMetaOverrides(viMeta, { ttsOverride: 'on', voiceOverride: 'Mai Anh' });
  assert.equal(overridden.lang, 'vi');
  assert.equal(overridden.tts.enabled, true);
  assert.equal(overridden.tts.voice, 'Mai Anh');
  assert.equal(viMeta.tts.enabled, false);
  assert.equal(viMeta.tts.voice, 'Hải Đăng');

  const enMeta = makeFixtureMeta({ lang: 'en', tts: { enabled: true, speed: 1.0 } });
  const disabledTts = applyMetaOverrides(enMeta, { ttsOverride: 'off' });
  assert.equal(disabledTts.lang, 'en');
  assert.equal(disabledTts.tts.enabled, false);
  assert.equal(disabledTts.tts.voice, 'af_heart');

  assert.throws(() => applyMetaOverrides(viMeta, { ttsOverride: 'maybe' }), /tts/i);
});

test('applyMetaOverrides clears refAudio when same-language --voice override is provided', () => {
  const viMeta = makeFixtureMeta({
    lang: 'vi',
    tts: { enabled: true, voice: 'Hải Đăng', speed: 1.0, refAudio: 'audio/voices/sample.wav' },
  });

  const overridden = applyMetaOverrides(viMeta, { voiceOverride: 'Mai Anh' });
  assert.equal(overridden.lang, 'vi');
  assert.equal(overridden.tts.voice, 'Mai Anh');
  assert.equal(overridden.tts.refAudio, null);
  // Original meta must remain unmutated
  assert.equal(viMeta.tts.refAudio, 'audio/voices/sample.wav');

  // Without voice override, refAudio is preserved
  const preserved = applyMetaOverrides(viMeta, { ttsOverride: 'on' });
  assert.equal(preserved.tts.voice, 'Hải Đăng');
  assert.equal(preserved.tts.refAudio, 'audio/voices/sample.wav');
});

test('parseRenderCliArgs parses all supported flags including --python-bin and --kokoro-cache', () => {
  const parsed = parseRenderCliArgs([
    'episodes/tattoo-ink-skin',
    '--out-dir',
    'dist/tattoo-ink-skin',
    '--tts',
    'on',
    '--voice',
    'af_heart',
    '--kokoro-cache',
    '/tmp/kokoro',
    '--python-bin',
    '.venv-en/bin/python',
  ]);
  assert.deepEqual(parsed, {
    episodeDir: 'episodes/tattoo-ink-skin',
    outDir: 'dist/tattoo-ink-skin',
    ttsOverride: 'on',
    voiceOverride: 'af_heart',
    kokoroCacheDir: '/tmp/kokoro',
    pythonBin: '.venv-en/bin/python',
  });
  assert.throws(() => parseRenderCliArgs(['episodes/foo']), /--out-dir/i);
  assert.throws(() => parseRenderCliArgs([]), /usage/i);
});

// ---------------------------------------------------------------------------
// 5. renderEpisode orchestration (real HTTP server + external episode dir, mocked binaries)
// ---------------------------------------------------------------------------

test('renderEpisode orchestrates TTS-enabled flow, maps external episodeDir via HTTP extraFiles, and writes effectiveMeta', async () => {
  const epDir = await createTempEpisode({
    meta: makeFixtureMeta({ lang: 'en', tts: { enabled: false, voice: 'af_heart', speed: 1.0, refAudio: null } }),
  });
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-render-out-'));
  const observedSteps = [];
  let servedTimingText = null;
  let servedMeta = null;
  let servedScenesOk = false;
  let capturedTmpDir = null;

  try {
    const result = await renderEpisode({
      episodeDir: epDir,
      outDir,
      ttsOverride: 'on',
        kokoroCacheDir: '/tmp/fake-kokoro',
      pythonBin: '.venv-en/bin/python',
      execCmd: async ({ label, bin, args }) => {
        observedSteps.push({ label, bin, args });

        if (label === 'tts') {
          const beatsPath = args[args.indexOf('--episode-json') + 1];
          const metaPath = args[args.indexOf('--meta') + 1];
          const timingOutPath = args[args.indexOf('--timing-out') + 1];
          capturedTmpDir = path.dirname(metaPath);

          const beatsJson = JSON.parse(await fs.readFile(beatsPath, 'utf8'));
          const effectiveMeta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
          assert.equal(effectiveMeta.lang, 'en');
          assert.equal(effectiveMeta.tts.enabled, true);
          assert.equal(effectiveMeta.tts.voice, 'af_heart');
          assert.equal(beatsJson.lang, 'en');
          assert.equal(beatsJson.scenes.length, 2);

          const fakeTiming = {
            episodeSlug: effectiveMeta.slug,
            fps: 30,
            ttsEnabled: true,
            totalDuration: 6.2,
            scenes: [
              {
                id: 'intro-skin',
                start: 0,
                end: 4.7,
                beats: [
                  {
                    id: 'hour-1',
                    start: 0,
                    end: 4.7,
                    speechStart: 0.25,
                    speechEnd: 4.25,
                    wavFile: 'intro-skin__hour-1.wav',
                  },
                ],
              },
              {
                id: 'rewind-loop',
                start: 4.7,
                end: 6.2,
                beats: [
                  {
                    id: 'beat-0',
                    start: 4.7,
                    end: 6.2,
                    speechStart: null,
                    speechEnd: null,
                    wavFile: null,
                  },
                ],
              },
            ],
          };
          await fs.writeFile(timingOutPath, JSON.stringify(fakeTiming, null, 2), 'utf8');
        } else if (label === 'seek2mp4') {
          const entryUrl = args[1];
          assert.equal(entryUrl.includes('render=1'), false);
          assert.ok(args.includes('--query'));
          assert.equal(args[args.indexOf('--query') + 1], 'render=1');
          assert.equal(args[args.indexOf('--duration') + 1], '6.2');

          const baseUrl = new URL(entryUrl).origin;
          const [timingRes, metaRes, scenesRes] = await Promise.all([
            fetch(`${baseUrl}/__timing.json`),
            fetch(`${baseUrl}/episodes/tattoo-ink-skin/meta.json`),
            fetch(`${baseUrl}/episodes/tattoo-ink-skin/scenes.mjs`),
          ]);
          assert.equal(timingRes.status, 200);
          assert.equal(metaRes.status, 200);
          assert.equal(scenesRes.status, 200);
          servedTimingText = await timingRes.text();
          servedMeta = await metaRes.json();
          servedScenesOk = (await scenesRes.text()).includes('intro-skin');
        }
      },
      verifyFn: async ({ mp4Path, timingPath }) => {
        observedSteps.push({ label: 'verify', mp4Path, timingPath });
        return { ok: true, errors: [] };
      },
    });

    assert.deepEqual(
      observedSteps.map((s) => s.label),
      ['tts', 'synth', 'seek2mp4', 'mux', 'thumb', 'verify'],
    );
    assert.equal(servedMeta?.lang, 'en');
    assert.equal(servedMeta?.tts?.voice, 'af_heart');
    assert.equal(servedScenesOk, true);
    const servedTiming = JSON.parse(servedTimingText);
    assert.equal(servedTiming.totalDuration, 6.2);
    assert.equal(servedTiming.ttsVoice, 'af_heart');
    assert.equal(servedTiming.sourceHash, await hashEpisodeSource(epDir));
    assert.equal(result.mp4Path, path.join(outDir, 'tattoo-ink-skin.mp4'));
    assert.equal(result.thumbPath, path.join(outDir, 'tattoo-ink-skin-thumb.png'));
    assert.equal(result.timingPath, path.join(outDir, 'tattoo-ink-skin-timing.json'));

    // Temp directory must be removed in finally
    assert.ok(capturedTmpDir);
    await assert.rejects(() => fs.stat(capturedTmpDir), /ENOENT/);
  } finally {
    await fs.rm(path.dirname(epDir), { recursive: true, force: true });
    await fs.rm(outDir, { recursive: true, force: true });
  }
});

test('renderEpisode skips TTS when disabled and throws if verifyMp4File reports !ok', async () => {
  const epDir = await createTempEpisode();
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-render-fail-'));
  const labels = [];

  try {
    await assert.rejects(
      () =>
        renderEpisode({
          episodeDir: epDir,
          outDir,
          execCmd: async ({ label }) => {
            labels.push(label);
          },
          verifyFn: async () => ({
            ok: false,
            errors: ['Missing audio stream', 'File size 1024 bytes is <= minimum 102400 bytes'],
          }),
        }),
      /Missing audio stream/,
    );
    assert.deepEqual(labels, ['synth', 'seek2mp4', 'mux', 'thumb']);
  } finally {
    await fs.rm(path.dirname(epDir), { recursive: true, force: true });
    await fs.rm(outDir, { recursive: true, force: true });
  }
});

test('verifyMp4File skips ffmpeg volumedetect when probe has no audio stream and still reports Missing audio stream', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-verify-noaudio-'));
  try {
    const mp4Path = path.join(tmpDir, 'video-only.mp4');
    const timingPath = path.join(tmpDir, 'timing.json');
    await fs.writeFile(mp4Path, Buffer.alloc(150 * 1024, 1));
    await fs.writeFile(
      timingPath,
      JSON.stringify({ episodeSlug: 'sample', fps: 30, totalDuration: 36.4, scenes: [] }),
      'utf8',
    );

    const fakeFfprobe = path.join(tmpDir, 'fake-ffprobe.mjs');
    await fs.writeFile(
      fakeFfprobe,
      `#!/usr/bin/env node\nprocess.stdout.write(${JSON.stringify(JSON.stringify(makeValidProbe({ includeAudio: false })))});\n`,
      { mode: 0o755 },
    );

    const failingFfmpeg = path.join(tmpDir, 'failing-ffmpeg.mjs');
    await fs.writeFile(
      failingFfmpeg,
      `#!/usr/bin/env node\nprocess.stderr.write('should not be invoked when no audio stream');\nprocess.exit(1);\n`,
      { mode: 0o755 },
    );

    const res = await verifyMp4File({
      mp4Path,
      timingPath,
      ffprobeBin: fakeFfprobe,
      ffmpegBin: failingFfmpeg,
    });
    assert.equal(res.ok, false);
    assert.deepEqual(res.errors, ['Missing audio stream']);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('renderer/verify-mp4.mjs CLI exits non-zero with itemized error reasons on stderr', async () => {
  const verifyCli = path.join(REPO_ROOT, 'renderer', 'verify-mp4.mjs');
  let caught = null;
  try {
    await execFileAsync(process.execPath, [
      verifyCli,
      '/tmp/definitely-missing-video16bit.mp4',
      '--timing',
      '/tmp/definitely-missing-timing.json',
    ]);
  } catch (err) {
    caught = err;
  }
  assert.ok(caught, 'Expected CLI to exit non-zero for missing MP4');
  assert.equal(caught.code, 1);
  assert.match(String(caught.stderr), /MP4 verification FAILED/i);
  assert.match(String(caught.stderr), /MP4 file not found/i);
});

test('renderEpisode fails fast on invalid episode before spawning any subprocess', async () => {
  const invalidEpDir = await createTempEpisode({
    meta: makeFixtureMeta({ palette: 'nonexistent_palette' }),
  });
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-invalid-out-'));
  let invoked = false;

  try {
    await assert.rejects(
      () =>
        renderEpisode({
          episodeDir: invalidEpDir,
          outDir,
          execCmd: async () => {
            invoked = true;
          },
        }),
      /Episode validation failed/i,
    );
    assert.equal(invoked, false);
  } finally {
    await fs.rm(path.dirname(invalidEpDir), { recursive: true, force: true });
    await fs.rm(outDir, { recursive: true, force: true });
  }
});

test('renderEpisode closes ephemeral HTTP server and cleans tmpDir even when seek2mp4 fails', async () => {
  const epDir = await createTempEpisode();
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-server-cleanup-'));
  let capturedOrigin = null;
  let capturedTmpDir = null;

  try {
    await assert.rejects(
      () =>
        renderEpisode({
          episodeDir: epDir,
          outDir,
          execCmd: async ({ label, args }) => {
            if (label === 'synth') {
              capturedTmpDir = path.dirname(args[args.indexOf('--out') + 1]);
            }
            if (label === 'seek2mp4') {
              capturedOrigin = new URL(args[1]).origin;
              const liveRes = await fetch(`${capturedOrigin}/__timing.json`);
              assert.equal(liveRes.status, 200);
              throw new Error('simulated seek2mp4 crash');
            }
          },
        }),
      /simulated seek2mp4 crash/,
    );

    assert.ok(capturedOrigin);
    await assert.rejects(() => fetch(`${capturedOrigin}/__timing.json`));
    assert.ok(capturedTmpDir);
    await assert.rejects(() => fs.stat(capturedTmpDir), /ENOENT/);
  } finally {
    await fs.rm(path.dirname(epDir), { recursive: true, force: true });
    await fs.rm(outDir, { recursive: true, force: true });
  }
});

test('renderEpisode runs synth and seek2mp4 concurrently and lets both finish before a failure cleans up', async () => {
  const epDir = await createTempEpisode();
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-parallel-'));
  const labels = [];
  let tmpDirAliveAtRenderEnd = false;

  try {
    await assert.rejects(
      () =>
        renderEpisode({
          episodeDir: epDir,
          outDir,
          execCmd: async ({ label, args }) => {
            labels.push(label);
            if (label === 'synth') throw new Error('simulated synth crash');
            if (label === 'seek2mp4') {
              await new Promise((resolve) => setTimeout(resolve, 50));
              const stat = await fs.stat(path.dirname(args[args.indexOf('-o') + 1]));
              tmpDirAliveAtRenderEnd = stat.isDirectory();
            }
          },
        }),
      /simulated synth crash/,
    );
    assert.deepEqual(labels, ['synth', 'seek2mp4'], 'mux must not run after a synth failure');
    assert.equal(tmpDirAliveAtRenderEnd, true);
  } finally {
    await fs.rm(path.dirname(epDir), { recursive: true, force: true });
    await fs.rm(outDir, { recursive: true, force: true });
  }
});

test('verifyMp4File returns ok: false when ffmpeg exits non-zero even if stderr contains parseable mean_volume', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-verify-fferr-'));
  try {
    const mp4Path = path.join(tmpDir, 'corrupt.mp4');
    const timingPath = path.join(tmpDir, 'timing.json');
    await fs.writeFile(mp4Path, Buffer.alloc(150 * 1024, 1));
    await fs.writeFile(
      timingPath,
      JSON.stringify({ episodeSlug: 'sample', fps: 30, totalDuration: 36.4, scenes: [] }),
      'utf8',
    );

    const fakeFfprobe = path.join(tmpDir, 'fake-ffprobe.mjs');
    await fs.writeFile(
      fakeFfprobe,
      `#!/usr/bin/env node\nprocess.stdout.write(${JSON.stringify(JSON.stringify(makeValidProbe()))});\n`,
      { mode: 0o755 },
    );

    const corruptFfmpeg = path.join(tmpDir, 'corrupt-ffmpeg.mjs');
    await fs.writeFile(
      corruptFfmpeg,
      `#!/usr/bin/env node\nprocess.stderr.write('[Parsed_volumedetect_0 @ 0x1] mean_volume: -14.5 dB\\ncorrupt frame detected\\n');\nprocess.exit(1);\n`,
      { mode: 0o755 },
    );

    const res = await verifyMp4File({
      mp4Path,
      timingPath,
      ffprobeBin: fakeFfprobe,
      ffmpegBin: corruptFfmpeg,
    });
    assert.equal(res.ok, false);
    assert.ok(
      res.errors.some((e) => /ffmpeg volumedetect failed/i.test(e)),
      `Expected ffmpeg error in itemized errors, got: ${JSON.stringify(res.errors)}`,
    );

    // Also verify silent mean_volume AND non-zero exit are itemized together
    const silentCorruptFfmpeg = path.join(tmpDir, 'silent-corrupt-ffmpeg.mjs');
    await fs.writeFile(
      silentCorruptFfmpeg,
      `#!/usr/bin/env node\nprocess.stderr.write('[Parsed_volumedetect_0 @ 0x1] mean_volume: -75.0 dB\\ntruncated stream\\n');\nprocess.exit(1);\n`,
      { mode: 0o755 },
    );
    const resBoth = await verifyMp4File({
      mp4Path,
      timingPath,
      ffprobeBin: fakeFfprobe,
      ffmpegBin: silentCorruptFfmpeg,
    });
    assert.equal(resBoth.ok, false);
    assert.ok(
      resBoth.errors.some((e) => /silent audio/i.test(e)),
      `Expected silent audio error, got: ${JSON.stringify(resBoth.errors)}`,
    );
    assert.ok(
      resBoth.errors.some((e) => /ffmpeg volumedetect failed/i.test(e)),
      `Expected ffmpeg error alongside silent error, got: ${JSON.stringify(resBoth.errors)}`,
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
