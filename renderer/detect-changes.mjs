#!/usr/bin/env node
/**
 * Git change & workflow_dispatch classifier for GitHub Actions CI (`video16bit`).
 *
 * Classifies changed repository paths into:
 *   - `episodes`: valid episode slugs to render (excluding deleted episodes when `rootDir` is checked)
 *   - `deployPages`: whether `_site/` should be rebuilt & deployed to GitHub Pages
 *
 * Handles:
 *   - `workflow_dispatch` comma-separated `episode_slug` (including `"all"` and blank for Pages-only rebuild)
 *   - Initial pushes (`--before 0000000000000000000000000000000000000000` or empty `--before`)
 *   - Normal `git diff --name-only <before> <after>` pushes
 *
 * Usage:
 *   node renderer/detect-changes.mjs --before <sha> --after <sha> [--root <dir>] [--github-output <file>]
 *   node renderer/detect-changes.mjs --dispatch-slugs "<s1, s2>" [--root <dir>] [--github-output <file>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ZERO_SHA = '0000000000000000000000000000000000000000';

const SLUG_RE = /^[a-zA-Z0-9_-]+$/;
const EPISODE_FILE_RE = /^episodes\/([a-zA-Z0-9_-]+)\/.+$/;
const PAGES_ONLY_RE = /^(?:engine|site)\/.+$/;

function normalizeRelPath(rawPath) {
  if (typeof rawPath !== 'string') return '';
  return rawPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
}

function isRegularFile(targetPath) {
  try {
    return fs.statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function isDirectory(targetPath) {
  try {
    return fs.statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Checks whether `<rootDir>/episodes/<slug>` is a valid episode directory containing
 * both `meta.json` and `scenes.mjs`.
 *
 * @param {string} rootDir
 * @param {string} slug
 * @returns {boolean}
 */
export function isValidEpisodeDir(rootDir, slug) {
  if (!rootDir || typeof slug !== 'string' || !SLUG_RE.test(slug)) {
    return false;
  }
  const epDir = path.join(path.resolve(rootDir), 'episodes', slug);
  if (!isDirectory(epDir)) {
    return false;
  }
  return (
    isRegularFile(path.join(epDir, 'meta.json')) &&
    isRegularFile(path.join(epDir, 'scenes.mjs'))
  );
}

/**
 * Discovers all valid `episodes/<slug>/` directories under `rootDir`, sorted alphabetically.
 * A valid episode directory matches `/^[a-zA-Z0-9_-]+$/` and contains both `meta.json` and `scenes.mjs`.
 *
 * @param {string} [rootDir=process.cwd()]
 * @returns {string[]}
 */
export function discoverAllEpisodes(rootDir = process.cwd()) {
  const resolvedRoot = path.resolve(rootDir);
  const episodesDir = path.join(resolvedRoot, 'episodes');
  if (!isDirectory(episodesDir)) {
    return [];
  }

  const entries = fs.readdirSync(episodesDir, { withFileTypes: true });
  const slugs = [];

  for (const entry of entries) {
    const name = entry.name;
    if (!SLUG_RE.test(name)) continue;
    if (isValidEpisodeDir(resolvedRoot, name)) {
      slugs.push(name);
    }
  }

  return slugs.sort();
}

/**
 * Parses a comma-separated `workflow_dispatch` slug string into a deduplicated,
 * input-order-preserving array of validated episode slugs.
 *
 * Throws if any non-empty entry contains unsafe or disallowed characters.
 *
 * @param {string | null | undefined} raw
 * @returns {string[]}
 */
export function parseDispatchSlugs(raw) {
  if (raw === null || raw === undefined) {
    return [];
  }
  if (typeof raw !== 'string') {
    throw new TypeError(`Expected dispatch slugs string, received ${typeof raw}`);
  }

  const seen = new Set();
  const result = [];

  for (const part of raw.split(',')) {
    const slug = part.trim();
    if (!slug) continue;
    if (!SLUG_RE.test(slug)) {
      throw new Error(
        `Invalid episode slug "${slug}": slugs must match /^[a-zA-Z0-9_-]+$/`,
      );
    }
    if (!seen.has(slug)) {
      seen.add(slug);
      result.push(slug);
    }
  }

  return result;
}

