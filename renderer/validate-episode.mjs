#!/usr/bin/env node
/**
 * Episode contract validator & beat-by-beat timing/TTS summary CLI.
 *
 * Usage:
 *   node renderer/validate-episode.mjs <episodeDir>
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import {
  DEFAULT_FPS,
  MUSIC_MOODS,
  SFX_NAMES,
} from '../engine/core/constants.mjs';
import { normalizeEpisode } from '../engine/core/normalize.mjs';
import {
  computeDefaultTiming,
  estimateSpeechDuration,
  resolveTimelineState,
} from '../engine/core/timeline.mjs';
import { PALETTES, PALETTE_NAMES, getPalette } from '../engine/gfx/palettes.mjs';
import { drawSceneStage } from '../engine/player.mjs';
import {
  DIALOGUE_BOX_TEXT_RECT,
  MAX_DIALOGUE_CHARS_PER_LINE,
  MAX_DIALOGUE_LINES,
  wrapDialogueText,
} from '../engine/ui/dialogue.mjs';
import {
  SAFE_ZONE,
  SAFE_ZONE_TEXT,
  isRectInsideSafeZone,
} from '../engine/ui/safe-zone.mjs';
import { CHANNELS } from '../engine/ui/watermark.mjs';
import { resolveThumbnailTime } from './thumbnail.mjs';

const SLUG_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_LANGS = Object.freeze(['vi', 'en']);
const VALID_TRANSITIONS = Object.freeze(['none', 'hard_cut', 'zoom_dive', 'glitch_rewind']);
const VALID_HUD_ICONS = Object.freeze(['play', 'ff', 'rewind', 'pause', 'clock']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Points inside each beat (as a fraction of its duration) where draw() is exercised. */
const DRAW_SAMPLE_FRACTIONS = Object.freeze([0, 0.25, 0.5, 0.75, 0.999]);

