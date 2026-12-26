import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { MUSIC_MOODS, SFX_NAMES } from '../engine/core/constants.mjs';
import { computeDefaultTiming } from '../engine/core/timeline.mjs';
import {
  SAMPLE_RATE,
  MUSIC_MOODS as REEXPORTED_MUSIC_MOODS,
  SFX_NAMES as REEXPORTED_SFX_NAMES,
  applyLowPass,
  synthesizeBedAndSfx,
  encodeWavMono16,
  buildDuckingVolumeFilter,
  buildMixFfmpegArgs,
  collectTimingSpeechData,
  parseArgs,
  runSynthCli,
} from '../audio/synth16bit.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SYNTH_CLI = path.join(REPO_ROOT, 'audio', 'synth16bit.mjs');

function getPeakAndRms(samples, startIdx = 0, endIdx = samples.length) {
  let peak = 0;
  let sumSq = 0;
  const lo = Math.max(0, startIdx);
  const hi = Math.min(samples.length, endIdx);
  const count = Math.max(0, hi - lo);
  for (let i = lo; i < hi; i += 1) {
    const v = samples[i];
    assert.ok(Number.isFinite(v), `Non-finite PCM sample at index ${i}: ${v}`);
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    sumSq += v * v;
  }
  return {
    peak,
    rms: count > 0 ? Math.sqrt(sumSq / count) : 0,
  };
}

/**
 * Minimal deterministic evaluator for FFmpeg volume expressions produced by
 * buildDuckingVolumeFilter: supports `t`, numeric literals, `+`, `-`, `*`, `/`,
 * `between(x, lo, hi)`, `if(cond, thenVal, elseVal)`, `gt`, `gte`, `lt`, `lte`.
 */
