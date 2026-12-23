/**
 * Picks the video moment used as an episode's thumbnail.
 *
 * `meta.json` may name it by scene and beat rather than by seconds, because the real timing
 * depends on how long the TTS narration turns out to be:
 *   "thumbnail": { "scene": "<scene id>", "beat": "<beat id>", "at": 0.95 }
 */

export const DEFAULT_THUMBNAIL_AT = 0.95;

function findById(items, id, kind) {
  const found = items.find((item) => item.id === id);
  if (!found) {
    throw new RangeError(
      `thumbnail: unknown ${kind} ${JSON.stringify(id)} (valid: ${items.map((item) => item.id).join(', ')})`,
    );
  }
  return found;
}

/**
 * @param {{ scene: string, beat?: string, at?: number } | null | undefined} thumbnail
 *   `beat` defaults to the scene's first beat; `at` is the 0..1 progress through that beat.
 * @param {{ totalDuration: number, scenes?: object[] }} timing
 * @returns {number} Seconds, or 25% of the episode when no thumbnail is configured.
 */
export function resolveThumbnailTime(thumbnail, timing) {
  const total = timing.totalDuration;
  if (!Number.isFinite(total) || total <= 0) return 0;

  let t = total * 0.25;
  if (thumbnail) {
    const scene = findById(timing.scenes, thumbnail.scene, 'scene');
    const beat = thumbnail.beat === undefined ? scene.beats[0] : findById(scene.beats, thumbnail.beat, 'beat');
    t = beat.start + (beat.end - beat.start) * (thumbnail.at ?? DEFAULT_THUMBNAIL_AT);
  }
  return Number(Math.max(0, Math.min(t, total - 0.05)).toFixed(3));
}
