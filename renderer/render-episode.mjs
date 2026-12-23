#!/usr/bin/env node
/**
 * CI End-to-End episode render orchestrator for `video16bit`.
 *
 * Pipeline:
 *   1. Load `meta.json`, apply `--tts`/`--lang`/`--voice` overrides, and validate episode contract.
 *   2. Run `audio/tts.py` (when effective `tts.enabled === true`) or `computeDefaultTiming` -> `<outDir>/<slug>-timing.json`.
 *   3. Run `audio/synth16bit.mjs` -> `<tmpDir>/soundtrack.m4a`.
 *   4. Start ephemeral 127.0.0.1 HTTP server serving repo + mapped episode files + `/__timing.json` inside `try/finally`.
 *   5. Run CI-isolated `seek2mp4` -> `<tmpDir>/video-only.mp4`.
 *   6. Mux video + soundtrack via FFmpeg (`-c:v copy -c:a copy -movflags +faststart`) -> `<outDir>/<slug>.mp4`.
 *   7. Extract `<outDir>/<slug>-thumb.png` at ~25% of `totalDuration`.
 *   8. Verify output via `verifyMp4File` and fail loudly if `!ok`.
 *
 * Usage:
 *   node renderer/render-episode.mjs <episodeDir> --out-dir <dir> [--tts on|off] [--lang vi|en] [--voice <name>] [--kokoro-cache <dir>] [--python-bin <path>]
 */

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  DEFAULT_FPS,
  OUTPUT_HEIGHT,
  OUTPUT_WIDTH,
} from '../engine/core/constants.mjs';
import {
  computeDefaultTiming,
  exportBeatsForTts,
} from '../engine/core/timeline.mjs';
import { startStaticServer } from './http-server.mjs';
import { hashEpisodeSource } from './source-hash.mjs';
import { validateEpisode } from './validate-episode.mjs';
import { verifyMp4File } from './verify-mp4.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DEFAULT_VI_VOICE = 'Hải Đăng';
export const DEFAULT_EN_VOICE = 'af_heart';

const VALID_LANGS = Object.freeze(['vi', 'en']);
const SLUG_RE = /^[a-zA-Z0-9_-]+$/;
const MAX_OUTPUT_TAIL_BYTES = 16 * 1024;

let importNonce = 0;

function normalizeLangOverride(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') {
    throw new Error(`Invalid --lang override (${JSON.stringify(raw)}); expected "vi" or "en"`);
  }
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (!VALID_LANGS.includes(trimmed)) {
    throw new Error(`Invalid --lang override "${raw}"; expected "vi" or "en"`);
  }
  return trimmed;
}

function normalizeTtsOverride(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') {
    throw new Error(`Invalid --tts override (${JSON.stringify(raw)}); expected "on" or "off"`);
  }
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'auto') return null;
  if (trimmed === 'on' || trimmed === 'true' || trimmed === '1') return true;
  if (trimmed === 'off' || trimmed === 'false' || trimmed === '0') return false;
  throw new Error(`Invalid --tts override "${raw}"; expected "on" or "off"`);
}

