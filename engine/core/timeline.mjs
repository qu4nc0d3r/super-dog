/**
 * Pure timing computation, TTS beat manifest exporter, and stateless timeline solver.
 * Safe for browser ES modules (player.html) and Node.js CLI/tests alike.
 */

import {
  DEFAULT_FPS,
  MAX_READ_CPS,
  PAD_AFTER,
  PAD_BEFORE,
} from './constants.mjs';
import { clamp, lerp } from './easing.mjs';
import { normalizeEpisode } from './normalize.mjs';

const VI_WORDS_PER_SEC = 180 / 60; // ~180 syllables/min = 3.0 words/s
const EN_WORDS_PER_SEC = 150 / 60; // ~150 words/min = 2.5 words/s
const NO_TTS_TYPEWRITER_FRACTION = 0.78;
const WORD_TOKEN_RE = /[\p{L}\p{N}]/u;

function round6(value) {
  return Math.round(value * 1e6) / 1e6;
}

function ceilMs(value) {
  return Math.ceil((value - 1e-9) * 1000) / 1000;
}

function safeDuration(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Estimates spoken duration in seconds for Vietnamese (~180 syllables/min) or
 * English (~150 words/min), scaled by 1 / speed.
 * @param {string} text
 * @param {string} [lang='vi']
 * @param {number} [speed=1.0]
 * @returns {number}
 */
export function estimateSpeechDuration(text, lang = 'vi', speed = 1.0) {
  if (typeof text !== 'string') {
    return 0;
  }
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return 0;
  }
  const tokens = trimmed.split(/\s+/).filter((token) => WORD_TOKEN_RE.test(token));
  if (tokens.length === 0) {
    return 0;
  }
  const normalizedLang = String(lang || 'en').toLowerCase();
  const rate = normalizedLang.startsWith('vi') ? VI_WORDS_PER_SEC : EN_WORDS_PER_SEC;
  const safeSpeed =
    typeof speed === 'number' && Number.isFinite(speed) && speed > 0 ? speed : 1.0;

  return tokens.length / (rate * safeSpeed);
}

/**
 * Computes a TimingManifest from episode metadata and scene definitions.
 * When estimateTts is false, enforces the reading-speed floor
 * (dialogue.length / MAX_READ_CPS + PAD_BEFORE + PAD_AFTER) for non-empty dialogue
 * and preserves exact minDuration for empty-dialogue transition beats.
 * When estimateTts is true, estimates speech duration per spoken beat and emits
 * projected speechStart/speechEnd windows (with wavFile: null).
 *
 * @param {object} meta
 * @param {object} episode
 * @param {{ estimateTts?: boolean }} [options]
 * @returns {object} TimingManifest
 */
export function computeDefaultTiming(meta, episode, { estimateTts = false } = {}) {
  const normalized = normalizeEpisode(episode);
  const episodeSlug = meta?.slug ?? 'episode';
  const fps =
    typeof meta?.fps === 'number' && Number.isFinite(meta.fps) && meta.fps > 0
      ? meta.fps
      : DEFAULT_FPS;
  const lang = meta?.lang ?? 'vi';
  const speed = meta?.tts?.speed ?? 1.0;
  const padTotal = round6(PAD_BEFORE + PAD_AFTER);

  let cursor = 0;
  const scenes = normalized.scenes.map((scene) => {
    const sceneStart = cursor;
    const beats = scene.beats.map((beat) => {
      const start = cursor;
      const minDur = safeDuration(beat.minDuration);
      let beatDuration = minDur;
      let speechStart = null;
      let speechEnd = null;

      if (estimateTts) {
        const spokenText = String(beat.ttsText ?? beat.dialogue ?? '').trim();
        if (spokenText.length > 0) {
          const estSpeech = ceilMs(estimateSpeechDuration(spokenText, lang, speed));
          beatDuration = Math.max(minDur, round6(estSpeech + padTotal));
          speechStart = round6(start + PAD_BEFORE);
          speechEnd = round6(speechStart + estSpeech);
        }
      } else {
        const displayDialogue = String(beat.dialogue ?? '').trim();
        if (displayDialogue.length > 0) {
          const readingFloor = ceilMs(displayDialogue.length / MAX_READ_CPS + padTotal);
          beatDuration = Math.max(minDur, readingFloor);
        }
      }

      const end = round6(start + beatDuration);
      cursor = end;

      return {
        id: beat.id,
        start,
        end,
        speechStart,
        speechEnd,
        wavFile: null,
      };
    });

    return {
      id: scene.id,
      start: sceneStart,
      end: cursor,
      beats,
    };
  });

  return {
    episodeSlug,
    fps,
    ttsEnabled: Boolean(estimateTts),
    totalDuration: cursor,
    scenes,
  };
}

/**
 * Exports the canonical JSON beat manifest consumed by `audio/tts.py --episode-json`.
 * Uses `beat.ttsText ?? beat.dialogue ?? ''` for each beat's spoken text.
 *
 * @param {object} meta
 * @param {object} episode
 * @returns {object}
 */
