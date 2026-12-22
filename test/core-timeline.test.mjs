import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import {
  OUTPUT_WIDTH,
  OUTPUT_HEIGHT,
  PIXEL_WIDTH,
  PIXEL_HEIGHT,
  TEXT_WIDTH,
  TEXT_HEIGHT,
  DEFAULT_FPS,
  PAD_BEFORE,
  PAD_AFTER,
  MAX_READ_CPS,
  MUSIC_MOODS,
  SFX_NAMES,
} from '../engine/core/constants.mjs';
import { hashString, mulberry32, seededValue } from '../engine/core/random.mjs';
import {
  clamp,
  lerp,
  easeInOut,
  easeOutCubic,
  easeInCubic,
  stepProgress,
} from '../engine/core/easing.mjs';
import { normalizeEpisode } from '../engine/core/normalize.mjs';
import {
  computeDefaultTiming,
  estimateSpeechDuration,
  exportBeatsForTts,
  resolveTimelineState,
} from '../engine/core/timeline.mjs';

test('constants exports exact frozen dimensions, timing defaults, moods, and SFX names', () => {
  assert.equal(OUTPUT_WIDTH, 1080);
  assert.equal(OUTPUT_HEIGHT, 1920);
  assert.equal(PIXEL_WIDTH, 180);
  assert.equal(PIXEL_HEIGHT, 320);
  assert.equal(TEXT_WIDTH, 360);
  assert.equal(TEXT_HEIGHT, 640);
  assert.equal(DEFAULT_FPS, 30);
  assert.equal(PAD_BEFORE, 0.25);
  assert.equal(PAD_AFTER, 0.45);
  assert.equal(MAX_READ_CPS, 18);

  assert.deepEqual(MUSIC_MOODS, [
    'curious_science',
    'tense_medical',
    'cosmic_wonder',
    'retro_action',
  ]);
  assert.deepEqual(SFX_NAMES, [
    'jab',
    'spark',
    'pulse',
    'zoom_whoosh',
    'pop',
    'crack',
    'glitch_rewind',
    'alert',
    'ding',
  ]);
  assert.equal(Object.isFrozen(MUSIC_MOODS), true);
  assert.equal(Object.isFrozen(SFX_NAMES), true);
});

test('seededValue and mulberry32(hashString(...)) are deterministic and bounded in [0, 1)', () => {
  const h1 = hashString('abc');
  const h2 = hashString('abc');
  assert.equal(h1, h2);
  assert.equal(Number.isInteger(h1), true);
  assert.ok(h1 >= 0 && h1 <= 0xffffffff);
  assert.notEqual(hashString('abc'), hashString('abd'));

  const v1 = seededValue('tattoo', 7);
  const v2 = seededValue('tattoo', 7);
  assert.equal(v1, v2);
  assert.ok(v1 >= 0 && v1 < 1);
  assert.notEqual(seededValue('tattoo', 7), seededValue('tattoo', 8));
  assert.notEqual(seededValue('tattoo', 7), seededValue('cosmos', 7));

  const zeroVal = seededValue(0, 0);
  assert.ok(zeroVal >= 0 && zeroVal < 1);
  assert.equal(zeroVal, seededValue(0, 0));

  const rngA = mulberry32(hashString('abc'));
  const rngB = mulberry32(hashString('abc'));
  const seqA = Array.from({ length: 12 }, () => rngA());
  const seqB = Array.from({ length: 12 }, () => rngB());
  assert.deepEqual(seqA, seqB);
  for (const val of seqA) {
    assert.ok(val >= 0 && val < 1, `PRNG output ${val} out of [0, 1)`);
  }
});

