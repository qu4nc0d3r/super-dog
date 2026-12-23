#!/usr/bin/env node
/**
 * Local Chrome CDP keyframe previewer (zero external npm dependencies).
 * Spins up an ephemeral 127.0.0.1 HTTP server, launches system Chrome headless
 * at exact 1080x1920 via Emulation.setDeviceMetricsOverride, verifies bundled
 * Vietnamese pixel fonts ('Fusion Pixel' + 'VT323'), and captures PNG keyframes.
 *
 * Usage:
 *   node renderer/preview-keyframes.mjs <episodeDir> [--out <dir>] [--count 6] [--safe-zone] [--timing <path>]
 */

import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from '../engine/core/constants.mjs';
import { computeDefaultTiming } from '../engine/core/timeline.mjs';
import { startStaticServer } from './http-server.mjs';
import { resolveThumbnailTime } from './thumbnail.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const DEFAULT_CHROME_CANDIDATES = Object.freeze([
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]);

const DEVTOOLS_WS_PORT_RE = /DevTools listening on ws:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):(\d+)\//;

let importNonce = 0;

function isExecutableFile(filePath) {
  try {
    const stat = fsSync.statSync(filePath);
    if (!stat.isFile()) return false;
    fsSync.accessSync(filePath, fsSync.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves a local Chrome/Chromium executable path.
 * Search order: `env.CHROME_BIN` -> `/usr/bin/google-chrome` -> `/usr/bin/chromium` -> `/usr/bin/chromium-browser`.
 *
 * @param {Record<string, string | undefined>} [env=process.env]
 * @param {{ candidates?: readonly string[], existsSync?: (p: string) => boolean }} [options]
 * @returns {string}
 */
export function findChromeBinary(
  env = process.env,
  { candidates = DEFAULT_CHROME_CANDIDATES, existsSync = isExecutableFile } = {},
) {
  const envBin = typeof env?.CHROME_BIN === 'string' ? env.CHROME_BIN.trim() : '';
  if (envBin.length > 0) {
    if (existsSync(envBin)) {
      return envBin;
    }
    throw new Error(
      `CHROME_BIN="${envBin}" does not exist or is not executable. Verify CHROME_BIN or unset it to auto-detect Chrome/Chromium.`,
    );
  }

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `No Chrome/Chromium binary found (checked: ${candidates.join(', ')}). Install Google Chrome/Chromium or set CHROME_BIN=/path/to/chrome.`,
  );
}

/**
 * Computes evenly spaced keyframe sample timestamps strictly within `[0, totalDuration)`.
 *
 * @param {{ totalDuration?: number }} timing
 * @param {number} [count=6]
 * @returns {number[]}
 */
export function sampleKeyframeTimestamps(timing, count = 6) {
  const n = Math.max(1, Math.floor(Number(count) || 6));
  const total =
    typeof timing?.totalDuration === 'number' && Number.isFinite(timing.totalDuration)
      ? Math.max(0, timing.totalDuration)
      : 0;

  if (total <= 0) {
    return Array.from({ length: n }, () => 0);
  }

  const maxT = Math.max(0, total - 0.001);
  if (n === 1) {
    return [Number(Math.min(maxT, total * 0.5).toFixed(3))];
  }

  const startT = Math.min(0.4, total * 0.08, maxT);
  const endT = Math.max(startT, Math.min(maxT, total - Math.min(0.25, total * 0.05)));
  const span = endT - startT;

  const timestamps = [];
  for (let i = 0; i < n; i += 1) {
    const t = startT + (span * i) / (n - 1);
    timestamps.push(Number(Math.min(maxT, Math.max(0, t)).toFixed(3)));
  }
  return timestamps;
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

const SLUG_RE = /^[a-zA-Z0-9_-]+$/;

async function loadEpisodeMetaAndTiming(episodeDir, timingPath) {
  const resolvedDir = path.resolve(episodeDir);
  const metaPath = path.join(resolvedDir, 'meta.json');
  const scenesPath = path.join(resolvedDir, 'scenes.mjs');

  const meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
  const rawSlug =
    typeof meta?.slug === 'string' && meta.slug.trim().length > 0
      ? meta.slug.trim()
      : path.basename(resolvedDir);
  const slug = SLUG_RE.test(rawSlug) ? rawSlug : 'episode-preview';

  let timing;
  if (timingPath) {
    timing = JSON.parse(await fs.readFile(path.resolve(timingPath), 'utf8'));
  } else {
    importNonce += 1;
    const scenesMod = await import(`${pathToFileURL(scenesPath).href}?v=${Date.now()}-${importNonce}`);
    const episode = scenesMod.episode ?? scenesMod.default;
    if (!episode || !Array.isArray(episode.scenes)) {
      throw new Error(`scenes.mjs in ${resolvedDir} must export an episode object with scenes[]`);
    }
    timing = computeDefaultTiming(meta, episode);
  }

  return { meta, slug, timing };
}

// A cold Chrome start on a GitHub-hosted runner can take more than 15s.
function waitForDevToolsPort(chromeProc, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    let stderrBuf = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(
        new Error(
          `Timed out waiting for Chrome DevTools port after ${timeoutMs}ms. stderr:\n${stderrBuf}`,
        ),
      );
    }, timeoutMs);

    function cleanup() {
      clearTimeout(timer);
      chromeProc.stderr?.off('data', onStderr);
      chromeProc.off('error', onError);
      chromeProc.off('exit', onExit);
    }

    function onStderr(chunk) {
      stderrBuf += chunk.toString('utf8');
      const match = DEVTOOLS_WS_PORT_RE.exec(stderrBuf);
      if (match && !settled) {
        settled = true;
        cleanup();
        // Keep draining stderr so Chrome never blocks on a full OS pipe buffer.
        chromeProc.stderr?.resume();
        resolve(Number(match[1]));
      }
    }

    function onError(err) {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`Failed to spawn Chrome process: ${err.message}`));
    }

    function onExit(code, signal) {
      if (settled) return;
      settled = true;
      cleanup();
      reject(
        new Error(
          `Chrome exited prematurely (code=${code}, signal=${signal}) before exposing DevTools port. stderr:\n${stderrBuf}`,
        ),
      );
    }

    chromeProc.stderr?.on('data', onStderr);
    chromeProc.on('error', onError);
    chromeProc.on('exit', onExit);
  });
}

