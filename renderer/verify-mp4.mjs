#!/usr/bin/env node
/**
 * Post-render MP4 quality verifier using `ffprobe` and `ffmpeg -af volumedetect`.
 * Blocks malformed, wrong-resolution, wrong-FPS, duration-drifted, tiny, or silent MP4s
 * before GitHub Release publication.
 * Pure Node.js ESM (zero external npm dependencies).
 *
 * Usage:
 *   node renderer/verify-mp4.mjs <mp4> --timing <timing.json>
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import {
  DEFAULT_FPS,
  OUTPUT_HEIGHT,
  OUTPUT_WIDTH,
} from '../engine/core/constants.mjs';

const execFileAsync = promisify(execFile);

export const MIN_FILE_SIZE_BYTES = 100 * 1024;
export const MIN_MEAN_VOLUME_DB = -60;
export const MAX_DURATION_DRIFT_SEC = 0.25;
export const FPS_TOLERANCE = 0.25;
export const EXPECTED_AUDIO_SAMPLE_RATE = 48000;

const DURATION_EPSILON = 1e-9;
const MEAN_VOLUME_RE = /mean_volume:\s*(-inf|[-+]?\d+(?:\.\d+)?)\s*dB/i;
const MAX_VOLUME_RE = /max_volume:\s*(-inf|[-+]?\d+(?:\.\d+)?)\s*dB/i;

function parseVolumeValue(match) {
  if (!match) return null;
  const raw = match[1].trim().toLowerCase();
  if (raw === '-inf') return -Infinity;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return parsed === 0 ? 0 : parsed;
}

/**
 * Extracts `mean_volume` and `max_volume` (in dB) from FFmpeg `volumedetect` stderr output.
 *
 * @param {string | Buffer | null | undefined} stderr
 * @returns {{ meanVolumeDb: number | null, maxVolumeDb: number | null }}
 */
export function parseVolumeDetect(stderr) {
  let text = '';
  if (typeof stderr === 'string') {
    text = stderr;
  } else if (Buffer.isBuffer(stderr)) {
    text = stderr.toString('utf8');
  } else if (stderr instanceof Uint8Array) {
    text = Buffer.from(stderr).toString('utf8');
  }

  if (!text) {
    return { meanVolumeDb: null, maxVolumeDb: null };
  }

  return {
    meanVolumeDb: parseVolumeValue(MEAN_VOLUME_RE.exec(text)),
    maxVolumeDb: parseVolumeValue(MAX_VOLUME_RE.exec(text)),
  };
}

/**
 * Parses an ffprobe rational or numeric frame rate string (e.g. "30/1", "30000/1001", 30).
 * Returns null for missing, invalid, or "0/0" values.
 *
 * @param {string | number | null | undefined} rawRate
 * @returns {number | null}
 */