test('easing helpers clamp, interpolate, curve, and step accurately', () => {
  assert.equal(clamp(-5, 0, 10), 0);
  assert.equal(clamp(4, 0, 10), 4);
  assert.equal(clamp(15, 0, 10), 10);

  assert.equal(lerp(0.2, 0.55, 0), 0.2);
  assert.equal(lerp(0.2, 0.55, 1), 0.55);
  assert.ok(Math.abs(lerp(0.2, 0.55, 0.5) - 0.375) < 1e-12);

  for (const fn of [easeInOut, easeOutCubic, easeInCubic]) {
    assert.equal(fn(-1), 0);
    assert.equal(fn(0), 0);
    assert.equal(fn(1), 1);
    assert.equal(fn(2), 1);
  }
  assert.equal(easeInOut(0.5), 0.5);
  assert.equal(easeInCubic(0.5), 0.125);
  assert.equal(easeOutCubic(0.5), 0.875);

  assert.equal(stepProgress(0, 4), 0);
  assert.equal(stepProgress(0.24, 4), 0);
  assert.equal(stepProgress(0.25, 4), 0.25);
  assert.equal(stepProgress(0.5, 4), 0.5);
  assert.equal(stepProgress(0.99, 4), 0.75);
  assert.equal(stepProgress(1, 4), 1);
});

test('normalizeEpisode converts 1-beat shorthand scenes into beats[] and preserves multi-beat scenes', () => {
  const drawIntro = () => {};
  const drawImmune = () => {};

  const rawEpisode = {
    scenes: [
      {
        id: 'intro',
        hudTime: { icon: 'play', label: 'GIỜ 1' },
        dialogue: 'KIM XĂM ĐƯA MỰC XUỐNG TRUNG BÌ.',
        minDuration: 3.2,
        draw: drawIntro,
      },
      {
        id: 'immune-response',
        transitionIn: 'hard_cut',
        beats: [
          {
            id: 'hour-2',
            hudTime: { icon: 'play', label: 'GIỜ 2' },
            meters: [{ label: 'SƯNG', from: 0.2, to: 0.55, color: '#e63946' }],
            dialogue: 'CƠ THỂ COI MỰC XĂM LÀ KẺ XÂM NHẬP.',
            ttsText: 'Cơ thể coi mực xăm là kẻ xâm nhập.',
            minDuration: 3.5,
            sfxCues: [{ at: 0.15, name: 'pulse' }],
          },
          {
            id: 'hour-6',
            hudTime: { icon: 'ff', label: 'GIỜ 6' },
            meters: [{ label: 'SƯNG', from: 0.55, to: 0.92, color: '#e63946' }],
            dialogue: 'TẾ BÀO DỌN DẸP ĂN MỰC NHƯNG KHÔNG PHÁ ĐƯỢC.',
            minDuration: 4.0,
            sfxCues: [{ at: 0.25, name: 'pop' }],
          },
        ],
        draw: drawImmune,
      },
    ],
  };

  const normalized = normalizeEpisode(rawEpisode);
  assert.equal(normalized.scenes.length, 2);

  const [s0, s1] = normalized.scenes;
  assert.equal(s0.id, 'intro');
  assert.equal(s0.transitionIn, 'none');
  assert.equal(s0.draw, drawIntro);
  assert.equal(s0.beats.length, 1);
  assert.deepEqual(s0.beats[0], {
    id: 'beat-1',
    hudTime: { icon: 'play', label: 'GIỜ 1' },
    meters: [],
    dialogue: 'KIM XĂM ĐƯA MỰC XUỐNG TRUNG BÌ.',
    ttsText: null,
    minDuration: 3.2,
    sfxCues: [],
  });

  assert.equal(s1.id, 'immune-response');
  assert.equal(s1.transitionIn, 'hard_cut');
  assert.equal(s1.draw, drawImmune);
  assert.equal(s1.beats.length, 2);
  assert.equal(s1.beats[0].id, 'hour-2');
  assert.equal(s1.beats[0].ttsText, 'Cơ thể coi mực xăm là kẻ xâm nhập.');
  assert.equal(s1.beats[1].id, 'hour-6');
  assert.equal(s1.beats[1].ttsText, null);

  // Idempotent and does not mutate input
  assert.deepEqual(normalizeEpisode(normalized), normalized);
  assert.equal(rawEpisode.scenes[0].beats, undefined);
});