async function discoverPageWsUrl(debugPort, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;

  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`, {
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        const targets = await res.json();
        if (Array.isArray(targets)) {
          const pageTarget = targets.find(
            (t) => t && t.type === 'page' && typeof t.webSocketDebuggerUrl === 'string',
          );
          if (pageTarget) {
            return pageTarget.webSocketDebuggerUrl;
          }
        }
      }
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  throw new Error(
    `Failed to discover Chrome CDP page target on port ${debugPort}${lastError ? `: ${lastError.message}` : ''}`,
  );
}

async function connectCdp(wsUrl, connectTimeoutMs = 10000) {
  if (typeof globalThis.WebSocket !== 'function') {
    throw new Error('Node.js built-in WebSocket is required (Node >= 22.12)');
  }

  const ws = new globalThis.WebSocket(wsUrl);

  await new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`Timed out connecting to Chrome CDP WebSocket (${wsUrl})`));
    }, connectTimeoutMs);

    const onOpen = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ws.removeEventListener('error', onError);
      resolve();
    };
    const onError = (ev) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ws.removeEventListener('open', onOpen);
      reject(new Error(`Chrome CDP WebSocket connection failed: ${ev?.message || 'error'}`));
    };

    ws.addEventListener('open', onOpen, { once: true });
    ws.addEventListener('error', onError, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  const eventWaiters = new Set();

  function rejectAllPending(reason) {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(reason);
    }
    pending.clear();
    for (const cancel of Array.from(eventWaiters)) {
      cancel(reason);
    }
    eventWaiters.clear();
  }

  ws.addEventListener('message', (event) => {
    let msg;
    try {
      const raw = typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8');
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (typeof msg.id === 'number') {
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) {
        entry.reject(
          new Error(`CDP ${entry.method} failed (${msg.error.code}): ${msg.error.message}`),
        );
      } else {
        entry.resolve(msg.result ?? {});
      }
      return;
    }

    if (typeof msg.method === 'string') {
      const set = listeners.get(msg.method);
      if (set) {
        for (const fn of Array.from(set)) {
          fn(msg.params ?? {});
        }
      }
    }
  });

  ws.addEventListener('close', () => {
    rejectAllPending(new Error('Chrome CDP WebSocket closed unexpectedly'));
  });

  ws.addEventListener('error', () => {
    rejectAllPending(new Error('Chrome CDP WebSocket errored'));
  });

  function send(method, params = {}, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      if (ws.readyState !== globalThis.WebSocket.OPEN) {
        reject(new Error(`Cannot send CDP ${method}: WebSocket is not open`));
        return;
      }
      const id = nextId;
      nextId += 1;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP ${method} timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      pending.set(id, { method, resolve, reject, timer });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  function on(method, handler) {
    let set = listeners.get(method);
    if (!set) {
      set = new Set();
      listeners.set(method, set);
    }
    set.add(handler);
    return () => set.delete(handler);
  }

  function waitForCondition(subscribe, label, timeoutMs = 30000) {
    let settled = false;
    let timer = null;
    let unsubscribe = null;
    let cancelFn = null;

    const promise = new Promise((resolve, reject) => {
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        if (unsubscribe) unsubscribe();
        if (cancelFn) eventWaiters.delete(cancelFn);
      };

      cancelFn = (reason) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(reason);
      };

      const done = (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      };

      unsubscribe = subscribe(done);

      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(`Timed out waiting for ${label} after ${timeoutMs}ms`));
      }, timeoutMs);

      eventWaiters.add(cancelFn);
    });

    return {
      promise,
      cancel(reason = new Error(`Cancelled wait for ${label}`)) {
        if (cancelFn) cancelFn(reason);
      },
    };
  }

  function waitForEvent(method, timeoutMs = 30000) {
    return waitForCondition((done) => on(method, done), `CDP event ${method}`, timeoutMs);
  }

  function close() {
    rejectAllPending(new Error('CDP client closed'));
    try {
      if (
        ws.readyState === globalThis.WebSocket.OPEN ||
        ws.readyState === globalThis.WebSocket.CONNECTING
      ) {
        ws.close();
      }
    } catch {
      // ignore close errors during teardown
    }
  }

  return { send, on, waitForEvent, waitForCondition, close };
}

function isPlayerPageUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    return new URL(rawUrl).pathname.endsWith('/engine/player.html');
  } catch {
    return false;
  }
}

function formatCdpException(exceptionDetails) {
  if (!exceptionDetails) return 'Unknown runtime error';
  const desc = exceptionDetails.exception?.description || exceptionDetails.text || 'Runtime exception';
  return desc;
}

function signalProcessGroup(proc, signal) {
  if (process.platform !== 'win32' && Number.isInteger(proc.pid) && proc.pid > 0) {
    try {
      process.kill(-proc.pid, signal);
      return true;
    } catch {
      // Fall back to signaling the direct child process (e.g. ESRCH / unsupported).
    }
  }
  try {
    proc.kill(signal);
    return true;
  } catch {
    return false;
  }
}

async function terminateProcess(proc, graceMs = 2000) {
  if (!proc) {
    return;
  }

  if (proc.exitCode !== null || proc.signalCode !== null) {
    if (process.platform !== 'win32' && Number.isInteger(proc.pid) && proc.pid > 0) {
      try {
        process.kill(-proc.pid, 'SIGTERM');
      } catch {
        // No remaining children in the detached process group.
      }
    }
    return;
  }

  await new Promise((resolve) => {
    let settled = false;
    let killTimer = null;
    let finalTimer = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (killTimer) clearTimeout(killTimer);
      if (finalTimer) clearTimeout(finalTimer);
      proc.off('exit', finish);
      resolve();
    };

    proc.once('exit', finish);

    if (!signalProcessGroup(proc, 'SIGTERM')) {
      finish();
      return;
    }

    killTimer = setTimeout(() => {
      if (!signalProcessGroup(proc, 'SIGKILL')) {
        finish();
      }
    }, graceMs);

    finalTimer = setTimeout(finish, graceMs + 2000);
  });
}

/**
 * Captures `count` full 1080x1920 PNG keyframes from an episode using local system Chrome CDP
 * and an ephemeral 127.0.0.1 static HTTP server.
 *
 * @param {{ episodeDir: string, outDir?: string, count?: number, safeZone?: boolean, timingPath?: string | null, env?: Record<string, string | undefined> }} options
 * @returns {Promise<{ files: string[], fontsLoaded: boolean }>}
 */
export async function captureKeyframes({
  episodeDir,
  outDir,
  count = 6,
  safeZone = false,
  timingPath = null,
  env = process.env,
} = {}) {
  if (!episodeDir || typeof episodeDir !== 'string') {
    throw new TypeError('captureKeyframes requires an episodeDir path');
  }

  const sampleCount = Number(count);
  if (!Number.isInteger(sampleCount) || sampleCount <= 0) {
    throw new RangeError(`captureKeyframes count must be a positive integer (got ${JSON.stringify(count)})`);
  }

  const chromeBin = findChromeBinary(env);
  const { meta, slug, timing } = await loadEpisodeMetaAndTiming(episodeDir, timingPath);
  const resolvedOutDir = path.resolve(outDir || path.join(REPO_ROOT, 'tmp', 'preview', slug));
  await fs.mkdir(resolvedOutDir, { recursive: true });

  const extraFiles = await collectEpisodeExtraFiles(episodeDir, slug);
  if (timingPath) {
    extraFiles['/__timing.json'] = {
      filePath: path.resolve(timingPath),
      contentType: 'application/json; charset=utf-8',
    };
  }

  const server = await startStaticServer({ rootDir: REPO_ROOT, extraFiles });

  let tmpProfile = null;
  let chromeProc = null;
  let cdp = null;

  try {
    tmpProfile = await fs.mkdtemp(path.join(os.tmpdir(), 'video16bit-chrome-'));

    const chromeArgs = [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      '--hide-scrollbars',
      '--mute-audio',
      '--remote-debugging-port=0',
      `--user-data-dir=${tmpProfile}`,
      'about:blank',
    ];

    chromeProc = spawn(chromeBin, chromeArgs, {
      stdio: ['ignore', 'ignore', 'pipe'],
      detached: process.platform !== 'win32',
    });

    const debugPort = await waitForDevToolsPort(chromeProc);
    const pageWsUrl = await discoverPageWsUrl(debugPort);
    cdp = await connectCdp(pageWsUrl);

    const runtimeErrors = [];
    cdp.on('Runtime.exceptionThrown', (params) => {
      runtimeErrors.push(formatCdpException(params?.exceptionDetails));
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: OUTPUT_WIDTH,
      height: OUTPUT_HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const playerUrl = new URL('/engine/player.html', server.url);
    playerUrl.searchParams.set('episode', slug);
    playerUrl.searchParams.set('render', '1');
    if (safeZone) {
      playerUrl.searchParams.set('safeZone', '1');
    }
    if (timingPath) {
      playerUrl.searchParams.set('timing', '/__timing.json');
    }

    let navFrameId = null;
    let navigatedToPlayer = false;
    const loadWaiter = cdp.waitForCondition((done) => {
      const offNavigated = cdp.on('Page.frameNavigated', (params) => {
        const frame = params?.frame;
        if (!frame || frame.parentId) return;
        if (isPlayerPageUrl(frame.url)) {
          navigatedToPlayer = true;
          if (!navFrameId && frame.id) {
            navFrameId = frame.id;
          }
        }
      });
      const offLoad = cdp.on('Page.loadEventFired', (params) => {
        if (navigatedToPlayer) {
          done(params);
        }
      });
      const offStopped = cdp.on('Page.frameStoppedLoading', (params) => {
        if (navigatedToPlayer && (!navFrameId || params?.frameId === navFrameId)) {
          done(params);
        }
      });
      return () => {
        offNavigated();
        offLoad();
        offStopped();
      };
    }, 'player page load', 25000);
    // Attach rejection handler early in case Page.navigate fails before we await loadWaiter.promise.
    loadWaiter.promise.catch(() => {});
    try {
      const navResult = await cdp.send('Page.navigate', { url: playerUrl.href });
      if (navResult.errorText) {
        loadWaiter.cancel();
        throw new Error(`Page.navigate failed: ${navResult.errorText}`);
      }
      if (navResult.frameId) {
        navFrameId = navResult.frameId;
      }
      await loadWaiter.promise;
    } catch (err) {
      loadWaiter.cancel();
      throw err;
    }

    const readyEval = await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        if (!window.location.pathname.endsWith('/engine/player.html')) {
          throw new Error('Unexpected page location before player bootstrap: ' + window.location.href);
        }
        if (!window.ready) throw new Error('window.ready is not defined on player page');
        await window.ready;
        return {
          duration: window.__fx?.duration ?? 0,
          fps: window.__fx?.fps ?? 30,
        };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });

    if (readyEval.exceptionDetails) {
      const extra = runtimeErrors.length > 0 ? `\nRuntime exceptions:\n${runtimeErrors.join('\n')}` : '';
      throw new Error(
        `Player bootstrap failed: ${formatCdpException(readyEval.exceptionDetails)}${extra}`,
      );
    }

    const fontCheckEval = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const fusion = document.fonts.check('12px "Fusion Pixel"');
        const vt323 = document.fonts.check('12px "VT323"');
        const faces = Array.from(document.fonts).map((f) => f.family + ':' + f.status);
        return { loaded: Boolean(fusion && vt323), fusion, vt323, faces };
      })()`,
      returnByValue: true,
    });

    if (fontCheckEval.exceptionDetails) {
      throw new Error(
        `Font verification failed: ${formatCdpException(fontCheckEval.exceptionDetails)}`,
      );
    }

    const fontResult = fontCheckEval.result?.value ?? { loaded: false };
    const fontsLoaded = Boolean(fontResult.loaded);
    if (!fontsLoaded) {
      throw new Error(
        `Bundled pixel fonts failed to load in Chrome (Fusion Pixel=${fontResult.fusion}, VT323=${fontResult.vt323}, faces=${JSON.stringify(fontResult.faces)})`,
      );
    }

    const shots = sampleKeyframeTimestamps(timing, sampleCount).map((t, i) => ({
      t,
      fileName: `keyframe-${String(i + 1).padStart(2, '0')}.png`,
    }));
    if (meta.thumbnail) {
      shots.push({ t: resolveThumbnailTime(meta.thumbnail, timing), fileName: 'thumbnail.png' });
    }
    const files = [];

    for (const { t, fileName } of shots) {
      const seekEval = await cdp.send('Runtime.evaluate', {
        expression: `(async () => {
          if (typeof window.seek !== 'function') throw new Error('window.seek is not a function');
          await Promise.resolve(window.seek(${JSON.stringify(t)}));
          await new Promise((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              clearTimeout(timer);
              resolve();
            };
            const timer = setTimeout(finish, 100);
            requestAnimationFrame(finish);
          });
          return true;
        })()`,
        awaitPromise: true,
        returnByValue: true,
      });

      if (seekEval.exceptionDetails) {
        throw new Error(
          `window.seek(${t}) failed: ${formatCdpException(seekEval.exceptionDetails)}`,
        );
      }

      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      const pngBuffer = Buffer.from(shot.data, 'base64');
      const outPath = path.join(resolvedOutDir, fileName);
      await fs.writeFile(outPath, pngBuffer);
      files.push(outPath);
    }

    return { files, fontsLoaded };
  } finally {
    if (cdp) {
      try {
        await cdp.send('Browser.close', {}, 1500);
      } catch {
        // ignore Browser.close errors during teardown
      }
      try {
        cdp.close();
      } catch {
        // ignore WebSocket close errors during teardown
      }
    }
    if (chromeProc) {
      try {
        await terminateProcess(chromeProc);
      } catch {
        // ignore process teardown errors
      }
    }
    try {
      await server.close();
    } catch {
      // ignore HTTP server close errors during teardown
    }
    if (tmpProfile) {
      try {
        await fs.rm(tmpProfile, {
          recursive: true,
          force: true,
          maxRetries: 6,
          retryDelay: 100,
        });
      } catch {
        // ignore profile cleanup errors so teardown never masks capture results
      }
    }
  }
}

export function parseCliArgs(argv) {
  let episodeDir = null;
  let outDir = null;
  let count = 6;
  let safeZone = false;
  let timingPath = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('--out requires a directory path');
      }
      outDir = next;
      i += 1;
    } else if (arg === '--count') {
      const next = argv[i + 1];
      const parsed = Number(next);
      if (!next || !Number.isInteger(parsed) || parsed <= 0) {
        throw new Error('--count requires a positive integer');
      }
      count = parsed;
      i += 1;
    } else if (arg === '--safe-zone') {
      safeZone = true;
    } else if (arg === '--timing') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('--timing requires a file path');
      }
      timingPath = next;
      i += 1;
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
      'Usage: node renderer/preview-keyframes.mjs <episodeDir> [--out <dir>] [--count 6] [--safe-zone] [--timing <path>]',
    );
  }

  return { episodeDir, outDir, count, safeZone, timingPath };
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    const result = await captureKeyframes(opts);
    process.stdout.write(
      `Captured ${result.files.length} keyframes (fontsLoaded=${result.fontsLoaded}):\n`,
    );
    for (const file of result.files) {
      process.stdout.write(`  ${file}\n`);
    }
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}
