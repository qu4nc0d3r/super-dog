#!/usr/bin/env node
/**
 * Static site builder for the mobile-first 16-bit GitHub Pages gallery (`_site/`).
 *
 * Stages `site/{index.html,style.css,app.js}`, `engine/`, and `episodes/` into `_site/`,
 * downloads published `<slug>-thumb.png` and `<slug>-timing.json` assets from GitHub
 * Releases into `_site/assets/` (enabling same-origin `../assets/<slug>-timing.json`
 * playback with zero CORS issues), and writes `_site/episodes.json`.
 *
 * Zero runtime npm dependencies (pure Node >=22.12 ESM).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { hashEpisodeSource } from '../renderer/source-hash.mjs';

const SLUG_RE = /^[a-zA-Z0-9_-]+$/;
const STATIC_SITE_FILES = Object.freeze(['index.html', 'style.css', 'app.js']);
const DEFAULT_BASE_PATH = '/super-dog';
const DEFAULT_REPO_SLUG = 'tonny-yah/super-dog';

/**
 * Normalizes a GitHub Pages base path (e.g. '/super-dog/' -> '/super-dog', '/' -> '').
 * @param {string} [basePath='/super-dog']
 * @returns {string}
 */
export function normalizeBasePath(basePath = DEFAULT_BASE_PATH) {
  if (typeof basePath !== 'string') return '';
  const trimmed = basePath.trim();
  if (!trimmed || trimmed === '/') return '';
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.replace(/\/+$/, '');
}

/**
 * Builds the relative interactive player URL from `_site/index.html`.
 * @param {string} slug
 * @param {string|null} [timingRelFromEngine=null]
 * @returns {string}
 */
export function buildRelativePlayerUrl(slug, timingRelFromEngine = null) {
  const base = `./engine/player.html?episode=${encodeURIComponent(slug)}`;
  if (!timingRelFromEngine) return base;
  return `${base}&timing=${encodeURIComponent(timingRelFromEngine)}`;
}

/**
 * Parses a GitHub Releases JSON payload from:
 * - a single JSON array (`[...]`)
 * - `gh api --paginate --slurp` nested arrays (`[[...], [...]]`)
 * - `gh api --paginate` concatenated JSON arrays (`[...][...]`)
 *
 * @param {string} rawText
 * @returns {object[]}
 */
export function parseReleasesJson(rawText) {
  if (typeof rawText !== 'string') return [];
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      if (parsed.every((item) => Array.isArray(item))) {
        return parsed.flat();
      }
      return parsed;
    }
    if (parsed && Array.isArray(parsed.releases)) {
      return parsed.releases;
    }
    return [];
  } catch {
    // Fall through to concatenated JSON array parser (e.g. `gh api --paginate` without `--slurp`)
  }

  const chunks = [];
  let depth = 0;
  let inString = false;
  let escaped = false;
  let start = -1;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '[') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0 && start !== -1) {
        chunks.push(trimmed.slice(start, i + 1));
        start = -1;
      } else if (depth < 0) {
        throw new Error('Malformed Releases JSON: unmatched closing bracket');
      }
    }
  }

  if (depth !== 0 || chunks.length === 0) {
    throw new Error('Malformed Releases JSON: unable to parse release array(s)');
  }

  const merged = [];
  for (const chunk of chunks) {
    const arr = JSON.parse(chunk);
    if (Array.isArray(arr)) {
      merged.push(...arr);
    }
  }
  return merged;
}