let importNonce = 0;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateMeta(meta, errors, warnings) {
  if (!isPlainObject(meta)) {
    errors.push('meta.json: root value must be a JSON object');
    return;
  }

  if (!isNonEmptyString(meta.slug) || !SLUG_RE.test(meta.slug.trim())) {
    errors.push('meta.json: missing or invalid "slug" (expected non-empty [a-zA-Z0-9_-]+ string)');
  }

  if (!isNonEmptyString(meta.title)) {
    errors.push('meta.json: missing or invalid "title" (expected non-empty string)');
  }

  if (!isNonEmptyString(meta.topic)) {
    errors.push('meta.json: missing or invalid "topic" (expected non-empty string)');
  }

  if (typeof meta.lang !== 'string' || !VALID_LANGS.includes(meta.lang)) {
    errors.push(
      `meta.json: invalid "lang" (${JSON.stringify(meta.lang)}); expected one of: ${VALID_LANGS.join(', ')}`,
    );
  }

  if (!isFiniteNumber(meta.fps) || meta.fps <= 0) {
    errors.push(`meta.json: invalid "fps" (${JSON.stringify(meta.fps)}); expected a finite number > 0`);
  } else if (meta.fps !== DEFAULT_FPS) {
    warnings.push(`meta.json: fps is ${meta.fps} (standard Short output is ${DEFAULT_FPS} fps)`);
  }

  if (typeof meta.palette !== 'string' || !Object.hasOwn(PALETTES, meta.palette)) {
    errors.push(
      `meta.json: unknown "palette" (${JSON.stringify(meta.palette)}); valid palettes: ${PALETTE_NAMES.join(', ')}`,
    );
  }

  if (meta.channel !== undefined && !Object.hasOwn(CHANNELS, meta.channel)) {
    errors.push(
      `meta.json: unknown "channel" (${JSON.stringify(meta.channel)}); valid channels: ${Object.keys(CHANNELS).join(', ')}`,
    );
  }

  if (typeof meta.musicMood !== 'string' || !MUSIC_MOODS.includes(meta.musicMood)) {
    errors.push(
      `meta.json: unknown "musicMood" (${JSON.stringify(meta.musicMood)}); valid moods: ${MUSIC_MOODS.join(', ')}`,
    );
  }

  if (!isPlainObject(meta.tts)) {
    errors.push('meta.json: missing or invalid "tts" (expected object with enabled, voice, speed)');
  } else {
    if (typeof meta.tts.enabled !== 'boolean') {
      errors.push('meta.json: "tts.enabled" must be a boolean');
    }
    if (meta.tts.voice !== null && !isNonEmptyString(meta.tts.voice)) {
      errors.push('meta.json: "tts.voice" must be a non-empty string or null');
    }
    if (!isFiniteNumber(meta.tts.speed) || meta.tts.speed <= 0) {
      errors.push(
        `meta.json: "tts.speed" must be a finite number > 0 (got ${JSON.stringify(meta.tts.speed)})`,
      );
    } else if (meta.tts.speed < 0.5 || meta.tts.speed > 2.0) {
      warnings.push(`meta.json: "tts.speed" (${meta.tts.speed}) is outside typical [0.5, 2.0] range`);
    }
    if (
      meta.tts.refAudio !== undefined &&
      meta.tts.refAudio !== null &&
      typeof meta.tts.refAudio !== 'string'
    ) {
      errors.push('meta.json: "tts.refAudio" must be a string or null');
    }
  }

  if (!isPlainObject(meta.shortCopy)) {
    errors.push('meta.json: missing or invalid "shortCopy" (expected object with caption and hashtags)');
  } else {
    if (!isNonEmptyString(meta.shortCopy.caption)) {
      errors.push('meta.json: "shortCopy.caption" must be a non-empty string');
    }
    if (!Array.isArray(meta.shortCopy.hashtags)) {
      errors.push('meta.json: "shortCopy.hashtags" must be an array of strings');
    } else {
      if (meta.shortCopy.hashtags.length === 0) {
        warnings.push('meta.json: "shortCopy.hashtags" is empty');
      }
      meta.shortCopy.hashtags.forEach((tag, idx) => {
        if (!isNonEmptyString(tag)) {
          errors.push(`meta.json: "shortCopy.hashtags[${idx}]" must be a non-empty string`);
        } else if (!tag.trim().startsWith('#')) {
          warnings.push(`meta.json: "shortCopy.hashtags[${idx}]" ("${tag}") does not start with "#"`);
        }
      });
    }
  }

  if (meta.thumbnail !== undefined) {
    if (!isPlainObject(meta.thumbnail) || !isNonEmptyString(meta.thumbnail.scene)) {
      errors.push('meta.json: "thumbnail" must be an object like { "scene": "<scene id>", "beat": "<beat id>", "at": 0.95 }');
    } else {
      const { at } = meta.thumbnail;
      if (at !== undefined && (!isFiniteNumber(at) || at < 0 || at > 1)) {
        errors.push(`meta.json: "thumbnail.at" must be a number in [0, 1] (got ${JSON.stringify(at)})`);
      }
    }
  }

  if (meta.createdAt !== undefined && (typeof meta.createdAt !== 'string' || !ISO_DATE_RE.test(meta.createdAt))) {
    warnings.push(`meta.json: "createdAt" (${JSON.stringify(meta.createdAt)}) is not YYYY-MM-DD`);
  }
}