/**
 * Classifies a list of changed repository-relative file paths into episodes to render
 * and whether GitHub Pages should be rebuilt and deployed.
 *
 * When `options.rootDir` is provided, episode slugs whose directory no longer exists
 * on disk (deleted episodes) are omitted from `episodes` while still setting
 * `deployPages: true` so the static catalog removes them cleanly.
 *
 * @param {string[]} changedPaths
 * @param {{ rootDir?: string | null }} [options]
 * @returns {{ episodes: string[], deployPages: boolean }}
 */
export function classifyChangedFiles(changedPaths, { rootDir = null } = {}) {
  if (!Array.isArray(changedPaths) || changedPaths.length === 0) {
    return { episodes: [], deployPages: false };
  }

  const resolvedRoot = rootDir ? path.resolve(rootDir) : null;
  const slugSet = new Set();
  let deployPages = false;

  for (const rawPath of changedPaths) {
    const rel = normalizeRelPath(rawPath);
    if (!rel) continue;

    const epMatch = rel.match(EPISODE_FILE_RE);
    if (epMatch) {
      deployPages = true;
      const slug = epMatch[1];
      if (!resolvedRoot || isValidEpisodeDir(resolvedRoot, slug)) {
        slugSet.add(slug);
      }
      continue;
    }

    if (PAGES_ONLY_RE.test(rel)) {
      deployPages = true;
    }
  }

  return {
    episodes: Array.from(slugSet).sort(),
    deployPages,
  };
}