function normalizeVoiceOverride(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') {
    throw new Error(`Invalid --voice override (${JSON.stringify(raw)}); expected a non-empty string`);
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function defaultVoiceForLang(lang) {
  return lang === 'en' ? DEFAULT_EN_VOICE : DEFAULT_VI_VOICE;
}

/**
 * Applies optional `--tts`, `--lang`, and `--voice` overrides without mutating `meta`.
 * If `lang` changes without an explicit `--voice`, resets the voice to the target
 * language's default (`Hải Đăng` for `vi`, `af_heart` for `en`) so a VI voice name is
 * never passed to Kokoro-82M or vice versa.
 *
 * @param {object} meta
 * @param {{ ttsOverride?: string | boolean | null, langOverride?: string | null, voiceOverride?: string | null }} [overrides]
 * @returns {object}
 */
export function applyMetaOverrides(
  meta,
  { ttsOverride = null, langOverride = null, voiceOverride = null } = {},
) {
  if (!meta || typeof meta !== 'object') {
    throw new TypeError('applyMetaOverrides requires a meta object');
  }

  const nextLang = normalizeLangOverride(langOverride);
  const nextTtsEnabled = normalizeTtsOverride(ttsOverride);
  const nextVoice = normalizeVoiceOverride(voiceOverride);

  const prevLang =
    typeof meta.lang === 'string' && VALID_LANGS.includes(meta.lang.trim().toLowerCase())
      ? meta.lang.trim().toLowerCase()
      : 'vi';
  const effectiveLang = nextLang ?? prevLang;
  const langChanged = nextLang !== null && nextLang !== prevLang;

  const baseTts = meta.tts && typeof meta.tts === 'object' ? meta.tts : {};
  const effectiveTtsEnabled =
    nextTtsEnabled !== null ? nextTtsEnabled : Boolean(baseTts.enabled);

  let effectiveVoice;
  if (nextVoice !== null) {
    effectiveVoice = nextVoice;
  } else if (langChanged) {
    effectiveVoice = defaultVoiceForLang(effectiveLang);
  } else if (typeof baseTts.voice === 'string' && baseTts.voice.trim().length > 0) {
    effectiveVoice = baseTts.voice;
  } else {
    effectiveVoice = defaultVoiceForLang(effectiveLang);
  }

  const effectiveSpeed =
    typeof baseTts.speed === 'number' && Number.isFinite(baseTts.speed) && baseTts.speed > 0
      ? baseTts.speed
      : 1.0;

  return {
    ...meta,
    lang: effectiveLang,
    tts: {
      ...baseTts,
      enabled: effectiveTtsEnabled,
      voice: effectiveVoice,
      speed: effectiveSpeed,
      refAudio: (langChanged || nextVoice !== null) ? null : (baseTts.refAudio ?? null),
    },
  };
}

/**
 * Purely builds the exact render commands, entry URL, and file paths for an episode render.
 *
 * @param {{
 *   episodeDir: string,
 *   outDir: string,
 *   meta: object,
 *   port: number,
 *   totalDuration: number,
 *   ciDepsDir?: string | null,
 *   tmpDir?: string | null,
 *   kokoroCacheDir?: string | null,
 *   pythonBin?: string | null,
 *   rootDir?: string,
 *   env?: Record<string, string | undefined>,
 * }} options
 */
export function buildRenderPlan({
  episodeDir,
  outDir,
  meta,
  port,
  totalDuration,
  ciDepsDir = null,
  tmpDir = null,
  kokoroCacheDir = null,
  pythonBin = null,
  rootDir = REPO_ROOT,
  env = process.env,
} = {}) {
  if (!episodeDir || typeof episodeDir !== 'string') {
    throw new TypeError('buildRenderPlan requires an episodeDir path');
  }
  if (!outDir || typeof outDir !== 'string') {
    throw new TypeError('buildRenderPlan requires an outDir path');
  }

  const resolvedRootDir = path.resolve(rootDir);
  const resolvedEpisodeDir = path.resolve(episodeDir);
  const resolvedOutDir = path.resolve(outDir);
  const resolvedCiDepsDir = path.resolve(
    ciDepsDir || path.join(resolvedRootDir, 'renderer', 'ci-deps'),
  );
  const resolvedTmpDir = path.resolve(tmpDir || path.join(resolvedOutDir, '.tmp-render'));

  const rawSlug =
    typeof meta?.slug === 'string' && meta.slug.trim().length > 0
      ? meta.slug.trim()
      : path.basename(resolvedEpisodeDir);
  const slug = SLUG_RE.test(rawSlug) ? rawSlug : path.basename(resolvedEpisodeDir);

  const fps =
    typeof meta?.fps === 'number' && Number.isFinite(meta.fps) && meta.fps > 0
      ? meta.fps
      : DEFAULT_FPS;
  const ttsEnabled = Boolean(meta?.tts?.enabled);

  const beatsJsonPath = path.join(resolvedTmpDir, 'beats.json');
  const effectiveMetaPath = path.join(resolvedTmpDir, 'meta-effective.json');
  const ttsDir = path.join(resolvedTmpDir, 'tts');
  const soundtrackPath = path.join(resolvedTmpDir, 'soundtrack.m4a');
  const videoOnlyPath = path.join(resolvedTmpDir, 'video-only.mp4');

  const timingPath = path.join(resolvedOutDir, `${slug}-timing.json`);
  const mp4Path = path.join(resolvedOutDir, `${slug}.mp4`);
  const thumbPath = path.join(resolvedOutDir, `${slug}-thumb.png`);

  // Clean entry URL: never duplicate `&render=1` here because seek2mp4 appends `--query render=1`.
  const entryUrl = `http://127.0.0.1:${port}/engine/player.html?episode=${encodeURIComponent(slug)}&timing=/__timing.json`;

  const seek2mp4Bin = path.join(resolvedCiDepsDir, 'node_modules', '.bin', 'seek2mp4');
  const seek2mp4Args = [
    'render',
    entryUrl,
    '-o',
    videoOnlyPath,
    '--width',
    String(OUTPUT_WIDTH),
    '--height',
    String(OUTPUT_HEIGHT),
    '--fps',
    String(fps),
    '--duration',
    String(totalDuration),
    '--query',
    'render=1',
    '--seek',
    'custom',
  ];

  const resolvedPythonBin =
    (typeof pythonBin === 'string' && pythonBin.trim()) ||
    (typeof env?.PYTHON_BIN === 'string' && env.PYTHON_BIN.trim()) ||
    'python3';

  let ttsCmd = null;
  if (ttsEnabled) {
    const ttsArgs = [
      path.join(resolvedRootDir, 'audio', 'tts.py'),
      '--episode-json',
      beatsJsonPath,
      '--meta',
      effectiveMetaPath,
      '--out-dir',
      ttsDir,
      '--timing-out',
      timingPath,
    ];
    if (kokoroCacheDir && String(kokoroCacheDir).trim().length > 0) {
      ttsArgs.push('--kokoro-cache', path.resolve(String(kokoroCacheDir).trim()));
    }
    ttsCmd = {
      bin: resolvedPythonBin,
      args: ttsArgs,
    };
  }

  const synthArgs = [
    path.join(resolvedRootDir, 'audio', 'synth16bit.mjs'),
    '--episode',
    resolvedEpisodeDir,
    '--timing',
    timingPath,
    '--out',
    soundtrackPath,
  ];
  if (ttsEnabled) {
    synthArgs.push('--tts-dir', ttsDir);
  }
  const synthCmd = {
    bin: process.execPath,
    args: synthArgs,
  };

  const muxCmd = {
    bin: 'ffmpeg',
    args: [
      '-y',
      '-i',
      videoOnlyPath,
      '-i',
      soundtrackPath,
      '-c:v',
      'copy',
      '-c:a',
      'copy',
      '-movflags',
      '+faststart',
      mp4Path,
    ],
  };

  const safeDur =
    typeof totalDuration === 'number' && Number.isFinite(totalDuration) && totalDuration > 0
      ? totalDuration
      : 0;
  const thumbTimestamp =
    safeDur > 0
      ? Number(Math.max(0, Math.min(safeDur * 0.25, Math.max(0, safeDur - 0.05))).toFixed(3))
      : 0;

  const thumbCmd = {
    bin: 'ffmpeg',
    args: [
      '-y',
      '-ss',
      String(thumbTimestamp),
      '-i',
      mp4Path,
      '-frames:v',
      '1',
      thumbPath,
    ],
  };

  return {
    slug,
    episodeDir: resolvedEpisodeDir,
    outDir: resolvedOutDir,
    tmpDir: resolvedTmpDir,
    ciDepsDir: resolvedCiDepsDir,
    port,
    fps,
    totalDuration,
    ttsEnabled,
    entryUrl,
    thumbTimestamp,
    paths: {
      beatsJsonPath,
      effectiveMetaPath,
      ttsDir,
      timingPath,
      soundtrackPath,
      videoOnlyPath,
      mp4Path,
      thumbPath,
    },
    seek2mp4Bin,
    seek2mp4Args,
    seek2mp4Cmd: {
      bin: seek2mp4Bin,
      args: seek2mp4Args,
    },
    ttsCmd,
    synthCmd,
    muxCmd,
    thumbCmd,
  };
}

function appendBounded(current, chunk) {
  const next = current + chunk;
  if (next.length <= MAX_OUTPUT_TAIL_BYTES) return next;
  return next.slice(next.length - MAX_OUTPUT_TAIL_BYTES);
}

function runSubprocess({ label, bin, args, cwd, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdoutTail = '';
    let stderrTail = '';

    child.stdout?.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      stdoutTail = appendBounded(stdoutTail, text);
      process.stderr.write(text);
    });

    child.stderr?.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      stderrTail = appendBounded(stderrTail, text);
      process.stderr.write(text);
    });

    child.once('error', (err) => {
      const hint =
        label === 'seek2mp4' && err?.code === 'ENOENT'
          ? ' (run `npm ci --prefix renderer/ci-deps` to install CI renderer dependencies)'
          : '';
      reject(
        new Error(
          `[${label}] Failed to spawn "${bin}": ${err instanceof Error ? err.message : String(err)}${hint}`,
        ),
      );
    });

    child.once('close', (code, signal) => {
      if (code === 0) {
        resolve({ stdoutTail, stderrTail });
        return;
      }
      const status = signal ? `signal=${signal}` : `exitCode=${code}`;
      const detail = (stderrTail || stdoutTail).trim();
      reject(
        new Error(
          `[${label}] Command "${bin}" failed (${status})${detail ? `:\n${detail}` : ''}`,
        ),
      );
    });
  });
}