export function parseFrameRate(rawRate) {
  if (typeof rawRate === 'number') {
    return Number.isFinite(rawRate) && rawRate > 0 ? rawRate : null;
  }
  if (typeof rawRate !== 'string') {
    return null;
  }
  const trimmed = rawRate.trim();
  if (!trimmed) return null;

  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length !== 2) return null;
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || num <= 0 || den <= 0) {
      return null;
    }
    return num / den;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parsePositiveNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Pure validator over `ffprobe` JSON, file size, `volumedetect` mean dB, and expected timing.
 *
 * @param {{
 *   probeJson: object,
 *   fileSizeBytes: number,
 *   meanVolumeDb: number | null,
 *   expectedDuration: number,
 *   expectedFps?: number,
 *   expectedWidth?: number,
 *   expectedHeight?: number,
 * }} params
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function evaluateMp4Probe({
  probeJson,
  fileSizeBytes,
  meanVolumeDb,
  expectedDuration,
  expectedFps = DEFAULT_FPS,
  expectedWidth = OUTPUT_WIDTH,
  expectedHeight = OUTPUT_HEIGHT,
} = {}) {
  const errors = [];

  if (
    typeof fileSizeBytes !== 'number' ||
    !Number.isFinite(fileSizeBytes) ||
    fileSizeBytes <= MIN_FILE_SIZE_BYTES
  ) {
    errors.push(
      `File size ${fileSizeBytes} bytes is <= minimum ${MIN_FILE_SIZE_BYTES} bytes (100 KB)`,
    );
  }

  if (!probeJson || typeof probeJson !== 'object') {
    errors.push('Invalid ffprobe JSON payload (expected object with streams and format)');
    return { ok: false, errors };
  }

  const streams = Array.isArray(probeJson.streams) ? probeJson.streams : [];
  const format =
    probeJson.format && typeof probeJson.format === 'object' ? probeJson.format : null;

  const videoStream =
    streams.find((s) => s?.codec_type === 'video' && !s?.disposition?.attached_pic) ??
    streams.find((s) => s?.codec_type === 'video') ??
    null;
  const audioStream = streams.find((s) => s?.codec_type === 'audio') ?? null;

  if (!videoStream) {
    errors.push('Missing video stream');
  } else {
    const vCodec = String(videoStream.codec_name ?? '').toLowerCase();
    if (vCodec !== 'h264') {
      errors.push(
        `Invalid video codec ${JSON.stringify(videoStream.codec_name ?? null)} (expected "h264")`,
      );
    }

    const width = Number(videoStream.width);
    const height = Number(videoStream.height);
    if (width !== expectedWidth || height !== expectedHeight) {
      errors.push(
        `Invalid video resolution ${videoStream.width ?? 'unknown'}x${videoStream.height ?? 'unknown'} (expected ${expectedWidth}x${expectedHeight})`,
      );
    }

    const actualFps =
      parseFrameRate(videoStream.avg_frame_rate) ?? parseFrameRate(videoStream.r_frame_rate);
    if (actualFps === null) {
      errors.push(
        `Unreadable video frame rate (avg_frame_rate=${JSON.stringify(videoStream.avg_frame_rate)}, r_frame_rate=${JSON.stringify(videoStream.r_frame_rate)})`,
      );
    } else if (Math.abs(actualFps - expectedFps) > FPS_TOLERANCE + DURATION_EPSILON) {
      errors.push(
        `Invalid video FPS ${Number(actualFps.toFixed(3))} (expected ${expectedFps} ±${FPS_TOLERANCE})`,
      );
    }
  }

  if (!audioStream) {
    errors.push('Missing audio stream');
  } else {
    const aCodec = String(audioStream.codec_name ?? '').toLowerCase();
    if (aCodec !== 'aac') {
      errors.push(
        `Invalid audio codec ${JSON.stringify(audioStream.codec_name ?? null)} (expected "aac")`,
      );
    }

    const sampleRate = parsePositiveNumber(audioStream.sample_rate);
    if (sampleRate !== EXPECTED_AUDIO_SAMPLE_RATE) {
      errors.push(
        `Invalid audio sample rate ${JSON.stringify(audioStream.sample_rate ?? null)} Hz (expected ${EXPECTED_AUDIO_SAMPLE_RATE} Hz)`,
      );
    }
  }

  if (meanVolumeDb === null || meanVolumeDb === undefined) {
    if (audioStream) {
      errors.push('Could not determine audio mean_volume from ffmpeg volumedetect');
    }
  } else if (typeof meanVolumeDb !== 'number' || Number.isNaN(meanVolumeDb)) {
    errors.push(`Invalid meanVolumeDb value: ${JSON.stringify(meanVolumeDb)}`);
  } else if (meanVolumeDb <= MIN_MEAN_VOLUME_DB) {
    errors.push(
      `Silent audio detected: mean_volume ${meanVolumeDb} dB <= ${MIN_MEAN_VOLUME_DB} dB threshold`,
    );
  }

  const formatDuration = parsePositiveNumber(format?.duration);
  const videoDuration = parsePositiveNumber(videoStream?.duration);
  const audioDuration = parsePositiveNumber(audioStream?.duration);
  const actualDuration = formatDuration ?? videoDuration;

  if (
    typeof expectedDuration !== 'number' ||
    !Number.isFinite(expectedDuration) ||
    expectedDuration <= 0
  ) {
    errors.push(`Invalid expectedDuration: ${JSON.stringify(expectedDuration)}`);
  } else {
    if (actualDuration === null) {
      errors.push('Missing or invalid MP4 duration in ffprobe output');
    } else {
      const drift = Math.abs(actualDuration - expectedDuration);
      if (drift > MAX_DURATION_DRIFT_SEC + DURATION_EPSILON) {
        errors.push(
          `Duration drift ${drift.toFixed(3)}s exceeds ±${MAX_DURATION_DRIFT_SEC}s tolerance (actual=${actualDuration.toFixed(3)}s, expected=${expectedDuration.toFixed(3)}s)`,
        );
      }
    }

    if (videoDuration !== null) {
      const videoDrift = Math.abs(videoDuration - expectedDuration);
      if (videoDrift > MAX_DURATION_DRIFT_SEC + DURATION_EPSILON) {
        errors.push(
          `Video stream duration ${videoDuration.toFixed(3)}s drifts ${videoDrift.toFixed(3)}s from expected ${expectedDuration.toFixed(3)}s (±${MAX_DURATION_DRIFT_SEC}s tolerance)`,
        );
      }
    }

    if (audioDuration !== null) {
      const audioDrift = Math.abs(audioDuration - expectedDuration);
      if (audioDrift > MAX_DURATION_DRIFT_SEC + DURATION_EPSILON) {
        errors.push(
          `Audio stream duration ${audioDuration.toFixed(3)}s drifts ${audioDrift.toFixed(3)}s from expected ${expectedDuration.toFixed(3)}s (±${MAX_DURATION_DRIFT_SEC}s tolerance)`,
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

/**
 * Runs `ffprobe` and `ffmpeg -af volumedetect` against an MP4 file on disk and validates it
 * against `timing.json`.
 *
 * @param {{
 *   mp4Path: string,
 *   timingPath?: string | null,
 *   expectedDuration?: number,
 *   expectedFps?: number,
 *   ffprobeBin?: string,
 *   ffmpegBin?: string,
 * }} options
 * @returns {Promise<{ ok: boolean, errors: string[] }>}
 */
export async function verifyMp4File({
  mp4Path,
  timingPath = null,
  expectedDuration,
  expectedFps,
  ffprobeBin = 'ffprobe',
  ffmpegBin = 'ffmpeg',
} = {}) {
  if (!mp4Path || typeof mp4Path !== 'string') {
    return { ok: false, errors: ['verifyMp4File requires an mp4Path'] };
  }

  const resolvedMp4 = path.resolve(mp4Path);
  let fileSizeBytes;
  try {
    const stat = await fs.stat(resolvedMp4);
    if (!stat.isFile()) {
      return { ok: false, errors: [`MP4 path is not a regular file: ${resolvedMp4}`] };
    }
    fileSizeBytes = stat.size;
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { ok: false, errors: [`MP4 file not found: ${resolvedMp4}`] };
    }
    return {
      ok: false,
      errors: [
        `Failed to inspect MP4 file ${resolvedMp4}: ${err instanceof Error ? err.message : String(err)}`,
      ],
    };
  }

  let resolvedDuration = expectedDuration;
  let resolvedFps = expectedFps;
  if (timingPath) {
    const resolvedTiming = path.resolve(timingPath);
    try {
      const timing = JSON.parse(await fs.readFile(resolvedTiming, 'utf8'));
      if (resolvedDuration === undefined || resolvedDuration === null) {
        resolvedDuration = timing?.totalDuration;
      }
      if (resolvedFps === undefined || resolvedFps === null) {
        resolvedFps =
          typeof timing?.fps === 'number' && Number.isFinite(timing.fps) && timing.fps > 0
            ? timing.fps
            : DEFAULT_FPS;
      }
    } catch (err) {
      return {
        ok: false,
        errors: [
          `Failed to load timing manifest ${resolvedTiming}: ${err instanceof Error ? err.message : String(err)}`,
        ],
      };
    }
  }
  if (resolvedFps === undefined || resolvedFps === null) {
    resolvedFps = DEFAULT_FPS;
  }

  let probeJson;
  try {
    const { stdout } = await execFileAsync(
      ffprobeBin,
      ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', resolvedMp4],
      { maxBuffer: 10 * 1024 * 1024 },
    );
    probeJson = JSON.parse(stdout);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { ok: false, errors: [`ffprobe binary not found (${ffprobeBin})`] };
    }
    const stderrDetail = err?.stderr ? String(err.stderr).trim() : '';
    const detail = stderrDetail || (err instanceof Error ? err.message : String(err));
    return { ok: false, errors: [`ffprobe failed for ${resolvedMp4}: ${detail}`] };
  }

  const hasAudioStream =
    Array.isArray(probeJson?.streams) &&
    probeJson.streams.some((s) => s?.codec_type === 'audio');

  let meanVolumeDb = null;
  let volumeDetailError = null;
  if (hasAudioStream) {
    try {
      const { stderr } = await execFileAsync(
        ffmpegBin,
        ['-i', resolvedMp4, '-af', 'volumedetect', '-f', 'null', '-'],
        { maxBuffer: 10 * 1024 * 1024 },
      );
      meanVolumeDb = parseVolumeDetect(stderr).meanVolumeDb;
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return { ok: false, errors: [`ffmpeg binary not found (${ffmpegBin})`] };
      }
      const stderrText = err?.stderr ? String(err.stderr) : '';
      meanVolumeDb = parseVolumeDetect(stderrText).meanVolumeDb;
      const status = err?.signal
        ? `signal=${err.signal}`
        : err?.code !== undefined
          ? `exitCode=${err.code}`
          : 'non-zero exit';
      const detail = stderrText.trim() || (err instanceof Error ? err.message : String(err));
      volumeDetailError = `ffmpeg volumedetect failed (${status}): ${detail}`;
    }
  }

  const evaluation = evaluateMp4Probe({
    probeJson,
    fileSizeBytes,
    meanVolumeDb,
    expectedDuration: resolvedDuration,
    expectedFps: resolvedFps,
  });

  if (volumeDetailError) {
    return {
      ok: false,
      errors: [...evaluation.errors, volumeDetailError],
    };
  }

  return evaluation;
}

/**
 * Parses CLI arguments for `renderer/verify-mp4.mjs`.
 *
 * @param {string[]} argv
 * @returns {{ mp4Path: string, timingPath: string }}
 */
export function parseVerifyCliArgs(argv) {
  let mp4Path = null;
  let timingPath = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--timing') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('--timing requires a timing.json file path');
      }
      timingPath = next;
      i += 1;
    } else if (arg.startsWith('--timing=')) {
      const val = arg.slice('--timing='.length).trim();
      if (!val) {
        throw new Error('--timing requires a timing.json file path');
      }
      timingPath = val;
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!mp4Path) {
      mp4Path = arg;
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  if (!mp4Path) {
    throw new Error('Usage: node renderer/verify-mp4.mjs <mp4> --timing <timing.json>');
  }
  if (!timingPath) {
    throw new Error('Missing required --timing <timing.json> option');
  }

  return { mp4Path, timingPath };
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const opts = parseVerifyCliArgs(process.argv.slice(2));
    const result = await verifyMp4File(opts);
    if (result.ok) {
      process.stdout.write(`MP4 verified OK: ${path.resolve(opts.mp4Path)}\n`);
    } else {
      process.stderr.write(`MP4 verification FAILED (${path.resolve(opts.mp4Path)}):\n`);
      for (const reason of result.errors) {
        process.stderr.write(`  - ${reason}\n`);
      }
      process.exitCode = 1;
    }
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}