test('computeDefaultTiming enforces reading-speed floor and preserves exact minDuration for empty-dialogue beats', () => {
  const meta = {
    slug: 'tattoo-ink-skin',
    lang: 'vi',
    fps: 30,
    tts: { enabled: false, voice: 'Hải Đăng', speed: 1.0, refAudio: null },
  };

  const longDialogue = 'A'.repeat(54); // 54 / 18 + 0.7 = 3.7s > minDuration 2.0s
  const nonDivisibleDialogue = 'B'.repeat(40); // 40 / 18 + 0.7 = 2.9222...s > minDuration 1.5s
  const episode = {
    scenes: [
      {
        id: 'read-floor',
        dialogue: longDialogue,
        minDuration: 2.0,
        draw() {},
      },
      {
        id: 'zoom-dive',
        transitionIn: 'zoom_dive',
        beats: [
          {
            id: 'dive',
            dialogue: '',
            minDuration: 1.4,
          },
          {
            id: 'whitespace-only',
            dialogue: '   ',
            minDuration: 1.25,
          },
          {
            id: 'non-divisible',
            dialogue: nonDivisibleDialogue,
            minDuration: 1.5,
          },
        ],
        draw() {},
      },
    ],
  };

  const timing = computeDefaultTiming(meta, episode);
  assert.equal(timing.episodeSlug, 'tattoo-ink-skin');
  assert.equal(timing.fps, 30);
  assert.equal(timing.ttsEnabled, false);
  assert.equal(timing.scenes.length, 2);

  // Scene 0: reading-speed floor enforced (3.7s)
  const b0 = timing.scenes[0].beats[0];
  assert.equal(b0.start, 0);
  assert.equal(b0.end, 3.7);
  assert.equal(b0.speechStart, null);
  assert.equal(b0.speechEnd, null);
  assert.equal(b0.wavFile, null);
  assert.equal(timing.scenes[0].start, 0);
  assert.equal(timing.scenes[0].end, 3.7);

  // Scene 1 beat 0: empty dialogue preserves exact minDuration (1.4s)
  const b1 = timing.scenes[1].beats[0];
  assert.equal(b1.start, 3.7);
  assert.equal(b1.end, 5.1);
  assert.equal(b1.speechStart, null);
  assert.equal(b1.speechEnd, null);
  assert.equal(b1.wavFile, null);

  // Scene 1 beat 1: whitespace-only dialogue preserves exact minDuration (1.25s)
  const b2 = timing.scenes[1].beats[1];
  assert.equal(b2.start, 5.1);
  assert.equal(b2.end, 6.35);

  // Scene 1 beat 2: non-divisible dialogue meets or exceeds exact floor 40/18 + 0.7
  const b3 = timing.scenes[1].beats[2];
  const exactFloor = nonDivisibleDialogue.length / MAX_READ_CPS + (PAD_BEFORE + PAD_AFTER);
  assert.ok(b3.end - b3.start >= exactFloor);
  assert.ok(b3.end - b3.start <= exactFloor + 0.002);
  assert.equal(timing.totalDuration, b3.end);
});

test('estimateSpeechDuration estimates VI (~3.0 words/s) and EN (~2.5 words/s) scaled by 1/speed', () => {
  const viNineSyllables = 'Cơ thể coi mực xăm là kẻ xâm nhập.';
  assert.equal(estimateSpeechDuration(viNineSyllables, 'vi', 1.0), 3.0);
  assert.equal(estimateSpeechDuration(viNineSyllables, 'vi', 1.5), 2.0);

  const enTenWords = 'Black holes slowly lose mass over sixty billion cosmic years.';
  assert.equal(estimateSpeechDuration(enTenWords, 'en', 1.0), 4.0);
  assert.equal(estimateSpeechDuration(enTenWords, 'en', 2.0), 2.0);
  assert.equal(estimateSpeechDuration(enTenWords, 'en', 0.5), 8.0);

  assert.equal(estimateSpeechDuration('', 'vi', 1.0), 0);
  assert.equal(estimateSpeechDuration('   \t\n ', 'en', 1.0), 0);
});

