/**
 * Fingerprint of an episode's committed source, stored in `timing.json` at render time so the
 * site builder can tell whether a released timing manifest still matches the current scenes.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * @param {string} episodeDir
 * @returns {Promise<string>} SHA-256 hex digest of `meta.json` + `scenes.mjs`
 */
export async function hashEpisodeSource(episodeDir) {
  const hash = createHash('sha256');
  for (const name of ['meta.json', 'scenes.mjs']) {
    const bytes = await fs.readFile(path.join(episodeDir, name));
    hash.update(`${name}:${bytes.length}\n`).update(bytes);
  }
  return hash.digest('hex');
}