function validateRawBeat(rawBeat, sceneLabel, beatLabel, errors, warnings) {
  if (!isPlainObject(rawBeat)) {
    errors.push(`${sceneLabel} ${beatLabel}: beat must be an object`);
    return;
  }

  if (!isFiniteNumber(rawBeat.minDuration) || rawBeat.minDuration <= 0) {
    errors.push(
      `${sceneLabel} ${beatLabel}: minDuration must be a finite number > 0 (got ${JSON.stringify(rawBeat.minDuration)})`,
    );
  }

  if (rawBeat.dialogue !== undefined && rawBeat.dialogue !== null && typeof rawBeat.dialogue !== 'string') {
    errors.push(`${sceneLabel} ${beatLabel}: dialogue must be a string`);
  }

  const dialogueText = typeof rawBeat.dialogue === 'string' ? rawBeat.dialogue : '';
  const wrapped = wrapDialogueText(dialogueText, MAX_DIALOGUE_CHARS_PER_LINE);
  if (wrapped.overflows) {
    errors.push(
      `${sceneLabel} ${beatLabel}: dialogue overflows MAX_DIALOGUE_LINES (${MAX_DIALOGUE_LINES}) — wrapped to ${wrapped.lines.length} lines (<= ${MAX_DIALOGUE_CHARS_PER_LINE} chars/line): "${dialogueText}"`,
    );
  }

  if (rawBeat.ttsText !== undefined && rawBeat.ttsText !== null && typeof rawBeat.ttsText !== 'string') {
    errors.push(`${sceneLabel} ${beatLabel}: ttsText must be a string or null`);
  }

  if (rawBeat.hudTime !== undefined && rawBeat.hudTime !== null) {
    if (!isPlainObject(rawBeat.hudTime)) {
      errors.push(`${sceneLabel} ${beatLabel}: hudTime must be an object or null`);
    } else if (
      rawBeat.hudTime.icon !== undefined &&
      (typeof rawBeat.hudTime.icon !== 'string' || !VALID_HUD_ICONS.includes(rawBeat.hudTime.icon))
    ) {
      warnings.push(
        `${sceneLabel} ${beatLabel}: unknown hudTime.icon "${String(rawBeat.hudTime.icon)}" (expected one of: ${VALID_HUD_ICONS.join(', ')})`,
      );
    }
  }

  if (rawBeat.sfxCues !== undefined) {
    if (!Array.isArray(rawBeat.sfxCues)) {
      errors.push(`${sceneLabel} ${beatLabel}: sfxCues must be an array`);
    } else {
      rawBeat.sfxCues.forEach((cue, cueIdx) => {
        if (!isPlainObject(cue)) {
          errors.push(`${sceneLabel} ${beatLabel} sfxCues[${cueIdx}]: cue must be an object`);
          return;
        }
        if (typeof cue.name !== 'string' || !SFX_NAMES.includes(cue.name)) {
          errors.push(
            `${sceneLabel} ${beatLabel} sfxCues[${cueIdx}]: unknown sfx name ${JSON.stringify(cue.name)} (valid: ${SFX_NAMES.join(', ')})`,
          );
        }
        if (!isFiniteNumber(cue.at) || cue.at < 0 || cue.at > 1) {
          errors.push(
            `${sceneLabel} ${beatLabel} sfxCues[${cueIdx}]: sfxCues[].at must be a finite number in [0, 1] (got ${JSON.stringify(cue.at)})`,
          );
        }
      });
    }
  }

  if (rawBeat.meters !== undefined) {
    if (!Array.isArray(rawBeat.meters)) {
      errors.push(`${sceneLabel} ${beatLabel}: meters must be an array`);
    } else {
      rawBeat.meters.forEach((meter, mIdx) => {
        if (!isPlainObject(meter)) {
          errors.push(`${sceneLabel} ${beatLabel} meters[${mIdx}]: meter must be an object`);
          return;
        }
        if (!isNonEmptyString(meter.label)) {
          errors.push(`${sceneLabel} ${beatLabel} meters[${mIdx}]: meter.label must be a non-empty string`);
        }
        if (!isFiniteNumber(meter.from) || meter.from < 0 || meter.from > 1) {
          errors.push(
            `${sceneLabel} ${beatLabel} meters[${mIdx}]: meters[].from must be a finite number in [0, 1] (got ${JSON.stringify(meter.from)})`,
          );
        }
        if (!isFiniteNumber(meter.to) || meter.to < 0 || meter.to > 1) {
          errors.push(
            `${sceneLabel} ${beatLabel} meters[${mIdx}]: meters[].to must be a finite number in [0, 1] (got ${JSON.stringify(meter.to)})`,
          );
        }
        if (meter.color !== undefined && !isNonEmptyString(meter.color)) {
          errors.push(
            `${sceneLabel} ${beatLabel} meters[${mIdx}]: meter.color must be a non-empty string when provided`,
          );
        }
      });
    }
  }
}