async function collectEpisodeExtraFiles(episodeDir, slug) {
  const extraFiles = {};
  const resolvedRoot = path.resolve(episodeDir);

  async function walk(currentDir, relPrefix) {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') {
        continue;
      }
      const absPath = path.join(currentDir, entry.name);
      const relPosix = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(absPath, relPosix);
      } else if (entry.isFile()) {
        extraFiles[`/episodes/${slug}/${relPosix}`] = { filePath: absPath };
      }
    }
  }

  await walk(resolvedRoot, '');
  return extraFiles;
}

async function loadEpisodeScenes(episodeDir) {
  const scenesPath = path.join(path.resolve(episodeDir), 'scenes.mjs');
  importNonce += 1;
  const scenesMod = await import(`${pathToFileURL(scenesPath).href}?v=${Date.now()}-${importNonce}`);
  const episode = scenesMod.episode ?? scenesMod.default;
  if (!episode || !Array.isArray(episode.scenes)) {
    throw new Error(`scenes.mjs in ${episodeDir} must export an episode object with scenes[]`);
  }
  return episode;
}

/**
 * Orchestrates the full CI E2E render pipeline for a single episode.
 *
 * @param {{
 *   episodeDir: string,
 *   outDir: string,
 *   ttsOverride?: string | boolean | null,
 *   langOverride?: string | null,
 *   voiceOverride?: string | null,
 *   kokoroCacheDir?: string | null,
 *   pythonBin?: string | null,
 *   ciDepsDir?: string | null,
 *   rootDir?: string,
 *   env?: Record<string, string | undefined>,
 *   execCmd?: (cmd: { label: string, bin: string, args: string[], cwd: string, env: Record<string, string | undefined> }) => Promise<any>,
 *   verifyFn?: (args: { mp4Path: string, timingPath: string }) => Promise<{ ok: boolean, errors: string[] }>,
 * }} options
 * @returns {Promise<{ mp4Path: string, thumbPath: string, timingPath: string }>}
 */