test('computeDefaultTiming with estimateTts: true computes speech windows and skips empty-dialogue beats', () => {
  const meta = {
    slug: 'black-hole',
    lang: 'en',
    fps: 30,
    tts: { enabled: true, voice: 'af_heart', speed: 1.0, refAudio: null },
  };
  const episode = {
    scenes: [
      {
        id: 'scene-1',
        beats: [
          {
            id: 'narration',
            dialogue: 'SHORT DISPLAY',
            ttsText: 'Ten spoken words here for four exact seconds of speech.', // 10 words / 2.5 = 4.0s
            minDuration: 2.0,
          },
          {
            id: 'dive',
            dialogue: '',
            minDuration: 1.5,
          },
        ],
        draw() {},
      },
    ],
  };

  const timing = computeDefaultTiming(meta, episode, { estimateTts: true });
  assert.equal(timing.ttsEnabled, true);
  const [b0, b1] = timing.scenes[0].beats;
  assert.equal(b0.start, 0);
  assert.equal(b0.end, 4.7); // 4.0 + 0.25 + 0.45
  assert.equal(b0.speechStart, 0.25);
  assert.equal(b0.speechEnd, 4.25);
  assert.equal(b0.wavFile, null);

  assert.equal(b1.start, 4.7);
  assert.equal(b1.end, 6.2); // exact minDuration 1.5
  assert.equal(b1.speechStart, null);
  assert.equal(b1.speechEnd, null);
  assert.equal(b1.wavFile, null);
  assert.equal(timing.totalDuration, 6.2);
});

test('exportBeatsForTts produces exact TTS manifest using ttsText ?? dialogue ?? ""', () => {
  const meta = {
    slug: 'tattoo-ink-skin',
    lang: 'vi',
    fps: 30,
    tts: { enabled: true, voice: 'Hải Đăng', speed: 1.05, refAudio: null },
  };
  const episode = {
    scenes: [
      {
        id: 'hook',
        dialogue: 'MỰC XĂM Ở LẠI CẢ ĐỜI.',
        minDuration: 3.0,
        draw() {},
      },
      {
        id: 'immune',
        beats: [
          {
            id: 'hour-2',
            dialogue: '100% TẾ BÀO PHẢN ỨNG.',
            ttsText: 'Một trăm phần trăm tế bào phản ứng.',
            minDuration: 3.5,
          },
          {
            id: 'dive',
            dialogue: '',
            minDuration: 1.2,
          },
        ],
        draw() {},
      },
    ],
  };

  const manifest = exportBeatsForTts(meta, episode);
  assert.deepEqual(manifest, {
    episodeSlug: 'tattoo-ink-skin',
    lang: 'vi',
    fps: 30,
    tts: {
      enabled: true,
      voice: 'Hải Đăng',
      speed: 1.05,
      refAudio: null,
    },
    scenes: [
      {
        id: 'hook',
        beats: [{ id: 'beat-1', text: 'MỰC XĂM Ở LẠI CẢ ĐỜI.', minDuration: 3.0 }],
      },
      {
        id: 'immune',
        beats: [
          {
            id: 'hour-2',
            text: 'Một trăm phần trăm tế bào phản ứng.',
            minDuration: 3.5,
          },
          { id: 'dive', text: '', minDuration: 1.2 },
        ],
      },
    ],
  });
});