function validateScenesStructure(episode, errors, warnings) {
  if (!isPlainObject(episode) || !Array.isArray(episode.scenes) || episode.scenes.length === 0) {
    errors.push('scenes.mjs: must export an episode object with a non-empty scenes[] array');
    return false;
  }

  let canComputeTiming = true;

  episode.scenes.forEach((scene, sIdx) => {
    const sceneLabel = `scene[${sIdx}]${scene?.id ? ` ("${scene.id}")` : ''}`;
    if (!isPlainObject(scene)) {
      errors.push(`${sceneLabel}: scene entry must be an object`);
      canComputeTiming = false;
      return;
    }

    if (scene.id !== undefined && !isNonEmptyString(scene.id)) {
      errors.push(`${sceneLabel}: scene.id must be a non-empty string`);
    }

    if (typeof scene.draw !== 'function') {
      errors.push(`${sceneLabel}: missing required draw(buf, state) function`);
    }

    if (
      scene.transitionIn !== undefined &&
      (typeof scene.transitionIn !== 'string' || !VALID_TRANSITIONS.includes(scene.transitionIn))
    ) {
      errors.push(
        `${sceneLabel}: unknown transitionIn ${JSON.stringify(scene.transitionIn)} (valid: ${VALID_TRANSITIONS.join(', ')})`,
      );
    }

    if (scene.beats !== undefined) {
      if (!Array.isArray(scene.beats) || scene.beats.length === 0) {
        errors.push(`${sceneLabel}: beats must be a non-empty array when provided`);
        canComputeTiming = false;
        return;
      }
      scene.beats.forEach((rawBeat, bIdx) => {
        const beatLabel = `beat[${bIdx}]${rawBeat?.id ? ` ("${rawBeat.id}")` : ''}`;
        if (!isPlainObject(rawBeat)) {
          canComputeTiming = false;
        }
        if (rawBeat?.id !== undefined && !isNonEmptyString(rawBeat.id)) {
          errors.push(`${sceneLabel} ${beatLabel}: beat.id must be a non-empty string`);
        }
        validateRawBeat(rawBeat, sceneLabel, beatLabel, errors, warnings);
      });
    } else {
      validateRawBeat(scene, sceneLabel, 'beat[0]', errors, warnings);
    }
  });

  if (canComputeTiming) {
    const normalized = normalizeEpisode(episode);
    const seenSceneIds = new Set();
    for (const scene of normalized.scenes) {
      if (seenSceneIds.has(scene.id)) {
        errors.push(`scenes.mjs: duplicate scene id "${scene.id}"`);
      }
      seenSceneIds.add(scene.id);

      const seenBeatIds = new Set();
      for (const beat of scene.beats) {
        if (seenBeatIds.has(beat.id)) {
          errors.push(`scene "${scene.id}": duplicate beat id "${beat.id}"`);
        }
        seenBeatIds.add(beat.id);
      }
    }
  }

  return canComputeTiming;
}