function evalFfmpegVolumeExpr(expr, tValue) {
  let pos = 0;
  const src = expr.replace(/\s+/g, '');

  function parseExpr() {
    let left = parseTerm();
    while (pos < src.length && (src[pos] === '+' || src[pos] === '-')) {
      const op = src[pos];
      pos += 1;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseUnary();
    while (pos < src.length && (src[pos] === '*' || src[pos] === '/')) {
      const op = src[pos];
      pos += 1;
      const right = parseUnary();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseUnary() {
    if (src[pos] === '-') {
      pos += 1;
      return -parseUnary();
    }
    if (src[pos] === '+') {
      pos += 1;
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary() {
    if (src[pos] === '(') {
      pos += 1;
      const val = parseExpr();
      assert.equal(src[pos], ')', `Expected ')' at ${pos} in ${src}`);
      pos += 1;
      return val;
    }

    const numMatch = src.slice(pos).match(/^\d+(?:\.\d+)?/);
    if (numMatch) {
      pos += numMatch[0].length;
      return Number(numMatch[0]);
    }

    const idMatch = src.slice(pos).match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
    if (idMatch) {
      const name = idMatch[0];
      pos += name.length;
      if (src[pos] === '(') {
        pos += 1;
        const args = [];
        if (src[pos] !== ')') {
          args.push(parseExpr());
          while (src[pos] === ',') {
            pos += 1;
            args.push(parseExpr());
          }
        }
        assert.equal(src[pos], ')', `Expected ')' after ${name}(...) at ${pos} in ${src}`);
        pos += 1;

        if (name === 'between') {
          assert.equal(args.length, 3);
          return args[0] >= args[1] && args[0] <= args[2] ? 1 : 0;
        }
        if (name === 'if') {
          assert.equal(args.length, 3);
          return args[0] !== 0 ? args[1] : args[2];
        }
        if (name === 'gt') return args[0] > args[1] ? 1 : 0;
        if (name === 'gte') return args[0] >= args[1] ? 1 : 0;
        if (name === 'lt') return args[0] < args[1] ? 1 : 0;
        if (name === 'lte') return args[0] <= args[1] ? 1 : 0;
        throw new Error(`Unsupported FFmpeg eval function: ${name}`);
      }
      if (name === 't') return tValue;
      throw new Error(`Unknown FFmpeg eval identifier: ${name}`);
    }

    throw new Error(`Unexpected token at ${pos} in ${src}`);
  }

  const result = parseExpr();
  assert.equal(pos, src.length, `Unparsed trailing tokens at ${pos} in ${src}`);
  return result;
}

function makeFixtureEpisodeAndTiming({
  totalDuration = 4.3333,
  dialogue = 'Hệ miễn dịch phản ứng ngay lập tức!',
  sfxCues = [],
  ttsEnabled = false,
} = {}) {
  const episode = {
    scenes: [
      {
        id: 'scene-1',
        beats: [
          {
            id: 'beat-1',
            dialogue,
            minDuration: totalDuration,
            sfxCues,
          },
        ],
      },
    ],
  };

  const timing = {
    episodeSlug: 'synth-fixture',
    fps: 30,
    ttsEnabled,
    totalDuration,
    scenes: [
      {
        id: 'scene-1',
        start: 0,
        end: totalDuration,
        beats: [
          {
            id: 'beat-1',
            start: 0,
            end: totalDuration,
            speechStart: ttsEnabled ? 0.25 : null,
            speechEnd: ttsEnabled ? Math.max(0.5, totalDuration - 0.45) : null,
            wavFile: ttsEnabled ? 'scene-1__beat-1.wav' : null,
          },
        ],
      },
    ],
  };

  return { episode, timing };
}

test('exports SAMPLE_RATE=48000 and re-exports MUSIC_MOODS and SFX_NAMES from constants', () => {
  assert.equal(SAMPLE_RATE, 48000);
  assert.deepEqual(REEXPORTED_MUSIC_MOODS, MUSIC_MOODS);
  assert.deepEqual(REEXPORTED_SFX_NAMES, SFX_NAMES);
  assert.equal(Object.isFrozen(REEXPORTED_MUSIC_MOODS), true);
  assert.equal(Object.isFrozen(REEXPORTED_SFX_NAMES), true);
});

test('applyLowPass attenuates high frequencies while preserving low frequencies without mutating input', () => {
  const sr = SAMPLE_RATE;
  const len = 4800; // 100 ms
  const lowWave = new Float32Array(len);
  const highWave = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    lowWave[i] = Math.sin((2 * Math.PI * 120 * i) / sr);
    highWave[i] = Math.sin((2 * Math.PI * 8000 * i) / sr);
  }
  const lowOrigCopy = new Float32Array(lowWave);

  const lowFiltered = applyLowPass(lowWave, 600, sr);
  const highFiltered = applyLowPass(highWave, 600, sr);

  assert.deepEqual(lowWave, lowOrigCopy, 'applyLowPass must not mutate its input buffer');
  assert.ok(lowFiltered instanceof Float32Array);
  assert.equal(lowFiltered.length, len);

  const lowRms = getPeakAndRms(lowFiltered, 480, len).rms;
  const highRms = getPeakAndRms(highFiltered, 480, len).rms;
  assert.ok(lowRms > 0.6, `Expected 120 Hz wave to pass 600 Hz LPF cleanly, got rms=${lowRms}`);
  assert.ok(highRms < 0.12, `Expected 8 kHz wave to be strongly attenuated by 600 Hz LPF, got rms=${highRms}`);
});

test('synthesizeBedAndSfx produces exact Math.ceil(totalDuration * 48000) finite samples in (0.02, 0.95] for all 4 MUSIC_MOODS', () => {
  const totalDuration = 4.3333; // fractional duration to test Math.ceil exactness
  const expectedLength = Math.ceil(totalDuration * SAMPLE_RATE);
  const { episode, timing } = makeFixtureEpisodeAndTiming({
    totalDuration,
    dialogue: '',
    ttsEnabled: true,
  });

  const moodOutputs = new Map();

  for (const mood of MUSIC_MOODS) {
    const first = synthesizeBedAndSfx({
      episode,
      timing,
      musicMood: mood,
      ttsEnabled: true,
    });
    const second = synthesizeBedAndSfx({
      episode,
      timing,
      musicMood: mood,
      ttsEnabled: true,
    });

    assert.equal(first.sampleRate, SAMPLE_RATE);
    assert.ok(first.musicPcm instanceof Float32Array);
    assert.ok(first.sfxPcm instanceof Float32Array);
    assert.equal(first.musicPcm.length, expectedLength, `Mood ${mood} music length mismatch`);
    assert.equal(first.sfxPcm.length, expectedLength, `Mood ${mood} sfx length mismatch`);

    const stats = getPeakAndRms(first.musicPcm);
    assert.ok(
      stats.peak > 0.02 && stats.peak <= 0.95,
      `Mood ${mood} peak ${stats.peak} outside (0.02, 0.95]`,
    );
    assert.ok(stats.rms > 0.015, `Mood ${mood} RMS ${stats.rms} too quiet`);

    // Determinism check
    assert.deepEqual(first.musicPcm, second.musicPcm, `Mood ${mood} must be deterministic`);
    moodOutputs.set(mood, first.musicPcm);
  }

  // All 4 moods must produce distinct musical content
  for (let i = 0; i < MUSIC_MOODS.length; i += 1) {
    for (let j = i + 1; j < MUSIC_MOODS.length; j += 1) {
      const a = moodOutputs.get(MUSIC_MOODS[i]);
      const b = moodOutputs.get(MUSIC_MOODS[j]);
      let diffSum = 0;
      for (let k = 0; k < a.length; k += 64) {
        diffSum += Math.abs(a[k] - b[k]);
      }
      assert.ok(
        diffSum > 1,
        `Moods ${MUSIC_MOODS[i]} and ${MUSIC_MOODS[j]} should sound distinct`,
      );
    }
  }

  // Unknown musicMood must fail loudly
  assert.throws(
    () => synthesizeBedAndSfx({ episode, timing, musicMood: 'heavy_metal', ttsEnabled: true }),
    /musicMood|mood/i,
  );
});

test('every SFX name in SFX_NAMES generates distinct non-zero audio around beat.start + cue.at * beatDuration', () => {
  const sfxSnapshots = new Map();

  for (const name of SFX_NAMES) {
    const episode = {
      scenes: [
        {
          id: 'intro',
          // Shorthand 1-beat scene verifies normalizeEpisode integration
          dialogue: '',
          minDuration: 1.5,
          sfxCues: [],
        },
        {
          id: 'action',
          beats: [
            {
              id: 'hit',
              dialogue: 'Kiểm tra âm thanh hiệu ứng 16-bit',
              minDuration: 4.0,
              sfxCues: [{ at: 0.4, name }],
            },
          ],
        },
      ],
    };

    const timing = {
      episodeSlug: 'sfx-test',
      fps: 30,
      ttsEnabled: true,
      totalDuration: 5.5,
      scenes: [
        {
          id: 'intro',
          start: 0,
          end: 1.5,
          beats: [{ id: 'beat-1', start: 0, end: 1.5, speechStart: null, speechEnd: null, wavFile: null }],
        },
        {
          id: 'action',
          start: 1.5,
          end: 5.5,
          beats: [{ id: 'hit', start: 1.5, end: 5.5, speechStart: 1.75, speechEnd: 4.5, wavFile: 'action__hit.wav' }],
        },
      ],
    };

    // Cue lands at 1.5 + 0.4 * 4.0 = 3.1s
    const cueTime = 3.1;
    const cueSample = Math.round(cueTime * SAMPLE_RATE);

    const { sfxPcm } = synthesizeBedAndSfx({
      episode,
      timing,
      musicMood: 'curious_science',
      ttsEnabled: true,
    });

    assert.equal(sfxPcm.length, Math.ceil(5.5 * SAMPLE_RATE));

    // Strictly silent before cue onset
    const beforeStats = getPeakAndRms(sfxPcm, 0, cueSample - 48);
    assert.equal(beforeStats.peak, 0, `SFX "${name}" leaked audio before cue onset`);

    // Strong, crisp, non-clipping energy inside [cueTime, cueTime + 0.6s]
    const cueWindowStats = getPeakAndRms(sfxPcm, cueSample, cueSample + Math.round(0.6 * SAMPLE_RATE));
    assert.ok(
      cueWindowStats.peak > 0.04 && cueWindowStats.peak <= 0.95,
      `SFX "${name}" cue peak ${cueWindowStats.peak} outside (0.04, 0.95]`,
    );

    sfxSnapshots.set(name, sfxPcm.slice(cueSample, cueSample + Math.round(0.25 * SAMPLE_RATE)));
  }

  // Ensure every SFX has a unique waveform signature
  for (let i = 0; i < SFX_NAMES.length; i += 1) {
    for (let j = i + 1; j < SFX_NAMES.length; j += 1) {
      const a = sfxSnapshots.get(SFX_NAMES[i]);
      const b = sfxSnapshots.get(SFX_NAMES[j]);
      let diff = 0;
      for (let k = 0; k < a.length; k += 8) {
        diff += Math.abs(a[k] - b[k]);
      }
      assert.ok(diff > 0.5, `SFX "${SFX_NAMES[i]}" and "${SFX_NAMES[j]}" should sound distinct`);
    }
  }

  // Unknown SFX name must throw
  const bad = makeFixtureEpisodeAndTiming({
    totalDuration: 2.0,
    sfxCues: [{ at: 0.5, name: 'airhorn_nonexistent' }],
    ttsEnabled: true,
  });
  assert.throws(
    () => synthesizeBedAndSfx({ episode: bad.episode, timing: bad.timing, musicMood: 'retro_action', ttsEnabled: true }),
    /sfx/i,
  );
});

test('typewriter blips are generated when ttsEnabled === false and completely suppressed when ttsEnabled === true', () => {
  const episode = {
    scenes: [
      {
        id: 's1',
        beats: [
          {
            id: 'spoken',
            dialogue: 'Tế bào đại thực bào bắt đầu bao vây hạt mực!',
            minDuration: 3.0,
            sfxCues: [],
          },
          {
            id: 'silent-transition',
            dialogue: '   ',
            minDuration: 1.5,
            sfxCues: [],
          },
        ],
      },
    ],
  };

  const timingNoTts = {
    episodeSlug: 'tw-test',
    fps: 30,
    ttsEnabled: false,
    totalDuration: 4.5,
    scenes: [
      {
        id: 's1',
        start: 0,
        end: 4.5,
        beats: [
          { id: 'spoken', start: 0, end: 3.0, speechStart: null, speechEnd: null, wavFile: null },
          { id: 'silent-transition', start: 3.0, end: 4.5, speechStart: null, speechEnd: null, wavFile: null },
        ],
      },
    ],
  };

  const noTtsRes = synthesizeBedAndSfx({
    episode,
    timing: timingNoTts,
    musicMood: 'curious_science',
    ttsEnabled: false,
  });

  // Spoken beat has gentle typewriter blips in [0, 3.0 * 0.78 + 0.08]
  const spokenStats = getPeakAndRms(noTtsRes.sfxPcm, 0, Math.round(3.0 * SAMPLE_RATE));
  assert.ok(
    spokenStats.peak > 0.02 && spokenStats.peak <= 0.6,
    `Expected gentle typewriter blips peak in (0.02, 0.6], got ${spokenStats.peak}`,
  );

  // Empty-dialogue transition beat has zero typewriter blips
  const emptyBeatStats = getPeakAndRms(
    noTtsRes.sfxPcm,
    Math.round(3.05 * SAMPLE_RATE),
    Math.round(4.5 * SAMPLE_RATE),
  );
  assert.equal(emptyBeatStats.peak, 0, 'Empty-dialogue beat must not generate typewriter blips');

  // With ttsEnabled === true and no sfxCues, typewriter blips are 100% suppressed
  const withTtsRes = synthesizeBedAndSfx({
    episode,
    timing: { ...timingNoTts, ttsEnabled: true },
    musicMood: 'curious_science',
    ttsEnabled: true,
  });
  const suppressedStats = getPeakAndRms(withTtsRes.sfxPcm);
  assert.equal(suppressedStats.peak, 0, 'Typewriter blips MUST be completely suppressed when ttsEnabled === true');
});

test('[Review Focus #3] buildDuckingVolumeFilter ignores speechStart === null, emits volume=\'...\' :eval=frame, and ducks -9 dB strictly inside valid speech windows', () => {
  const filter = buildDuckingVolumeFilter(
    [
      { start: 0.25, end: 2.5 },
      { start: null, end: null },
      { speechStart: null, speechEnd: null },
      { speechStart: 5.0, speechEnd: 7.25 },
      { start: 6.5, end: 7.5 }, // overlaps [5.0, 7.25] -> merged to [5.0, 7.5]
    ],
    -9,
  );

  // Mandatory FFmpeg volume='<expr>':eval=frame syntax
  const match = filter.match(/^volume='(.+)':eval=frame$/);
  assert.ok(match, `Expected volume='...':eval=frame syntax, got: ${filter}`);
  const expr = match[1];
  assert.ok(!expr.includes('null') && !expr.includes('NaN'), `Filter expression leaked invalid values: ${expr}`);

  const expectedDuckGain = Math.pow(10, -9 / 20); // ~0.354813

  // Outside speech windows (including the skipped transition beat [2.5, 5.0]): full 1.0 gain
  for (const t of [0.0, 0.24, 2.51, 3.75, 4.99, 7.51, 10.0]) {
    const gain = evalFfmpegVolumeExpr(expr, t);
    assert.equal(gain, 1, `Expected gain=1 outside speech windows at t=${t}, got ${gain}`);
  }

  // Strictly inside valid speech windows: ~0.355 (-9 dB)
  for (const t of [0.25, 1.0, 2.5, 5.0, 6.25, 7.25, 7.5]) {
    const gain = evalFfmpegVolumeExpr(expr, t);
    assert.ok(
      Math.abs(gain - expectedDuckGain) < 0.001,
      `Expected ~${expectedDuckGain.toFixed(4)} (-9 dB) at t=${t}, got ${gain}`,
    );
  }

  // Custom duckDb (-12 dB -> ~0.2512)
  const filter12 = buildDuckingVolumeFilter([{ start: 1.0, end: 2.0 }], -12);
  const match12 = filter12.match(/^volume='(.+)':eval=frame$/);
  assert.ok(match12);
  assert.ok(Math.abs(evalFfmpegVolumeExpr(match12[1], 1.5) - Math.pow(10, -12 / 20)) < 0.001);

  // All-null / empty speech windows still produce valid volume='...':eval=frame with unit gain
  const emptyFilter = buildDuckingVolumeFilter([
    { speechStart: null, speechEnd: null },
    { start: null, end: null },
  ]);
  const emptyMatch = emptyFilter.match(/^volume='(.+)':eval=frame$/);
  assert.ok(emptyMatch, `Expected valid volume='...':eval=frame for empty windows, got: ${emptyFilter}`);
  assert.equal(evalFfmpegVolumeExpr(emptyMatch[1], 1.23), 1);
});

test('encodeWavMono16 writes a valid 44-byte RIFF/WAVE header (48000 Hz, 16-bit PCM, mono) and clamped samples', () => {
  const samples = new Float32Array([0, 0.5, -0.5, 1.0, -1.0, 1.5, -2.0, Number.NaN]);
  const wav = encodeWavMono16(samples, SAMPLE_RATE);

  assert.ok(Buffer.isBuffer(wav));
  const expectedDataBytes = samples.length * 2;
  assert.equal(wav.length, 44 + expectedDataBytes);

  // RIFF/WAVE header verification
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(4), 36 + expectedDataBytes);
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.toString('ascii', 12, 16), 'fmt ');
  assert.equal(wav.readUInt32LE(16), 16); // PCM chunk size
  assert.equal(wav.readUInt16LE(20), 1); // PCM format
  assert.equal(wav.readUInt16LE(22), 1); // mono
  assert.equal(wav.readUInt32LE(24), 48000); // sample rate
  assert.equal(wav.readUInt32LE(28), 48000 * 2); // byte rate
  assert.equal(wav.readUInt16LE(32), 2); // block align
  assert.equal(wav.readUInt16LE(34), 16); // bits per sample
  assert.equal(wav.toString('ascii', 36, 40), 'data');
  assert.equal(wav.readUInt32LE(40), expectedDataBytes);

  // Sample payload verification
  assert.equal(wav.readInt16LE(44), 0);
  assert.ok(Math.abs(wav.readInt16LE(46) - 16384) <= 1);
  assert.ok(Math.abs(wav.readInt16LE(48) - -16384) <= 1);
  assert.equal(wav.readInt16LE(50), 32767);
  assert.equal(wav.readInt16LE(52), -32768);
  assert.equal(wav.readInt16LE(54), 32767); // clamped +1.5
  assert.equal(wav.readInt16LE(56), -32768); // clamped -2.0
  assert.equal(wav.readInt16LE(58), 0); // NaN -> 0
});

test('buildMixFfmpegArgs emits adelay=<ms>:all=1, unnormalized amix, eval=frame ducking, loudnorm -14 LUFS, AAC 192k @ 48000 Hz', () => {
  const argsTts = buildMixFfmpegArgs({
    musicWav: '/tmp/music.wav',
    sfxWav: '/tmp/sfx.wav',
    speechClips: [
      { wavPath: '/tmp/tts/s1__b1.wav', start: 0.25, end: 2.8 },
      { wavPath: null, speechStart: null, speechEnd: null }, // transition beat ignored
      { wavPath: '/tmp/tts/s2__b1.wav', start: 4.5, end: 7.1 },
      { wavPath: '/tmp/tts/s3__b1.wav', start: 9.125, end: 11.4 },
    ],
    outM4a: '/tmp/soundtrack.m4a',
    ttsEnabled: true,
  });

  // Verify inputs: music, sfx, and 3 valid speech clips (5 total)
  const inputPaths = [];
  for (let i = 0; i < argsTts.length; i += 1) {
    if (argsTts[i] === '-i') {
      inputPaths.push(argsTts[i + 1]);
    }
  }
  assert.deepEqual(inputPaths, [
    '/tmp/music.wav',
    '/tmp/sfx.wav',
    '/tmp/tts/s1__b1.wav',
    '/tmp/tts/s2__b1.wav',
    '/tmp/tts/s3__b1.wav',
  ]);

  const fcIdx = argsTts.indexOf('-filter_complex');
  assert.ok(fcIdx !== -1, 'Missing -filter_complex flag');
  const fc = argsTts[fcIdx + 1];

  // Ducking filter with mandatory :eval=frame
  assert.match(fc, /\[0:a\]volume='[^']+':eval=frame\[music\]/);
  const duckMatch = fc.match(/volume='([^']+)':eval=frame/);
  assert.ok(duckMatch);
  // Narrated episodes: the music stays under the voice, in the gaps between lines too
  assert.ok(Math.abs(evalFfmpegVolumeExpr(duckMatch[1], 1.5) - Math.pow(10, -18 / 20)) < 0.001);
  assert.ok(Math.abs(evalFfmpegVolumeExpr(duckMatch[1], 3.6) - Math.pow(10, -12 / 20)) < 0.001);

  // Mandatory adelay=<ms>:all=1 for each valid speech clip
  assert.ok(fc.includes('[2:a]adelay=250:all=1[sp0]'), `Missing clip 0 adelay in ${fc}`);
  assert.ok(fc.includes('[3:a]adelay=4500:all=1[sp1]'), `Missing clip 1 adelay in ${fc}`);
  assert.ok(fc.includes('[4:a]adelay=9125:all=1[sp2]'), `Missing clip 2 adelay in ${fc}`);

  // Mandatory unnormalized amix with dropout_transition=0 & duration=first
  assert.ok(
    fc.includes('amix=inputs=5:duration=first:dropout_transition=0:normalize=0'),
    `Missing mandatory amix clause in ${fc}`,
  );

  // Mandatory loudnorm target
  assert.ok(fc.includes('loudnorm=I=-14:TP=-1.0:LRA=11'), `Missing loudnorm clause in ${fc}`);

  // AAC 192k @ 48000 Hz output settings
  const codecIdx = argsTts.indexOf('-c:a');
  assert.equal(argsTts[codecIdx + 1], 'aac');
  const bitrateIdx = argsTts.indexOf('-b:a');
  assert.equal(argsTts[bitrateIdx + 1], '192k');
  const srIdx = argsTts.indexOf('-ar');
  assert.equal(argsTts[srIdx + 1], '48000');
  assert.equal(argsTts.at(-1), '/tmp/soundtrack.m4a');

  // With ttsEnabled: false -> no speech inputs, no adelay, amix=inputs=2
  const argsNoTts = buildMixFfmpegArgs({
    musicWav: '/tmp/music.wav',
    sfxWav: '/tmp/sfx.wav',
    speechClips: [{ wavPath: '/tmp/tts/s1__b1.wav', start: 0.25, end: 2.8 }],
    outM4a: '/tmp/soundtrack-notts.m4a',
    ttsEnabled: false,
  });
  const fcNoTts = argsNoTts[argsNoTts.indexOf('-filter_complex') + 1];
  assert.ok(fcNoTts.includes("[0:a]volume='1':eval=frame[music]"), 'Without a narrator the music keeps its full level');
  assert.ok(!fcNoTts.includes('adelay='), 'ttsEnabled=false must not include adelay');
  assert.ok(
    fcNoTts.includes('amix=inputs=2:duration=first:dropout_transition=0:normalize=0'),
    `Expected inputs=2 amix when ttsEnabled=false, got ${fcNoTts}`,
  );
  assert.ok(fcNoTts.includes('loudnorm=I=-14:TP=-1.0:LRA=11'));
});

test('CLI --wav-only writes valid 48 kHz mono 16-bit music and SFX WAV files without invoking ffmpeg', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'synth16bit-cli-'));
  try {
    const epDir = path.join(tmpRoot, 'episode');
    fs.mkdirSync(epDir, { recursive: true });

    const meta = {
      slug: 'cli-test-ep',
      title: 'CLI Audio Test',
      topic: 'Testing 16-bit synth CLI',
      lang: 'vi',
      fps: 30,
      palette: 'medical_anatomy',
      musicMood: 'tense_medical',
      tts: { enabled: false, voice: null, speed: 1.0 },
    };
    fs.writeFileSync(path.join(epDir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

    const scenesSource = `export const episode = {
  scenes: [
    {
      id: 'hook',
      beats: [
        {
          id: 'b1',
          dialogue: 'Một thử nghiệm âm thanh 16-bit!',
          minDuration: 2.5,
          sfxCues: [{ at: 0.2, name: 'pulse' }, { at: 0.7, name: 'ding' }],
        },
        {
          id: 'b2',
          dialogue: '',
          minDuration: 1.0,
          sfxCues: [{ at: 0.5, name: 'zoom_whoosh' }],
        },
      ],
      draw() {},
    },
  ],
};
`;
    fs.writeFileSync(path.join(epDir, 'scenes.mjs'), scenesSource, 'utf8');

    const timing = computeDefaultTiming(meta, {
      scenes: [
        {
          id: 'hook',
          beats: [
            { id: 'b1', dialogue: 'Một thử nghiệm âm thanh 16-bit!', minDuration: 2.5 },
            { id: 'b2', dialogue: '', minDuration: 1.0 },
          ],
        },
      ],
    });
    const timingPath = path.join(tmpRoot, 'timing.json');
    fs.writeFileSync(timingPath, `${JSON.stringify(timing, null, 2)}\n`, 'utf8');

    const outM4a = path.join(tmpRoot, 'out', 'soundtrack.m4a');
    execFileSync(
      process.execPath,
      [
        SYNTH_CLI,
        '--episode',
        epDir,
        '--timing',
        timingPath,
        '--out',
        outM4a,
        '--wav-only',
      ],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    );

    const musicWavPath = path.join(tmpRoot, 'out', 'soundtrack.music.wav');
    const sfxWavPath = path.join(tmpRoot, 'out', 'soundtrack.sfx.wav');
    assert.ok(fs.existsSync(musicWavPath), 'Missing soundtrack.music.wav');
    assert.ok(fs.existsSync(sfxWavPath), 'Missing soundtrack.sfx.wav');

    const expectedBytes = 44 + Math.ceil(timing.totalDuration * SAMPLE_RATE) * 2;
    const musicBuf = fs.readFileSync(musicWavPath);
    const sfxBuf = fs.readFileSync(sfxWavPath);

    assert.equal(musicBuf.length, expectedBytes);
    assert.equal(sfxBuf.length, expectedBytes);
    assert.equal(musicBuf.toString('ascii', 0, 4), 'RIFF');
    assert.equal(musicBuf.readUInt32LE(24), SAMPLE_RATE);
    assert.equal(sfxBuf.toString('ascii', 0, 4), 'RIFF');
    assert.equal(sfxBuf.readUInt32LE(24), SAMPLE_RATE);

    // Ensure music WAV actually has non-zero samples
    let maxInt = 0;
    for (let off = 44; off < musicBuf.length; off += 2) {
      const val = Math.abs(musicBuf.readInt16LE(off));
      if (val > maxInt) maxInt = val;
    }
    assert.ok(maxInt > 700, `Expected audible music WAV peak, got int16 max=${maxInt}`);

    // Now test --wav-only with ttsEnabled: true + --tts-dir (typewriter blips suppressed)
    const timingTts = {
      episodeSlug: 'cli-test-ep',
      fps: 30,
      ttsEnabled: true,
      totalDuration: 2.0,
      scenes: [
        {
          id: 'hook',
          start: 0,
          end: 2.0,
          beats: [
            { id: 'b1', start: 0, end: 2.0, speechStart: 0.25, speechEnd: 1.5, wavFile: 'hook__b1.wav' },
          ],
        },
      ],
    };
    const timingTtsPath = path.join(tmpRoot, 'timing-tts.json');
    fs.writeFileSync(timingTtsPath, `${JSON.stringify(timingTts, null, 2)}\n`, 'utf8');
    const ttsDir = path.join(tmpRoot, 'tts');
    fs.mkdirSync(ttsDir, { recursive: true });
    fs.writeFileSync(path.join(ttsDir, 'hook__b1.wav'), encodeWavMono16(new Float32Array(48000)));

    const outM4aTts = path.join(tmpRoot, 'out-tts', 'soundtrack.m4a');
    execFileSync(
      process.execPath,
      [
        SYNTH_CLI,
        '--episode',
        epDir,
        '--timing',
        timingTtsPath,
        '--out',
        outM4aTts,
        '--tts-dir',
        ttsDir,
        '--wav-only',
      ],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    );
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out-tts', 'soundtrack.music.wav')));
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out-tts', 'soundtrack.sfx.wav')));

    // Missing TTS WAV file must fail loudly before invoking ffmpeg when not --wav-only
    const timingMissingWav = {
      ...timingTts,
      scenes: [
        {
          id: 'hook',
          start: 0,
          end: 2.0,
          beats: [
            { id: 'b1', start: 0, end: 2.0, speechStart: 0.25, speechEnd: 1.5, wavFile: 'missing.wav' },
          ],
        },
      ],
    };
    const timingMissingPath = path.join(tmpRoot, 'timing-missing.json');
    fs.writeFileSync(timingMissingPath, `${JSON.stringify(timingMissingWav, null, 2)}\n`, 'utf8');
    await assert.rejects(
      () =>
        runSynthCli({
          episodeDir: epDir,
          timingPath: timingMissingPath,
          outPath: path.join(tmpRoot, 'out-missing', 'soundtrack.m4a'),
          ttsDir,
          wavOnly: false,
        }),
      /Missing TTS WAV file/,
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('parseArgs and collectTimingSpeechData handle --flag=value syntax, validation, and null transition beats', () => {
  const parsed = parseArgs([
    '--episode=episodes/demo',
    '--timing=tmp/timing.json',
    '--out=tmp/soundtrack.m4a',
    '--tts-dir=tmp/tts',
    '--wav-only',
  ]);
  assert.deepEqual(parsed, {
    episodeDir: 'episodes/demo',
    timingPath: 'tmp/timing.json',
    outPath: 'tmp/soundtrack.m4a',
    ttsDir: 'tmp/tts',
    wavOnly: true,
  });

  assert.throws(() => parseArgs(['--episode', 'ep']), /Usage:/);
  assert.throws(() => parseArgs(['--unknown', '1']), /Unknown option/);

  const { speechWindows, speechClips } = collectTimingSpeechData(
    {
      scenes: [
        {
          id: 's1',
          beats: [
            { id: 'b1', start: 0, end: 3, speechStart: 0.25, speechEnd: 2.55, wavFile: 's1__b1.wav' },
            { id: 'b2', start: 3, end: 4.8, speechStart: null, speechEnd: null, wavFile: null },
            { id: 'b3', start: 4.8, end: 7.2, speechStart: 5.05, speechEnd: 6.75, wavFile: 's1__b3.wav' },
          ],
        },
      ],
    },
    '/tmp/tts-clips',
  );
  assert.deepEqual(speechWindows, [
    { start: 0.25, end: 2.55 },
    { start: 5.05, end: 6.75 },
  ]);
  assert.deepEqual(speechClips, [
    { wavPath: '/tmp/tts-clips/s1__b1.wav', start: 0.25, end: 2.55 },
    { wavPath: '/tmp/tts-clips/s1__b3.wav', start: 5.05, end: 6.75 },
  ]);
});