test('[Review Focus #2] resolveTimelineState is stateless out-of-order (12.5 -> 0.0 -> 12.5), interpolates meters, and resolves speechProgress/isSpeaking', () => {
  const episode = {
    scenes: [
      {
        id: 'intro',
        transitionIn: 'none',
        beats: [
          {
            id: 'open',
            hudTime: { icon: 'play', label: 'GIỜ 1' },
            meters: [{ label: 'MỰC', from: 0.0, to: 1.0, color: '#8b5cf6' }],
            dialogue: 'MỰC XĂM BẮT ĐẦU VÀO DA.',
            minDuration: 10.0,
          },
        ],
        draw() {},
      },
      {
        id: 'immune',
        transitionIn: 'hard_cut',
        beats: [
          {
            id: 'hour-2',
            hudTime: { icon: 'play', label: 'GIỜ 2' },
            meters: [{ label: 'SƯNG', from: 0.2, to: 0.6, color: '#e63946' }],
            dialogue: 'CƠ THỂ PHẢN ỨNG VIÊM.',
            minDuration: 5.0,
          },
          {
            id: 'hour-6',
            hudTime: { icon: 'ff', label: 'GIỜ 6' },
            meters: [{ label: 'SƯNG', from: 0.6, to: 1.0, color: '#e63946' }],
            dialogue: 'ĐẠI THỰC BÀO NUỐT MỰC.',
            minDuration: 5.0,
          },
        ],
        draw() {},
      },
    ],
  };

  const timing = {
    episodeSlug: 'tattoo-ink-skin',
    fps: 30,
    ttsEnabled: true,
    totalDuration: 20.0,
    scenes: [
      {
        id: 'intro',
        start: 0.0,
        end: 10.0,
        beats: [
          {
            id: 'open',
            start: 0.0,
            end: 10.0,
            speechStart: null,
            speechEnd: null,
            wavFile: null,
          },
        ],
      },
      {
        id: 'immune',
        start: 10.0,
        end: 20.0,
        beats: [
          {
            id: 'hour-2',
            start: 10.0,
            end: 15.0,
            speechStart: 10.5,
            speechEnd: 14.5,
            wavFile: 'immune__hour-2.wav',
          },
          {
            id: 'hour-6',
            start: 15.0,
            end: 20.0,
            speechStart: null,
            speechEnd: null,
            wavFile: null,
          },
        ],
      },
    ],
  };

  // Out-of-order calls: 12.5 -> 0.0 -> 12.5
  const stateAt12_5First = resolveTimelineState(episode, timing, 12.5);
  const stateAt0 = resolveTimelineState(episode, timing, 0.0);
  const stateAt12_5Second = resolveTimelineState(episode, timing, 12.5);

  assert.deepEqual(stateAt12_5First, stateAt12_5Second);

  // Verify t = 12.5 (midpoint of scene 1 beat 0: [10.0, 15.0], speech [10.5, 14.5])
  assert.equal(stateAt12_5First.t, 12.5);
  assert.equal(stateAt12_5First.totalDuration, 20.0);
  assert.equal(stateAt12_5First.sceneIndex, 1);
  assert.equal(stateAt12_5First.sceneId, 'immune');
  assert.equal(stateAt12_5First.sceneTime, 2.5);
  assert.equal(stateAt12_5First.sceneDuration, 10.0);
  assert.equal(stateAt12_5First.sceneProgress, 0.25);
  assert.equal(stateAt12_5First.beatIndex, 0);
  assert.equal(stateAt12_5First.beatId, 'hour-2');
  assert.equal(stateAt12_5First.beatTime, 2.5);
  assert.equal(stateAt12_5First.beatDuration, 5.0);
  assert.equal(stateAt12_5First.beatProgress, 0.5);
  assert.equal(stateAt12_5First.isSpeaking, true);
  assert.equal(stateAt12_5First.speechProgress, 0.5);
  assert.equal(stateAt12_5First.meters.length, 1);
  assert.ok(Math.abs(stateAt12_5First.meters[0].value - 0.4) < 1e-12);
  assert.deepEqual(stateAt12_5First.hudTime, { icon: 'play', label: 'GIỜ 2' });

  // Verify exact scene/beat boundary (t = 10.0 enters scene 1 beat 0 cleanly)
  const atBoundary = resolveTimelineState(episode, timing, 10.0);
  assert.equal(atBoundary.sceneIndex, 1);
  assert.equal(atBoundary.beatIndex, 0);
  assert.equal(atBoundary.beatTime, 0);
  assert.equal(atBoundary.beatProgress, 0);

  // Verify before speechStart (t = 10.2 < 10.5)
  const beforeSpeech = resolveTimelineState(episode, timing, 10.2);
  assert.equal(beforeSpeech.speechProgress, 0);
  assert.equal(beforeSpeech.isSpeaking, false);

  // Verify exact speechStart (t = 10.5) and exact speechEnd (t = 14.5)
  const atSpeechStart = resolveTimelineState(episode, timing, 10.5);
  assert.equal(atSpeechStart.speechProgress, 0);
  assert.equal(atSpeechStart.isSpeaking, true);

  const atSpeechEnd = resolveTimelineState(episode, timing, 14.5);
  assert.equal(atSpeechEnd.speechProgress, 1);
  assert.equal(atSpeechEnd.isSpeaking, false);

  // Verify after speechEnd (t = 14.8 > 14.5)
  const afterSpeech = resolveTimelineState(episode, timing, 14.8);
  assert.equal(afterSpeech.speechProgress, 1);
  assert.equal(afterSpeech.isSpeaking, false);

  // Verify t = 0.0 (speechStart === null)
  assert.equal(stateAt0.sceneIndex, 0);
  assert.equal(stateAt0.beatIndex, 0);
  assert.equal(stateAt0.beatProgress, 0);
  assert.equal(stateAt0.isSpeaking, false);
  assert.equal(stateAt0.speechProgress, 0);
  assert.equal(stateAt0.meters[0].value, 0);

  // Verify fallback speechProgress = clamp(beatProgress / 0.78, 0, 1) when speechStart === null
  const noTtsMid = resolveTimelineState(episode, timing, 16.95); // beat [15, 20], beatProgress = 0.39 -> 0.39 / 0.78 = 0.5
  assert.equal(noTtsMid.isSpeaking, false);
  assert.ok(Math.abs(noTtsMid.speechProgress - 0.5) < 1e-12);
  assert.ok(Math.abs(noTtsMid.meters[0].value - (0.6 + 0.4 * 0.39)) < 1e-12);

  const noTtsLate = resolveTimelineState(episode, timing, 19.5); // beatProgress = 0.9 -> clamped to 1
  assert.equal(noTtsLate.isSpeaking, false);
  assert.equal(noTtsLate.speechProgress, 1);

  // Verify clamping at t < 0 and t >= totalDuration
  const under = resolveTimelineState(episode, timing, -3);
  assert.equal(under.t, 0);
  assert.equal(under.sceneIndex, 0);

  const over = resolveTimelineState(episode, timing, 25);
  assert.ok(over.t >= 20.0 - 1e-5 && over.t < 20.0);
  assert.equal(over.sceneIndex, 1);
  assert.equal(over.beatIndex, 1);
});