function verifyOutOfOrderTimeline(episode, timing, errors) {
  if (!timing || timing.totalDuration <= 0 || !Array.isArray(timing.scenes) || timing.scenes.length === 0) {
    return;
  }

  const total = timing.totalDuration;
  const sampleA = Math.min(total * 0.5, Math.max(0, total - 1e-3));
  const sampleB = 0;
  const sampleC = Math.max(0, total - Math.min(0.1, total * 0.1));

  try {
    const stateA1 = resolveTimelineState(episode, timing, sampleA);
    const stateB1 = resolveTimelineState(episode, timing, sampleB);
    const stateC1 = resolveTimelineState(episode, timing, sampleC);
    const stateA2 = resolveTimelineState(episode, timing, sampleA);
    const stateB2 = resolveTimelineState(episode, timing, sampleB);
    const stateC2 = resolveTimelineState(episode, timing, sampleC);

    if (
      !isDeepStrictEqual(stateA1, stateA2) ||
      !isDeepStrictEqual(stateB1, stateB2) ||
      !isDeepStrictEqual(stateC1, stateC2)
    ) {
      errors.push('timeline: resolveTimelineState is not pure/deterministic across out-of-order seek(t) calls');
    }
  } catch (err) {
    errors.push(`timeline: resolveTimelineState threw an error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/**
 * Stand-in 2D context so `gfx.rasterizePath` callbacks run under Node: drawing calls are
 * no-ops and the rasterized layer is blank.
 */
function createNoopScratchCtx(width = 180, height = 320) {
  const gradient = () => ({ addColorStop() {} });
  const target = {
    canvas: { width, height },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    measureText: (text) => ({ width: String(text).length * 6 }),
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  };
  return new Proxy(target, {
    get: (obj, prop) => (prop in obj ? obj[prop] : () => {}),
  });
}

/**
 * Draws every beat at several timestamps, then again in reverse order, to catch draw() crashes
 * and output that depends on anything other than `t` (Math.random(), cross-frame state).
 */
function verifySceneDrawing(meta, episode, timing, errors) {
  const normalized = normalizeEpisode(episode);
  const palette = getPalette(meta?.palette);
  const scratchCtx = createNoopScratchCtx();
  const samples = timing.scenes.flatMap((scene) =>
    scene.beats.flatMap((beat) =>
      DRAW_SAMPLE_FRACTIONS.map((f) => ({
        sceneId: scene.id,
        t: beat.start + (beat.end - beat.start) * f,
      })),
    ),
  );
  const failedScenes = new Set();

  const drawAt = ({ sceneId, t }) => {
    if (failedScenes.has(sceneId)) return null;
    try {
      const { buf, fine, callouts } = drawSceneStage({
        meta,
        episode: normalized,
        timing,
        t,
        palette,
        scratchCtx,
      });
      return { pixels: Buffer.concat([Buffer.from(buf.data), Buffer.from(fine?.data ?? [])]), callouts };
    } catch (err) {
      failedScenes.add(sceneId);
      errors.push(
        `scene "${sceneId}": draw() threw at t=${t.toFixed(2)}s: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  };

  const firstPass = samples.map(drawAt);
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const first = firstPass[i];
    const second = drawAt(samples[i]);
    if (!first || !second) continue;
    if (!first.pixels.equals(second.pixels) || !isDeepStrictEqual(first.callouts, second.callouts)) {
      failedScenes.add(samples[i].sceneId);
      errors.push(
        `scene "${samples[i].sceneId}": draw() is not deterministic at t=${samples[i].t.toFixed(2)}s (same t gave different output; avoid Math.random() and cross-frame state)`,
      );
    }
  }
}

/**
 * Validates an episode directory (`meta.json` + `scenes.mjs`) against the video16bit contract.
 *
 * @param {string} episodeDir
 * @returns {Promise<{ ok: boolean, errors: string[], warnings: string[], summary: { slug: string | null, lang: string | null, totalDuration: number, estimatedTtsDuration: number, beats: Array<object> } }>}
 */