function parseTimestampMs(value) {
  if (typeof value !== 'string' || !value.trim()) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Indexes non-draft `ep-<slug>` GitHub Releases by episode slug.
 * @param {object[]} [releases=[]]
 * @returns {Map<string, object>}
 */
export function indexReleasesBySlug(releases = []) {
  const map = new Map();
  if (!Array.isArray(releases)) return map;

  for (const rel of releases) {
    if (!rel || typeof rel !== 'object' || rel.draft === true) continue;
    const tag = typeof rel.tag_name === 'string' ? rel.tag_name.trim() : '';
    if (!tag.startsWith('ep-')) continue;
    const slug = tag.slice(3);
    if (!SLUG_RE.test(slug)) continue;

    const existing = map.get(slug);
    if (!existing) {
      map.set(slug, rel);
      continue;
    }
    const existingTs = parseTimestampMs(existing.published_at ?? existing.created_at);
    const nextTs = parseTimestampMs(rel.published_at ?? rel.created_at);
    if (nextTs >= existingTs) {
      map.set(slug, rel);
    }
  }

  return map;
}

function findReleaseAsset(release, filename) {
  if (!release || !Array.isArray(release.assets)) return null;
  return release.assets.find((asset) => asset && asset.name === filename) ?? null;
}

function resolveAssetDownloadUrl(asset, release, repoSlug) {
  if (!asset) return null;
  if (typeof asset.browser_download_url === 'string' && asset.browser_download_url.trim()) {
    return asset.browser_download_url.trim();
  }
  if (repoSlug && release?.tag_name && asset.name) {
    return `https://github.com/${repoSlug}/releases/download/${encodeURIComponent(release.tag_name)}/${encodeURIComponent(asset.name)}`;
  }
  return null;
}

/**
 * Merges `episodes/<slug>/meta.json` records with matching `ep-<slug>` GitHub Releases,
 * attaches relative static URLs compatible with `/super-dog/`, sorts newest first, and
 * handles unreleased episodes cleanly (`mp4Url: null`, interactive player still linked).
 *
 * @param {{
 *   episodes?: object[],
 *   releases?: object[],
 *   repoSlug?: string,
 *   basePath?: string,
 * }} [options]
 * @returns {object[]}
 */
export function buildEpisodesCatalog({
  episodes = [],
  releases = [],
  repoSlug = '',
  basePath = DEFAULT_BASE_PATH,
} = {}) {
  normalizeBasePath(basePath);
  const releaseBySlug = indexReleasesBySlug(releases);
  const entries = [];

  for (const raw of episodes ?? []) {
    if (!raw || typeof raw !== 'object') continue;
    const slug = typeof raw.slug === 'string' ? raw.slug.trim() : '';
    if (!slug || !SLUG_RE.test(slug)) continue;

    const release = releaseBySlug.get(slug) ?? null;
    const mp4Asset = findReleaseAsset(release, `${slug}.mp4`);
    const thumbAsset = findReleaseAsset(release, `${slug}-thumb.png`);
    const timingAsset = findReleaseAsset(release, `${slug}-timing.json`);

    const mp4Url = resolveAssetDownloadUrl(mp4Asset, release, repoSlug);
    const thumbRel = thumbAsset ? `./assets/${slug}-thumb.png` : null;
    const timingRelFromEngine = timingAsset ? `../assets/${slug}-timing.json` : null;
    const publishedAt = release ? (release.published_at ?? release.created_at ?? null) : null;
    const releaseUrl = release
      ? (release.html_url ??
        (repoSlug ? `https://github.com/${repoSlug}/releases/tag/${encodeURIComponent(release.tag_name)}` : null))
      : null;

    const rawCopy = raw.shortCopy && typeof raw.shortCopy === 'object' ? raw.shortCopy : {};
    const hashtags = Array.isArray(rawCopy.hashtags)
      ? rawCopy.hashtags.filter((tag) => typeof tag === 'string' && tag.trim()).map((tag) => tag.trim())
      : [];

    entries.push({
      slug,
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : slug,
      topic: typeof raw.topic === 'string' ? raw.topic.trim() : '',
      lang: typeof raw.lang === 'string' && raw.lang.trim() ? raw.lang.trim().toLowerCase() : 'vi',
      fps: typeof raw.fps === 'number' && Number.isFinite(raw.fps) && raw.fps > 0 ? raw.fps : 30,
      palette: typeof raw.palette === 'string' ? raw.palette.trim() : '',
      musicMood: typeof raw.musicMood === 'string' ? raw.musicMood.trim() : '',
      tts: {
        enabled: Boolean(raw.tts?.enabled),
        voice: typeof raw.tts?.voice === 'string' && raw.tts.voice.trim() ? raw.tts.voice.trim() : null,
        speed:
          typeof raw.tts?.speed === 'number' && Number.isFinite(raw.tts.speed) && raw.tts.speed > 0
            ? raw.tts.speed
            : 1.0,
      },
      shortCopy: {
        caption: typeof rawCopy.caption === 'string' ? rawCopy.caption.trim() : '',
        hashtags,
      },
      createdAt: typeof raw.createdAt === 'string' && raw.createdAt.trim() ? raw.createdAt.trim() : null,
      released: Boolean(mp4Url),
      releaseTag: release ? release.tag_name : null,
      releaseUrl,
      publishedAt,
      mp4Url,
      mp4Size: typeof mp4Asset?.size === 'number' && Number.isFinite(mp4Asset.size) ? mp4Asset.size : null,
      thumbRel,
      timingRelFromEngine,
      playerRel: buildRelativePlayerUrl(slug, timingRelFromEngine),
    });
  }

  entries.sort((a, b) => {
    const tsA = parseTimestampMs(a.publishedAt ?? a.createdAt);
    const tsB = parseTimestampMs(b.publishedAt ?? b.createdAt);
    if (tsB !== tsA) return tsB - tsA;
    if (a.released !== b.released) return a.released ? -1 : 1;
    return a.slug.localeCompare(b.slug);
  });

  return entries;
}

async function pathExists(targetPath) {
  try {
    await fs.stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Scans `episodes/<slug>/meta.json` under `episodesDir` and returns parsed meta objects.
 * Returns `[]` if `episodesDir` does not exist.
 *
 * @param {string} episodesDir
 * @returns {Promise<object[]>}
 */
export async function loadEpisodesFromDir(episodesDir) {
  if (!(await pathExists(episodesDir))) {
    return [];
  }

  const dirEntries = await fs.readdir(episodesDir, { withFileTypes: true });
  const episodes = [];

  for (const dirent of dirEntries) {
    if (!dirent.isDirectory()) continue;
    const dirSlug = dirent.name;
    if (!SLUG_RE.test(dirSlug)) continue;

    const metaPath = path.join(episodesDir, dirSlug, 'meta.json');
    if (!(await pathExists(metaPath))) continue;

    const raw = await fs.readFile(metaPath, 'utf8');
    const meta = JSON.parse(raw);
    if (!meta || typeof meta !== 'object') continue;
    episodes.push({
      ...meta,
      slug: typeof meta.slug === 'string' && meta.slug.trim() ? meta.slug.trim() : dirSlug,
    });
  }

  return episodes;
}

function parseNextLinkHeader(linkHeader) {
  if (typeof linkHeader !== 'string' || !linkHeader) return null;
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/i);
    if (match) return match[1];
  }
  return null;
}

/**
 * Fetches all GitHub Releases for `repoSlug` via the GitHub REST API with Link pagination.
 *
 * @param {{
 *   repoSlug: string,
 *   token?: string|null,
 *   fetchImpl?: typeof fetch,
 *   onWarn?: (msg: string) => void,
 * }} options
 * @returns {Promise<object[]>}
 */
export async function fetchGitHubReleases({
  repoSlug,
  token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? null,
  fetchImpl = globalThis.fetch,
  onWarn = (msg) => console.warn(msg),
} = {}) {
  if (!repoSlug) return [];
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetchImpl is required to fetch GitHub Releases');
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'video16bit-site-builder',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const allReleases = [];
  let nextUrl = `https://api.github.com/repos/${repoSlug}/releases?per_page=100`;
  let pageGuard = 0;

  while (nextUrl && pageGuard < 50) {
    pageGuard += 1;
    const resp = await fetchImpl(nextUrl, { headers, redirect: 'follow' });
    if (resp.status === 404) {
      onWarn(`[build-site] Releases endpoint returned 404 for ${repoSlug}; continuing with 0 releases.`);
      return [];
    }
    if (!resp.ok) {
      throw new Error(`Failed to fetch GitHub Releases (${resp.status}) from ${nextUrl}`);
    }
    const pageData = await resp.json();
    if (Array.isArray(pageData)) {
      allReleases.push(...pageData);
    }
    const linkHeader = typeof resp.headers?.get === 'function' ? resp.headers.get('link') : null;
    nextUrl = parseNextLinkHeader(linkHeader);
  }

  return allReleases;
}

async function downloadReleaseAssetBytes({ asset, release, repoSlug, token, fetchImpl }) {
  const downloadUrl = resolveAssetDownloadUrl(asset, release, repoSlug);
  if (!downloadUrl) {
    return { ok: false, status: 0, bytes: null };
  }

  const baseHeaders = { 'User-Agent': 'video16bit-site-builder' };
  let resp = await fetchImpl(downloadUrl, { headers: baseHeaders, redirect: 'follow' });

  if (!resp.ok && token && typeof asset?.url === 'string' && asset.url.trim()) {
    resp = await fetchImpl(asset.url.trim(), {
      headers: {
        ...baseHeaders,
        Accept: 'application/octet-stream',
        Authorization: `Bearer ${token}`,
      },
      redirect: 'follow',
    });
  }

  if (!resp.ok) {
    return { ok: false, status: resp.status, bytes: null };
  }

  const buf = Buffer.from(await resp.arrayBuffer());
  return { ok: true, status: resp.status, bytes: buf };
}

/**
 * Stages the full static GitHub Pages site into `outDir` (`_site/`):
 * - copies `site/{index.html,style.css,app.js}`, `engine/`, and `episodes/`
 * - downloads `<slug>-thumb.png` and `<slug>-timing.json` from Releases into `_site/assets/`
 * - writes `_site/episodes.json` and `_site/.nojekyll`
 *
 * @param {{
 *   rootDir?: string,
 *   outDir?: string,
 *   releases?: object[],
 *   repoSlug?: string,
 *   basePath?: string,
 *   downloadAssets?: boolean,
 *   token?: string|null,
 *   fetchImpl?: typeof fetch,
 *   onWarn?: (msg: string) => void,
 * }} [options]
 * @returns {Promise<{ count: number, catalogPath: string, outDir: string, assetsDir: string, episodes: object[] }>}
 */
export async function buildStaticSite({
  rootDir = process.cwd(),
  outDir = '_site',
  releases = [],
  repoSlug = DEFAULT_REPO_SLUG,
  basePath = DEFAULT_BASE_PATH,
  downloadAssets = true,
  token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? null,
  fetchImpl = globalThis.fetch,
  onWarn = (msg) => console.warn(msg),
} = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedOut = path.isAbsolute(outDir) ? path.resolve(outDir) : path.resolve(resolvedRoot, outDir);
  const normalizedBasePath = normalizeBasePath(basePath);

  const relOutToRoot = path.relative(resolvedOut, resolvedRoot);
  if (resolvedOut === resolvedRoot || (relOutToRoot && !relOutToRoot.startsWith('..') && !path.isAbsolute(relOutToRoot))) {
    throw new Error(`Refusing to write static site into project root or ancestor: ${resolvedOut}`);
  }

  await fs.rm(resolvedOut, { recursive: true, force: true });
  await fs.mkdir(resolvedOut, { recursive: true });

  // 1. Copy static gallery frontend files (excluding site/build-site.mjs)
  const siteSrcDir = path.join(resolvedRoot, 'site');
  for (const filename of STATIC_SITE_FILES) {
    const src = path.join(siteSrcDir, filename);
    const dst = path.join(resolvedOut, filename);
    await fs.copyFile(src, dst);
  }

  // 2. Copy shared 16-bit engine (including fonts, gfx, ui, player.html, player.mjs)
  const engineSrcDir = path.join(resolvedRoot, 'engine');
  const engineDstDir = path.join(resolvedOut, 'engine');
  await fs.cp(engineSrcDir, engineDstDir, { recursive: true });

  // 3. Copy episodes/ (if present) and read all episodes/*/meta.json
  const episodesSrcDir = path.join(resolvedRoot, 'episodes');
  const episodesDstDir = path.join(resolvedOut, 'episodes');
  if (await pathExists(episodesSrcDir)) {
    await fs.cp(episodesSrcDir, episodesDstDir, { recursive: true });
  } else {
    await fs.mkdir(episodesDstDir, { recursive: true });
  }

  const episodes = await loadEpisodesFromDir(episodesSrcDir);
  const catalog = buildEpisodesCatalog({
    episodes,
    releases,
    repoSlug,
    basePath: normalizedBasePath,
  });

  // 4. Download published thumbnails and timing manifests into _site/assets/
  const assetsDir = path.join(resolvedOut, 'assets');
  await fs.mkdir(assetsDir, { recursive: true });

  if (downloadAssets) {
    const releaseBySlug = indexReleasesBySlug(releases);
    for (const entry of catalog) {
      const release = releaseBySlug.get(entry.slug);
      if (!release) continue;

      const thumbAsset = findReleaseAsset(release, `${entry.slug}-thumb.png`);
      if (thumbAsset && entry.thumbRel) {
        try {
          const result = await downloadReleaseAssetBytes({
            asset: thumbAsset,
            release,
            repoSlug,
            token,
            fetchImpl,
          });
          if (result.ok && result.bytes && result.bytes.length > 0) {
            await fs.writeFile(path.join(assetsDir, `${entry.slug}-thumb.png`), result.bytes);
          } else {
            onWarn(`[build-site] Could not download thumbnail for ${entry.slug} (HTTP ${result.status}); using fallback placeholder.`);
            entry.thumbRel = null;
          }
        } catch (err) {
          onWarn(`[build-site] Error downloading thumbnail for ${entry.slug}: ${err?.message ?? err}`);
          entry.thumbRel = null;
        }
      }

      const timingAsset = findReleaseAsset(release, `${entry.slug}-timing.json`);
      if (timingAsset && entry.timingRelFromEngine) {
        try {
          const result = await downloadReleaseAssetBytes({
            asset: timingAsset,
            release,
            repoSlug,
            token,
            fetchImpl,
          });
          if (result.ok && result.bytes && result.bytes.length > 0) {
            const timing = JSON.parse(result.bytes.toString('utf8'));

            // The released MP4 may have been rendered with a TTS override, so trust its manifest over meta.json.
            if (typeof timing?.ttsEnabled === 'boolean') {
              entry.tts.enabled = timing.ttsEnabled;
            }
            if (typeof timing?.ttsVoice === 'string' && timing.ttsVoice.trim()) {
              entry.tts.voice = timing.ttsVoice.trim();
            }

            // Releases rendered before sourceHash existed are assumed to be current.
            const isStale =
              typeof timing?.sourceHash === 'string' &&
              timing.sourceHash !== (await hashEpisodeSource(path.join(episodesSrcDir, entry.slug)));
            if (isStale) {
              onWarn(`[build-site] Released timing.json for ${entry.slug} predates the current episode source; player will use default timing.`);
              entry.timingRelFromEngine = null;
              entry.playerRel = buildRelativePlayerUrl(entry.slug, null);
            } else {
              await fs.writeFile(path.join(assetsDir, `${entry.slug}-timing.json`), result.bytes);
            }
          } else {
            onWarn(`[build-site] Could not download timing.json for ${entry.slug} (HTTP ${result.status}); player will use default timing.`);
            entry.timingRelFromEngine = null;
            entry.playerRel = buildRelativePlayerUrl(entry.slug, null);
          }
        } catch (err) {
          onWarn(`[build-site] Invalid or unreachable timing.json for ${entry.slug}: ${err?.message ?? err}`);
          entry.timingRelFromEngine = null;
          entry.playerRel = buildRelativePlayerUrl(entry.slug, null);
        }
      }
    }
  }

  // 5. Write _site/episodes.json and _site/.nojekyll
  const catalogPath = path.join(resolvedOut, 'episodes.json');
  const catalogPayload = {
    repoSlug,
    basePath: normalizedBasePath,
    generatedAt: new Date().toISOString(),
    episodes: catalog,
  };
  await fs.writeFile(catalogPath, `${JSON.stringify(catalogPayload, null, 2)}\n`, 'utf8');
  await fs.writeFile(path.join(resolvedOut, '.nojekyll'), '', 'utf8');

  return {
    count: catalog.length,
    catalogPath,
    outDir: resolvedOut,
    assetsDir,
    episodes: catalog,
  };
}

/**
 * Parses CLI flags for `node site/build-site.mjs`.
 * @param {string[]} argv
 */
export function parseCliArgs(argv) {
  const opts = {
    rootDir: process.cwd(),
    outDir: '_site',
    repoSlug: process.env.GITHUB_REPOSITORY || DEFAULT_REPO_SLUG,
    basePath: DEFAULT_BASE_PATH,
    releasesJsonPath: null,
    downloadAssets: true,
    noFetch: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for CLI flag ${arg}`);
      }
      i += 1;
      return argv[i];
    };

    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--root') {
      opts.rootDir = nextValue();
    } else if (arg.startsWith('--root=')) {
      opts.rootDir = arg.slice('--root='.length);
    } else if (arg === '--out') {
      opts.outDir = nextValue();
    } else if (arg.startsWith('--out=')) {
      opts.outDir = arg.slice('--out='.length);
    } else if (arg === '--repo') {
      opts.repoSlug = nextValue();
    } else if (arg.startsWith('--repo=')) {
      opts.repoSlug = arg.slice('--repo='.length);
    } else if (arg === '--base-path') {
      opts.basePath = nextValue();
    } else if (arg.startsWith('--base-path=')) {
      opts.basePath = arg.slice('--base-path='.length);
    } else if (arg === '--releases-json') {
      opts.releasesJsonPath = nextValue();
    } else if (arg.startsWith('--releases-json=')) {
      opts.releasesJsonPath = arg.slice('--releases-json='.length);
    } else if (arg === '--no-download' || arg === '--skip-download') {
      opts.downloadAssets = false;
    } else if (arg === '--no-fetch') {
      opts.noFetch = true;
    } else {
      throw new Error(`Unknown CLI option: ${arg}`);
    }
  }

  return opts;
}

function printHelp() {
  console.log(
    [
      'Usage: node site/build-site.mjs [options]',
      '',
      'Options:',
      '  --out <dir>              Output staging directory (default: _site)',
      '  --root <dir>             Repository root directory (default: cwd)',
      '  --repo <owner/repo>      GitHub repository slug (default: tonny-yah/super-dog)',
      '  --base-path <path>       GitHub Pages base path (default: /super-dog)',
      '  --releases-json <file>   Path to pre-fetched GitHub Releases JSON file',
      '  --no-download            Skip downloading thumbnail/timing assets from Releases',
      '  --no-fetch               Skip GitHub Releases API lookup when --releases-json is omitted',
      '  -h, --help               Show this help message',
    ].join('\n'),
  );
}

async function runCli() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  let releases = [];
  if (opts.releasesJsonPath) {
    const raw = await fs.readFile(path.resolve(opts.releasesJsonPath), 'utf8');
    releases = parseReleasesJson(raw);
  } else if (!opts.noFetch) {
    releases = await fetchGitHubReleases({ repoSlug: opts.repoSlug });
  }

  const result = await buildStaticSite({
    rootDir: opts.rootDir,
    outDir: opts.outDir,
    releases,
    repoSlug: opts.repoSlug,
    basePath: opts.basePath,
    downloadAssets: opts.downloadAssets,
  });

  const releasedCount = result.episodes.filter((e) => e.released).length;
  console.log(
    `[build-site] Staged ${result.count} episode(s) (${releasedCount} released) into ${result.outDir} -> ${result.catalogPath}`,
  );
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error(`[build-site] ERROR: ${err?.message ?? err}`);
    process.exitCode = 1;
  });
}