function getGitChangedFiles({ rootDir, before, after }) {
  const stdout = execFileSync('git', ['diff', '--name-only', before, after], {
    cwd: path.resolve(rootDir),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Resolves the full CI execution plan for either `workflow_dispatch`, an initial push
 * (`before === 0000...0000` or empty), or a standard git push range (`before..after`).
 *
 * @param {{
 *   rootDir?: string,
 *   before?: string | null,
 *   after?: string | null,
 *   dispatchSlugs?: string | null,
 *   gitDiffFn?: (args: { rootDir: string, before: string, after: string }) => string[],
 * }} [options]
 * @returns {{ episodes: string[], deployPages: boolean }}
 */
export function detectChanges({
  rootDir = process.cwd(),
  before = null,
  after = 'HEAD',
  dispatchSlugs = undefined,
  gitDiffFn = getGitChangedFiles,
} = {}) {
  const resolvedRoot = path.resolve(rootDir);

  if (dispatchSlugs !== undefined && dispatchSlugs !== null) {
    const parsed = parseDispatchSlugs(dispatchSlugs);
    const available = discoverAllEpisodes(resolvedRoot);
    const availableSet = new Set(available);

    if (parsed.length === 1 && parsed[0].toLowerCase() === 'all' && !availableSet.has(parsed[0])) {
      return { episodes: available, deployPages: true };
    }

    const missing = parsed.filter((slug) => !availableSet.has(slug));
    if (missing.length > 0) {
      throw new Error(
        `Unknown episode slug(s): ${missing.join(', ')} (available: ${available.join(', ') || 'none'})`,
      );
    }

    return {
      episodes: parsed,
      deployPages: true,
    };
  }

  const normalizedBefore = typeof before === 'string' ? before.trim() : '';
  const normalizedAfter = typeof after === 'string' && after.trim() ? after.trim() : 'HEAD';

  if (!normalizedBefore || normalizedBefore === ZERO_SHA || /^0+$/.test(normalizedBefore)) {
    return {
      episodes: discoverAllEpisodes(resolvedRoot),
      deployPages: true,
    };
  }

  let changedPaths;
  try {
    changedPaths = gitDiffFn({
      rootDir: resolvedRoot,
      before: normalizedBefore,
      after: normalizedAfter,
    });
  } catch (err) {
    const stderr = String(err?.stderr || err?.message || '');
    if (
      gitDiffFn === getGitChangedFiles &&
      /bad object|unknown revision|Invalid symmetric difference/i.test(stderr)
    ) {
      process.stderr.write(
        `[detect-changes] Warning: base commit ${normalizedBefore} not found in history; discovering all episodes.\n`,
      );
      return {
        episodes: discoverAllEpisodes(resolvedRoot),
        deployPages: true,
      };
    }
    throw err;
  }

  return classifyChangedFiles(changedPaths, { rootDir: resolvedRoot });
}

/**
 * Parses CLI flags for `renderer/detect-changes.mjs`.
 *
 * @param {string[]} argv
 */
export function parseDetectCliArgs(argv) {
  const opts = {
    rootDir: process.cwd(),
    before: null,
    after: 'HEAD',
    dispatchSlugs: undefined,
    githubOutputPath: null,
    help: false,
  };

  function readFlag(flag, idx, { allowEmpty = false } = {}) {
    const raw = argv[idx];
    const eqIdx = raw.indexOf('=');
    if (eqIdx !== -1) {
      const val = raw.slice(eqIdx + 1);
      if (!allowEmpty && val.trim().length === 0) {
        throw new Error(`${flag} requires a non-empty value`);
      }
      return { value: val, consumed: 0 };
    }
    const next = argv[idx + 1];
    if (next === undefined) {
      throw new Error(`${flag} requires a value`);
    }
    if (!allowEmpty && next.trim().length === 0) {
      throw new Error(`${flag} requires a non-empty value`);
    }
    return { value: next, consumed: 1 };
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--root' || arg.startsWith('--root=')) {
      const { value, consumed } = readFlag('--root', i, { allowEmpty: false });
      opts.rootDir = value;
      i += consumed;
    } else if (arg === '--before' || arg.startsWith('--before=')) {
      const { value, consumed } = readFlag('--before', i, { allowEmpty: true });
      opts.before = value;
      i += consumed;
    } else if (arg === '--after' || arg.startsWith('--after=')) {
      const { value, consumed } = readFlag('--after', i, { allowEmpty: true });
      opts.after = value || 'HEAD';
      i += consumed;
    } else if (arg === '--dispatch-slugs' || arg.startsWith('--dispatch-slugs=')) {
      const { value, consumed } = readFlag('--dispatch-slugs', i, { allowEmpty: true });
      opts.dispatchSlugs = value;
      i += consumed;
    } else if (arg === '--github-output' || arg.startsWith('--github-output=')) {
      const { value, consumed } = readFlag('--github-output', i, { allowEmpty: false });
      opts.githubOutputPath = value;
      i += consumed;
    } else {
      throw new Error(`Unknown CLI option: ${arg}`);
    }
  }

  return opts;
}

function printHelp() {
  process.stdout.write(
    [
      'Usage: node renderer/detect-changes.mjs [options]',
      '',
      'Options:',
      '  --root <dir>             Repository root directory (default: cwd)',
      '  --before <sha>           Base git commit SHA (0000... or empty = initial push)',
      '  --after <sha>            Target git commit SHA (default: HEAD)',
      '  --dispatch-slugs <csv>   Comma-separated episode slugs (or "all", or "" for Pages-only)',
      '  --github-output <file>   Append episodes_json, has_episodes, deploy_pages to GITHUB_OUTPUT',
      '  -h, --help               Show this help message',
      '',
    ].join('\n'),
  );
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const opts = parseDetectCliArgs(process.argv.slice(2));
    if (opts.help) {
      printHelp();
    } else {
      const { episodes, deployPages } = detectChanges({
        rootDir: opts.rootDir,
        before: opts.before,
        after: opts.after,
        dispatchSlugs: opts.dispatchSlugs,
      });
      const hasEpisodes = episodes.length > 0;

      if (opts.githubOutputPath) {
        const lines = [
          `episodes_json=${JSON.stringify(episodes)}`,
          `has_episodes=${hasEpisodes ? 'true' : 'false'}`,
          `deploy_pages=${deployPages ? 'true' : 'false'}`,
        ];
        fs.appendFileSync(opts.githubOutputPath, `${lines.join('\n')}\n`, 'utf8');
      }

      process.stdout.write(
        `${JSON.stringify({ episodes, hasEpisodes, deployPages }, null, 2)}\n`,
      );
    }
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}