export async function validateEpisode(episodeDir) {
  const errors = [];
  const warnings = [];
  const emptySummary = {
    slug: null,
    lang: null,
    totalDuration: 0,
    estimatedTtsDuration: 0,
    beats: [],
  };

  if (!episodeDir || typeof episodeDir !== 'string') {
    errors.push('validateEpisode requires an episodeDir path');
    return { ok: false, errors, warnings, summary: emptySummary };
  }

  const resolvedDir = path.resolve(episodeDir);
  try {
    const dirStat = await fs.stat(resolvedDir);
    if (!dirStat.isDirectory()) {
      errors.push(`Episode path is not a directory: ${resolvedDir}`);
      return { ok: false, errors, warnings, summary: emptySummary };
    }
  } catch {
    errors.push(`Episode directory does not exist: ${resolvedDir}`);
    return { ok: false, errors, warnings, summary: emptySummary };
  }

  const metaPath = path.join(resolvedDir, 'meta.json');
  const scenesPath = path.join(resolvedDir, 'scenes.mjs');

  let meta = null;
  try {
    const rawMeta = await fs.readFile(metaPath, 'utf8');
    meta = JSON.parse(rawMeta);
    validateMeta(meta, errors, warnings);
    const dirSlug = path.basename(resolvedDir);
    if (isNonEmptyString(meta?.slug) && meta.slug !== dirSlug) {
      errors.push(`meta.json: "slug" ("${meta.slug}") must match the episode directory name ("${dirSlug}")`);
    }
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      errors.push(`Missing meta.json in ${resolvedDir}`);
    } else {
      errors.push(`meta.json: failed to parse JSON (${err instanceof Error ? err.message : String(err)})`);
    }
  }

  let episode = null;
  try {
    await fs.access(scenesPath);
    importNonce += 1;
    const importUrl = `${pathToFileURL(scenesPath).href}?v=${Date.now()}-${importNonce}`;
    const scenesMod = await import(importUrl);
    episode = scenesMod.episode ?? scenesMod.default;
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      errors.push(`Missing scenes.mjs in ${resolvedDir}`);
    } else {
      errors.push(`scenes.mjs: failed to load module (${err instanceof Error ? err.message : String(err)})`);
    }
  }

  if (!isRectInsideSafeZone(DIALOGUE_BOX_TEXT_RECT, 'text')) {
    errors.push('engine: DIALOGUE_BOX_TEXT_RECT violates SAFE_ZONE_TEXT bounds');
  }

  const canComputeTiming = episode ? validateScenesStructure(episode, errors, warnings) : false;

  if (!canComputeTiming) {
    return {
      ok: false,
      errors,
      warnings,
      summary: {
        ...emptySummary,
        slug: typeof meta?.slug === 'string' ? meta.slug : null,
        lang: typeof meta?.lang === 'string' ? meta.lang : null,
      },
    };
  }

  const safeMeta = isPlainObject(meta) ? meta : { slug: path.basename(resolvedDir), lang: 'vi', fps: DEFAULT_FPS };
  const lang = typeof safeMeta.lang === 'string' && VALID_LANGS.includes(safeMeta.lang) ? safeMeta.lang : 'vi';
  const speed = isFiniteNumber(safeMeta?.tts?.speed) && safeMeta.tts.speed > 0 ? safeMeta.tts.speed : 1.0;

  const defaultTiming = computeDefaultTiming(safeMeta, episode, { estimateTts: false });
  const estimatedTiming = computeDefaultTiming(safeMeta, episode, { estimateTts: true });

  if (isPlainObject(safeMeta.thumbnail) && isNonEmptyString(safeMeta.thumbnail.scene)) {
    try {
      resolveThumbnailTime(safeMeta.thumbnail, defaultTiming);
    } catch (err) {
      errors.push(`meta.json: ${err.message}`);
    }
  }

  verifyOutOfOrderTimeline(episode, defaultTiming, errors);
  if (errors.length === 0) {
    verifySceneDrawing(safeMeta, episode, defaultTiming, errors);
  }

  if (defaultTiming.totalDuration > 60) {
    warnings.push(
      `Total duration (${defaultTiming.totalDuration.toFixed(2)}s) exceeds 60s Short guideline`,
    );
  }

  const normalized = normalizeEpisode(episode);
  const beats = [];

  for (let sIdx = 0; sIdx < normalized.scenes.length; sIdx += 1) {
    const sceneDef = normalized.scenes[sIdx];
    const sceneDefTiming = defaultTiming.scenes[sIdx];
    const sceneEstTiming = estimatedTiming.scenes[sIdx];

    for (let bIdx = 0; bIdx < sceneDef.beats.length; bIdx += 1) {
      const beatDef = sceneDef.beats[bIdx];
      const bTiming = sceneDefTiming.beats[bIdx];
      const bEstTiming = sceneEstTiming.beats[bIdx];

      const dialogue = typeof beatDef.dialogue === 'string' ? beatDef.dialogue : '';
      const spokenText = String(beatDef.ttsText ?? dialogue ?? '').trim();
      const wrapped = wrapDialogueText(dialogue, MAX_DIALOGUE_CHARS_PER_LINE);
      const estSpeech = spokenText.length > 0 ? estimateSpeechDuration(spokenText, lang, speed) : 0;

      beats.push({
        sceneId: sceneDef.id,
        beatId: beatDef.id,
        start: bTiming.start,
        end: bTiming.end,
        duration: Number((bTiming.end - bTiming.start).toFixed(3)),
        minDuration: beatDef.minDuration,
        dialogue,
        ttsText: spokenText,
        dialogueLines: wrapped.lines.length,
        estimatedSpeechDuration: Number(estSpeech.toFixed(3)),
        estimatedBeatDuration: Number((bEstTiming.end - bEstTiming.start).toFixed(3)),
        hudLabel: beatDef.hudTime?.label ?? null,
      });
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    summary: {
      slug: typeof meta?.slug === 'string' ? meta.slug : null,
      lang: typeof meta?.lang === 'string' ? meta.lang : null,
      totalDuration: defaultTiming.totalDuration,
      estimatedTtsDuration: estimatedTiming.totalDuration,
      beats,
    },
  };
}

