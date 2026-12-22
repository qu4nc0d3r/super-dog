#!/usr/bin/env node
/**
 * CLI for computing default or estimated-TTS timing.json manifests for an episode.
 *
 * Usage:
 *   node renderer/compute-timing.mjs <episodeDir> --out <timing.json> [--estimate-tts]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { normalizeEpisode } from '../engine/core/normalize.mjs';
import { computeDefaultTiming } from '../engine/core/timeline.mjs';

export function parseArgs(argv) {
  let episodeDir = null;
  let outPath = null;
  let estimateTts = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('--out requires a file path argument');
      }
      outPath = next;
      i += 1;
    } else if (arg === '--estimate-tts') {
      estimateTts = true;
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
      'Usage: node renderer/compute-timing.mjs <episodeDir> [--out <timing.json>] [--estimate-tts]',
    );
  }

  return { episodeDir, outPath, estimateTts };
}

export async function loadEpisodeFromDir(episodeDir) {
  const resolvedDir = path.resolve(episodeDir);
  const metaPath = path.join(resolvedDir, 'meta.json');
  const scenesPath = path.join(resolvedDir, 'scenes.mjs');

  if (!fs.existsSync(metaPath)) {
    throw new Error(`Missing meta.json in ${resolvedDir}`);
  }
  if (!fs.existsSync(scenesPath)) {
    throw new Error(`Missing scenes.mjs in ${resolvedDir}`);
  }

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const scenesMod = await import(pathToFileURL(scenesPath).href);
  const episode = scenesMod.episode ?? scenesMod.default;
  if (!episode || !Array.isArray(episode.scenes)) {
    throw new Error(`scenes.mjs in ${resolvedDir} must export an episode object with scenes[]`);
  }

  return { meta, episode };
}

export function formatTimingSummary(meta, episode, timing) {
  const normalized = normalizeEpisode(episode);
  const lines = [
    `Episode: ${timing.episodeSlug} (${meta?.lang ?? 'vi'}, ${timing.fps} fps, ttsEstimate=${timing.ttsEnabled})`,
    `Total duration: ${timing.totalDuration.toFixed(2)}s`,
    'Scene / Beat                 | Start  | End    | Dur   | Text',
    '-----------------------------+--------+--------+-------+------------------------------',
  ];

  for (let sIdx = 0; sIdx < timing.scenes.length; sIdx += 1) {
    const sTiming = timing.scenes[sIdx];
    const sDef = normalized.scenes.find((s) => s.id === sTiming.id) ?? normalized.scenes[sIdx];
    for (let bIdx = 0; bIdx < sTiming.beats.length; bIdx += 1) {
      const bTiming = sTiming.beats[bIdx];
      const bDef = sDef?.beats.find((b) => b.id === bTiming.id) ?? sDef?.beats[bIdx];
      const dur = bTiming.end - bTiming.start;
      const key = `${sTiming.id}/${bTiming.id}`.slice(0, 28).padEnd(28, ' ');
      const text = (bDef?.ttsText ?? bDef?.dialogue ?? '').replace(/\s+/g, ' ').trim();
      const preview = text.length > 42 ? `${text.slice(0, 39)}...` : text || '(no dialogue)';
      lines.push(
        `${key} | ${bTiming.start.toFixed(2).padStart(6)} | ${bTiming.end.toFixed(2).padStart(6)} | ${dur.toFixed(2).padStart(5)} | ${preview}`,
      );
    }
  }

  return lines.join('\n');
}

export async function runComputeTiming({ episodeDir, outPath = null, estimateTts = false }) {
  const { meta, episode } = await loadEpisodeFromDir(episodeDir);
  const timing = computeDefaultTiming(meta, episode, { estimateTts });
  const summary = formatTimingSummary(meta, episode, timing);

  if (outPath) {
    const resolvedOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, `${JSON.stringify(timing, null, 2)}\n`, 'utf8');
  }

  return { timing, summary };
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const { timing, summary } = await runComputeTiming(args);
    if (args.estimateTts) {
      process.stdout.write(`${summary}\n`);
    } else if (!args.outPath) {
      process.stdout.write(`${JSON.stringify(timing, null, 2)}\n`);
    }
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}