export function exportBeatsForTts(meta, episode) {
  const normalized = normalizeEpisode(episode);
  const fps =
    typeof meta?.fps === 'number' && Number.isFinite(meta.fps) && meta.fps > 0
      ? meta.fps
      : DEFAULT_FPS;
  const ttsSpeed =
    typeof meta?.tts?.speed === 'number' &&
    Number.isFinite(meta.tts.speed) &&
    meta.tts.speed > 0
      ? meta.tts.speed
      : 1.0;

  return {
    episodeSlug: meta?.slug ?? 'episode',
    lang: meta?.lang ?? 'vi',
    fps,
    tts: {
      enabled: Boolean(meta?.tts?.enabled),
      voice: meta?.tts?.voice ?? null,
      speed: ttsSpeed,
      refAudio: meta?.tts?.refAudio ?? null,
    },
    scenes: normalized.scenes.map((scene) => ({
      id: scene.id,
      beats: scene.beats.map((beat) => ({
        id: beat.id,
        text: beat.ttsText ?? beat.dialogue ?? '',
        minDuration: beat.minDuration,
      })),
    })),
  };
}

function locateIntervalIndex(intervals, t) {
  for (let i = 0; i < intervals.length; i += 1) {
    if (t >= intervals[i].start && t < intervals[i].end) {
      return i;
    }
  }
  if (t < intervals[0].start) {
    return 0;
  }
  for (let i = intervals.length - 1; i >= 0; i -= 1) {
    if (t >= intervals[i].start) {
      return i;
    }
  }
  return intervals.length - 1;
}

/**
 * Pure, stateless timeline resolver for arbitrary out-of-order seek(t) calls.
 *
 * @param {object} episode
 * @param {object} timing
 * @param {number} t
 * @returns {object} TimelineState
 */
export function resolveTimelineState(episode, timing, t) {
  if (!timing || !Array.isArray(timing.scenes) || timing.scenes.length === 0) {
    throw new TypeError('Timing manifest must contain a non-empty scenes array');
  }

  const normalized = normalizeEpisode(episode);
  const totalDuration = safeDuration(timing.totalDuration);
  const maxT = Math.max(0, totalDuration - 1e-6);
  const clampedT = clamp(Number.isFinite(t) ? t : 0, 0, maxT);

  const sceneIndex = locateIntervalIndex(timing.scenes, clampedT);
  const sceneTiming = timing.scenes[sceneIndex];
  const sceneDef =
    normalized.scenes.find((s) => s.id === sceneTiming.id) ??
    normalized.scenes[sceneIndex] ??
    null;

  if (!Array.isArray(sceneTiming.beats) || sceneTiming.beats.length === 0) {
    throw new TypeError(`Timing scene "${sceneTiming.id}" must contain a non-empty beats array`);
  }

  const beatIndex = locateIntervalIndex(sceneTiming.beats, clampedT);
  const beatTiming = sceneTiming.beats[beatIndex];
  const beatDef =
    sceneDef?.beats.find((b) => b.id === beatTiming.id) ??
    sceneDef?.beats[beatIndex] ??
    null;

  const sceneDuration = Math.max(0, sceneTiming.end - sceneTiming.start);
  const sceneTime = clamp(clampedT - sceneTiming.start, 0, sceneDuration);
  const sceneProgress = sceneDuration > 0 ? clamp(sceneTime / sceneDuration, 0, 1) : 0;

  const beatDuration = Math.max(0, beatTiming.end - beatTiming.start);
  const beatTime = clamp(clampedT - beatTiming.start, 0, beatDuration);
  const beatProgress = beatDuration > 0 ? clamp(beatTime / beatDuration, 0, 1) : 0;

  const hudTime = beatDef?.hudTime ? { ...beatDef.hudTime } : null;
  const meters = (beatDef?.meters ?? []).map((meter) => {
    const from = typeof meter.from === 'number' ? meter.from : 0;
    const to = typeof meter.to === 'number' ? meter.to : from;
    return {
      ...meter,
      from,
      to,
      value: lerp(from, to, beatProgress),
    };
  });

  const speechStart = beatTiming.speechStart ?? null;
  const speechEnd = beatTiming.speechEnd ?? null;
  let speechProgress;
  let isSpeaking;

  if (speechStart === null || speechEnd === null) {
    isSpeaking = false;
    speechProgress = clamp(beatProgress / NO_TTS_TYPEWRITER_FRACTION, 0, 1);
  } else if (clampedT < speechStart) {
    isSpeaking = false;
    speechProgress = 0;
  } else if (clampedT >= speechEnd) {
    isSpeaking = false;
    speechProgress = 1;
  } else {
    const speechSpan = speechEnd - speechStart;
    isSpeaking = speechSpan > 0;
    speechProgress = speechSpan > 0 ? clamp((clampedT - speechStart) / speechSpan, 0, 1) : 1;
  }

  return {
    t: clampedT,
    totalDuration,
    sceneIndex,
    sceneId: sceneTiming.id,
    sceneTime,
    sceneDuration,
    sceneProgress,
    transitionIn: sceneDef?.transitionIn ?? 'none',
    beatIndex,
    beatId: beatTiming.id,
    beatTime,
    beatDuration,
    beatProgress,
    dialogue: beatDef?.dialogue ?? '',
    hudTime,
    hud: hudTime ? { ...hudTime } : null,
    meters,
    speechStart,
    speechEnd,
    speechProgress,
    isSpeaking,
  };
}