/**
 * Formats a human-readable validation report with a beat-by-beat table including
 * ttsText and estimated speech duration.
 *
 * @param {Awaited<ReturnType<typeof validateEpisode>>} result
 * @returns {string}
 */
export function formatValidationReport(result) {
  const { ok, errors, warnings, summary } = result;
  const lines = [];

  lines.push(`Validation: ${ok ? 'VALID' : 'INVALID'}`);
  if (summary.slug) {
    lines.push(`Episode: ${summary.slug} (lang=${summary.lang ?? 'unknown'})`);
  }
  lines.push(
    `Duration: ${summary.totalDuration.toFixed(2)}s (no-TTS) | Estimated TTS duration: ${summary.estimatedTtsDuration.toFixed(2)}s`,
  );
  lines.push(
    `Safe Zone (1080x1920): left>=${SAFE_ZONE.left}, top>=${SAFE_ZONE.top}, right<=${SAFE_ZONE.right}, bottom<=${SAFE_ZONE.bottom} (text 360x640: ${SAFE_ZONE_TEXT.left},${SAFE_ZONE_TEXT.top}..${SAFE_ZONE_TEXT.right},${SAFE_ZONE_TEXT.bottom})`,
  );

  if (summary.beats.length > 0) {
    lines.push('');
    lines.push(
      'Scene / Beat                 | HUD          | Dur   | EstTTS | Lines | ttsText / Dialogue',
    );
    lines.push(
      '-----------------------------+--------------+-------+--------+-------+----------------------------------------',
    );
    for (const beat of summary.beats) {
      const key = `${beat.sceneId}/${beat.beatId}`.slice(0, 28).padEnd(28, ' ');
      const hud = String(beat.hudLabel ?? '-').slice(0, 12).padEnd(12, ' ');
      const dur = beat.duration.toFixed(2).padStart(5, ' ');
      const est = `${beat.estimatedSpeechDuration.toFixed(2)}s`.padStart(6, ' ');
      const lineCol = `${beat.dialogueLines}/${MAX_DIALOGUE_LINES}`.padStart(5, ' ');
      const textPreview = (beat.ttsText || beat.dialogue || '(no dialogue)')
        .replace(/\s+/g, ' ')
        .trim();
      lines.push(`${key} | ${hud} | ${dur} | ${est} | ${lineCol} | ${textPreview}`);
    }
  }

  if (warnings.length > 0) {
    lines.push('');
    lines.push(`Warnings (${warnings.length}):`);
    for (const w of warnings) {
      lines.push(`  - [WARN] ${w}`);
    }
  }

  if (errors.length > 0) {
    lines.push('');
    lines.push(`Errors (${errors.length}):`);
    for (const e of errors) {
      lines.push(`  - [ERROR] ${e}`);
    }
  }

  return lines.join('\n');
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const episodeDir = process.argv[2];
  if (!episodeDir) {
    process.stderr.write('Usage: node renderer/validate-episode.mjs <episodeDir>\n');
    process.exitCode = 1;
  } else {
    try {
      const result = await validateEpisode(episodeDir);
      const report = formatValidationReport(result);
      if (result.ok) {
        process.stdout.write(`${report}\n`);
      } else {
        process.stderr.write(`${report}\n`);
        process.exitCode = 1;
      }
    } catch (err) {
      process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    }
  }
}