export async function renderEpisode({
  episodeDir,
  outDir,
  ttsOverride = null,
  langOverride = null,
  voiceOverride = null,
  kokoroCacheDir = null,
  pythonBin = null,
  ciDepsDir = null,
  rootDir = REPO_ROOT,
  env = process.env,
  execCmd = runSubprocess,
  verifyFn = verifyMp4File,
} = {}) {
  if (!episodeDir || typeof episodeDir !== 'string') {
    throw new TypeError('renderEpisode requires an episodeDir path');
  }
  if (!outDir || typeof outDir !== 'string') {
    throw new TypeError('renderEpisode requires an outDir path');
  }

  // Validate override flag values up front before doing I/O.
  normalizeLangOverride(langOverride);
  normalizeTtsOverride(ttsOverride);
  normalizeVoiceOverride(voiceOverride);

  const resolvedRootDir = path.resolve(rootDir);
  const resolvedEpisodeDir = path.resolve(episodeDir);
  const resolvedOutDir = path.resolve(outDir);

  // Step 1: Validate episode contract, load meta + scenes, apply CLI overrides.
  const validation = await validateEpisode(resolvedEpisodeDir);
  if (!validation.ok) {
    throw new Error(
      `Episode validation failed for ${resolvedEpisodeDir}:\n${validation.errors.map((e) => `  - ${e}`).join('\n')}`,
    );
  }

  const rawMeta = JSON.parse(
    await fs.readFile(path.join(resolvedEpisodeDir, 'meta.json'), 'utf8'),
  );
  const effectiveMeta = applyMetaOverrides(rawMeta, {
    ttsOverride,
    langOverride,
    voiceOverride,
  });
  const episode = await loadEpisodeScenes(resolvedEpisodeDir);

  await fs.mkdir(resolvedOutDir, { recursive: true });
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-render-'));

  try {
    const prePlan = buildRenderPlan({
      episodeDir: resolvedEpisodeDir,
      outDir: resolvedOutDir,
      meta: effectiveMeta,
      port: 0,
      totalDuration: 0,
      ciDepsDir,
      tmpDir,
      kokoroCacheDir,
      pythonBin,
      rootDir: resolvedRootDir,
      env,
    });

    const effectiveMetaJson = `${JSON.stringify(effectiveMeta, null, 2)}\n`;
    await fs.writeFile(prePlan.paths.effectiveMetaPath, effectiveMetaJson, 'utf8');

    // Step 2: Produce authoritative timing.json (via audio/tts.py or computeDefaultTiming).
    let timing;
    if (prePlan.ttsEnabled && prePlan.ttsCmd) {
      const beatsSpec = exportBeatsForTts(effectiveMeta, episode);
      await fs.writeFile(
        prePlan.paths.beatsJsonPath,
        `${JSON.stringify(beatsSpec, null, 2)}\n`,
        'utf8',
      );
      await execCmd({
        label: 'tts',
        bin: prePlan.ttsCmd.bin,
        args: prePlan.ttsCmd.args,
        cwd: resolvedRootDir,
        env,
      });
      timing = JSON.parse(await fs.readFile(prePlan.paths.timingPath, 'utf8'));
    } else {
      timing = computeDefaultTiming(effectiveMeta, episode, { estimateTts: false });
    }

    // Record what was actually rendered so the site builder can label it and detect stale timing.
    timing = {
      ...timing,
      ttsVoice: prePlan.ttsEnabled ? effectiveMeta.tts.voice : null,
      sourceHash: await hashEpisodeSource(resolvedEpisodeDir),
    };
    const timingJsonText = `${JSON.stringify(timing, null, 2)}\n`;
    await fs.writeFile(prePlan.paths.timingPath, timingJsonText, 'utf8');

    const totalDuration = Number(timing?.totalDuration);
    if (!Number.isFinite(totalDuration) || totalDuration <= 0) {
      throw new Error(
        `Invalid timing.totalDuration (${JSON.stringify(timing?.totalDuration)}) in ${prePlan.paths.timingPath}`,
      );
    }

    // Step 3: Synthesize 16-bit chiptune bed, SFX, and FFmpeg-ducked soundtrack.m4a.
    await execCmd({
      label: 'synth',
      bin: prePlan.synthCmd.bin,
      args: prePlan.synthCmd.args,
      cwd: resolvedRootDir,
      env,
    });

    // Step 4 & 5: Serve player + mapped episode files + /__timing.json over ephemeral HTTP and render video-only.mp4.
    const extraFiles = await collectEpisodeExtraFiles(resolvedEpisodeDir, prePlan.slug);
    extraFiles[`/episodes/${prePlan.slug}/meta.json`] = {
      content: effectiveMetaJson,
      contentType: 'application/json; charset=utf-8',
    };
    extraFiles['/__timing.json'] = {
      content: timingJsonText,
      contentType: 'application/json; charset=utf-8',
    };

    let finalPlan;
    const server = await startStaticServer({ rootDir: resolvedRootDir, extraFiles });
    try {
      finalPlan = buildRenderPlan({
        episodeDir: resolvedEpisodeDir,
        outDir: resolvedOutDir,
        meta: effectiveMeta,
        port: server.port,
        totalDuration,
        ciDepsDir,
        tmpDir,
        kokoroCacheDir,
        pythonBin,
        rootDir: resolvedRootDir,
        env,
      });

      await execCmd({
        label: 'seek2mp4',
        bin: finalPlan.seek2mp4Cmd.bin,
        args: finalPlan.seek2mp4Cmd.args,
        cwd: resolvedRootDir,
        env,
      });
    } finally {
      await server.close();
    }

    // Step 6: Mux video-only.mp4 + soundtrack.m4a into final faststart MP4.
    await execCmd({
      label: 'mux',
      bin: finalPlan.muxCmd.bin,
      args: finalPlan.muxCmd.args,
      cwd: resolvedRootDir,
      env,
    });

    // Step 7: Extract thumbnail PNG at ~25% of totalDuration.
    await execCmd({
      label: 'thumb',
      bin: finalPlan.thumbCmd.bin,
      args: finalPlan.thumbCmd.args,
      cwd: resolvedRootDir,
      env,
    });

    // Step 8: Post-render ffprobe + volumedetect gate.
    const verification = await verifyFn({
      mp4Path: finalPlan.paths.mp4Path,
      timingPath: finalPlan.paths.timingPath,
    });
    if (!verification?.ok) {
      const reasons = Array.isArray(verification?.errors) ? verification.errors : ['Unknown verification failure'];
      throw new Error(
        `MP4 verification failed for ${finalPlan.paths.mp4Path}:\n${reasons.map((r) => `  - ${r}`).join('\n')}`,
      );
    }

    return {
      mp4Path: finalPlan.paths.mp4Path,
      thumbPath: finalPlan.paths.thumbPath,
      timingPath: finalPlan.paths.timingPath,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Parses CLI arguments for `renderer/render-episode.mjs`.
 *
 * @param {string[]} argv
 */
export function parseRenderCliArgs(argv) {
  let episodeDir = null;
  let outDir = null;
  let ttsOverride = null;
  let langOverride = null;
  let voiceOverride = null;
  let kokoroCacheDir = null;
  let pythonBin = null;

  function readFlagValue(flag, idx, { allowEmpty = false } = {}) {
    const raw = argv[idx];
    const eqIdx = raw.indexOf('=');
    if (eqIdx !== -1) {
      const val = raw.slice(eqIdx + 1);
      if (!allowEmpty && val.trim().length === 0) {
        throw new Error(`${flag} requires a value`);
      }
      return { value: val.trim().length > 0 ? val : null, consumed: 0 };
    }
    const next = argv[idx + 1];
    if (next === undefined || next.startsWith('--')) {
      throw new Error(`${flag} requires a value`);
    }
    if (!allowEmpty && next.trim().length === 0) {
      throw new Error(`${flag} requires a non-empty value`);
    }
    return { value: next.trim().length > 0 ? next : null, consumed: 1 };
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out-dir' || arg.startsWith('--out-dir=')) {
      const { value, consumed } = readFlagValue('--out-dir', i, { allowEmpty: false });
      outDir = value;
      i += consumed;
    } else if (arg === '--tts' || arg.startsWith('--tts=')) {
      const { value, consumed } = readFlagValue('--tts', i, { allowEmpty: true });
      if (value !== null) normalizeTtsOverride(value);
      ttsOverride = value;
      i += consumed;
    } else if (arg === '--lang' || arg.startsWith('--lang=')) {
      const { value, consumed } = readFlagValue('--lang', i, { allowEmpty: true });
      if (value !== null) normalizeLangOverride(value);
      langOverride = value;
      i += consumed;
    } else if (arg === '--voice' || arg.startsWith('--voice=')) {
      const { value, consumed } = readFlagValue('--voice', i, { allowEmpty: true });
      voiceOverride = value;
      i += consumed;
    } else if (arg === '--kokoro-cache' || arg.startsWith('--kokoro-cache=')) {
      const { value, consumed } = readFlagValue('--kokoro-cache', i, { allowEmpty: true });
      kokoroCacheDir = value;
      i += consumed;
    } else if (arg === '--python-bin' || arg.startsWith('--python-bin=')) {
      const { value, consumed } = readFlagValue('--python-bin', i, { allowEmpty: true });
      pythonBin = value;
      i += consumed;
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!episodeDir) {
      episodeDir = arg;
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  if (!episodeDir) {
    throw new Error(
      'Usage: node renderer/render-episode.mjs <episodeDir> --out-dir <dir> [--tts on|off] [--lang vi|en] [--voice <name>] [--kokoro-cache <dir>] [--python-bin <path>]',
    );
  }
  if (!outDir) {
    throw new Error('Missing required --out-dir <dir> option');
  }

  return {
    episodeDir,
    outDir,
    ttsOverride,
    langOverride,
    voiceOverride,
    kokoroCacheDir,
    pythonBin,
  };
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const opts = parseRenderCliArgs(process.argv.slice(2));
    const result = await renderEpisode(opts);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}
