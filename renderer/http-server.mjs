/**
 * Local ephemeral static HTTP server (127.0.0.1:0) for serving player.html,
 * ES modules, bundled fonts, and virtual/mapped files without file:// CORS errors.
 * Pure Node.js ESM (zero external dependencies).
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

export const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
});

export function getMimeType(filePath) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  return MIME_TYPES[ext] ?? 'application/octet-stream';
}

function normalizeRouteKey(routePath) {
  const trimmed = String(routePath || '').trim();
  if (!trimmed) return '/';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function hasTraversalAttempt(rawPath, decodedPath) {
  if (rawPath.includes('\0') || decodedPath.includes('\0')) {
    return true;
  }
  if (rawPath.includes('\\') || decodedPath.includes('\\')) {
    return true;
  }
  const rawSegments = rawPath.split('/');
  if (rawSegments.some((seg) => seg === '..')) {
    return true;
  }
  const decodedSegments = decodedPath.split('/');
  if (decodedSegments.some((seg) => seg === '..')) {
    return true;
  }
  return false;
}

function isInsideRoot(targetPath, rootPath) {
  if (targetPath === rootPath) return true;
  const prefix = rootPath.endsWith(path.sep) ? rootPath : `${rootPath}${path.sep}`;
  return targetPath.startsWith(prefix);
}

function sendText(res, statusCode, message, isHead = false) {
  const body = Buffer.from(message, 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  if (isHead) {
    res.end();
  } else {
    res.end(body);
  }
}

async function resolveExtraFile(routeKey, entry) {
  if (Buffer.isBuffer(entry)) {
    return { body: entry, contentType: getMimeType(routeKey) };
  }
  if (entry instanceof Uint8Array) {
    return { body: Buffer.from(entry), contentType: getMimeType(routeKey) };
  }
  if (typeof entry === 'string') {
    return { body: Buffer.from(entry, 'utf8'), contentType: getMimeType(routeKey) };
  }
  if (entry && typeof entry === 'object') {
    if (typeof entry.filePath === 'string') {
      const body = await fs.readFile(entry.filePath);
      const contentType =
        entry.contentType ??
        (path.extname(entry.filePath) ? getMimeType(entry.filePath) : getMimeType(routeKey));
      return { body, contentType };
    }
    if (entry.content !== undefined) {
      const body = Buffer.isBuffer(entry.content)
        ? entry.content
        : entry.content instanceof Uint8Array
          ? Buffer.from(entry.content)
          : Buffer.from(String(entry.content), 'utf8');
      const contentType = entry.contentType ?? getMimeType(routeKey);
      return { body, contentType };
    }
  }
  throw new TypeError(`Unsupported extraFiles entry for route "${routeKey}"`);
}

/**
 * Starts an ephemeral static HTTP server bound strictly to 127.0.0.1:0.
 *
 * @param {{ rootDir: string, extraFiles?: Record<string, string | Buffer | Uint8Array | { filePath: string, contentType?: string } | { content: string | Buffer | Uint8Array, contentType?: string }> }} options
 * @returns {Promise<{ url: string, port: number, close: () => Promise<void> }>}
 */
export async function startStaticServer({ rootDir, extraFiles = {} } = {}) {
  if (!rootDir || typeof rootDir !== 'string') {
    throw new TypeError('startStaticServer requires a rootDir string');
  }

  const realRootDir = await fs.realpath(path.resolve(rootDir));
  const virtualRoutes = new Map();
  for (const [key, value] of Object.entries(extraFiles ?? {})) {
    virtualRoutes.set(normalizeRouteKey(key), value);
  }

  const server = http.createServer(async (req, res) => {
    const method = (req.method || 'GET').toUpperCase();
    const isHead = method === 'HEAD';

    try {
      if (method !== 'GET' && !isHead) {
        res.writeHead(405, {
          Allow: 'GET, HEAD',
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end('Method Not Allowed');
        return;
      }

      const rawUrl = req.url || '/';
      const queryIdx = rawUrl.indexOf('?');
      const hashIdx = rawUrl.indexOf('#');
      let cutIdx = rawUrl.length;
      if (queryIdx !== -1 && queryIdx < cutIdx) cutIdx = queryIdx;
      if (hashIdx !== -1 && hashIdx < cutIdx) cutIdx = hashIdx;
      const rawPath = rawUrl.slice(0, cutIdx) || '/';

      let decodedPath;
      try {
        decodedPath = decodeURIComponent(rawPath);
      } catch {
        sendText(res, 400, 'Bad Request', isHead);
        return;
      }

      if (hasTraversalAttempt(rawPath, decodedPath)) {
        sendText(res, 403, 'Forbidden', isHead);
        return;
      }

      const normalizedRoute = normalizeRouteKey(decodedPath);

      if (virtualRoutes.has(normalizedRoute)) {
        try {
          const { body, contentType } = await resolveExtraFile(
            normalizedRoute,
            virtualRoutes.get(normalizedRoute),
          );
          res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Length': body.length,
            'Cache-Control': 'no-store',
          });
          if (isHead) {
            res.end();
          } else {
            res.end(body);
          }
        } catch (err) {
          if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
            sendText(res, 404, 'Not Found', isHead);
          } else {
            sendText(res, 500, 'Internal Server Error', isHead);
          }
        }
        return;
      }

      const relativeSubpath = normalizedRoute.replace(/^\/+/, '');
      const candidatePath = path.resolve(realRootDir, relativeSubpath);
      if (!isInsideRoot(candidatePath, realRootDir)) {
        sendText(res, 403, 'Forbidden', isHead);
        return;
      }

      let targetPath = candidatePath;
      try {
        let stat = await fs.stat(targetPath);
        if (stat.isDirectory()) {
          targetPath = path.join(targetPath, 'index.html');
          stat = await fs.stat(targetPath);
        }
        if (!stat.isFile()) {
          sendText(res, 404, 'Not Found', isHead);
          return;
        }

        const realTargetPath = await fs.realpath(targetPath);
        if (!isInsideRoot(realTargetPath, realRootDir)) {
          sendText(res, 403, 'Forbidden', isHead);
          return;
        }

        const body = await fs.readFile(realTargetPath);
        res.writeHead(200, {
          'Content-Type': getMimeType(realTargetPath),
          'Content-Length': body.length,
          'Cache-Control': 'no-store',
        });
        if (isHead) {
          res.end();
        } else {
          res.end(body);
        }
      } catch (err) {
        if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
          sendText(res, 404, 'Not Found', isHead);
        } else if (err && err.code === 'EACCES') {
          sendText(res, 403, 'Forbidden', isHead);
        } else {
          sendText(res, 500, 'Internal Server Error', isHead);
        }
      }
    } catch {
      if (!res.headersSent) {
        sendText(res, 500, 'Internal Server Error', isHead);
      } else {
        res.destroy();
      }
    }
  });

  await new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(0, '127.0.0.1');
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral TCP port on 127.0.0.1');
  }

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    await new Promise((resolve, reject) => {
      server.close((err) => {
        if (err && err.code !== 'ERR_SERVER_NOT_RUNNING') {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }

  return {
    url: `http://127.0.0.1:${addr.port}`,
    port: addr.port,
    close,
  };
}