test('renderer/compute-timing.mjs CLI writes timing JSON with --out and prints summary with --estimate-tts', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'video16bit-timing-cli-'));
  try {
    const epDir = path.join(tmpRoot, 'demo-ep');
    fs.mkdirSync(epDir, { recursive: true });
    fs.writeFileSync(
      path.join(epDir, 'meta.json'),
      JSON.stringify(
        {
          slug: 'demo-ep',
          title: 'Demo Episode',
          lang: 'en',
          fps: 30,
          tts: { enabled: false, voice: 'af_heart', speed: 1.0, refAudio: null },
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(
      path.join(epDir, 'scenes.mjs'),
      `export const episode = {
        scenes: [
          {
            id: 'opening',
            dialogue: 'HELLO WORLD FROM PIXEL ENGINE.',
            minDuration: 3.0,
            draw() {}
          }
        ]
      };\n`,
    );

    const outFile = path.join(tmpRoot, 'out', 'timing.json');
    execFileSync(
      process.execPath,
      ['renderer/compute-timing.mjs', epDir, '--out', outFile],
      { cwd: process.cwd(), encoding: 'utf8' },
    );

    const written = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.equal(written.episodeSlug, 'demo-ep');
    assert.equal(written.fps, 30);
    assert.equal(written.ttsEnabled, false);
    assert.equal(written.totalDuration, 3.0);
    assert.equal(written.scenes.length, 1);
    assert.equal(written.scenes[0].beats[0].speechStart, null);

    const outEstFile = path.join(tmpRoot, 'out', 'timing-est.json');
    const summaryOut = execFileSync(
      process.execPath,
      ['renderer/compute-timing.mjs', epDir, '--out', outEstFile, '--estimate-tts'],
      { cwd: process.cwd(), encoding: 'utf8' },
    );
    assert.match(summaryOut, /demo-ep/);
    assert.match(summaryOut, /opening/);
    assert.match(summaryOut, /beat-1/);

    const writtenEst = JSON.parse(fs.readFileSync(outEstFile, 'utf8'));
    assert.equal(writtenEst.ttsEnabled, true);
    assert.equal(writtenEst.scenes[0].beats[0].speechStart, 0.25);
    assert.equal(writtenEst.scenes[0].beats[0].speechEnd, 2.25); // 5 EN words / 2.5 = 2.0s
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
