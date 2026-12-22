/**
 * Multi-frame ASCII pixel-art sprite renderer and deterministic frame selector.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import { PixelBuffer } from './pixel-buffer.mjs';

/**
 * Renders an ASCII matrix sprite into a PixelBuffer using a character-to-hex palette map.
 * Characters '.' and ' ' (or unmapped keys) are treated as transparent.
 * When outlineHex is provided, renders into an isolated child layer, applies 1px auto-outline,
 * and alpha-composites non-destructively onto buf.
 *
 * @param {PixelBuffer} buf
 * @param {string[]} gridRows
 * @param {Record<string, string|number[]|null>} paletteMap
 * @param {number} x
 * @param {number} y
 * @param {{ scale?: number, flipX?: boolean, flipY?: boolean, outlineHex?: string|null }} [options]
 * @returns {PixelBuffer}
 */
export function drawSpriteGrid(
  buf,
  gridRows,
  paletteMap,
  x,
  y,
  { scale = 1, flipX = false, flipY = false, outlineHex = null } = {},
) {
  if (!buf || !Array.isArray(gridRows) || gridRows.length === 0 || !paletteMap) {
    return buf;
  }

  const rows = gridRows.length;
  let cols = 0;
  for (let r = 0; r < rows; r += 1) {
    const rowStr = gridRows[r];
    if (typeof rowStr === 'string' && rowStr.length > cols) {
      cols = rowStr.length;
    }
  }
  if (cols === 0) return buf;

  const s = Math.max(1, Math.floor(Number(scale) || 1));
  const baseX = Math.floor(x);
  const baseY = Math.floor(y);

  const renderInto = (target, offsetX, offsetY) => {
    for (let r = 0; r < rows; r += 1) {
      const srcRowIdx = flipY ? rows - 1 - r : r;
      const rowStr = gridRows[srcRowIdx];
      if (typeof rowStr !== 'string') continue;

      for (let c = 0; c < cols; c += 1) {
        const srcColIdx = flipX ? cols - 1 - c : c;
        const ch = srcColIdx < rowStr.length ? rowStr[srcColIdx] : '.';
        if (ch === '.' || ch === ' ') continue;
        const color = paletteMap[ch];
        if (!color || color === 'transparent') continue;
        target.fillRect(offsetX + c * s, offsetY + r * s, s, s, color);
      }
    }
  };

  if (outlineHex) {
    const pad = 1;
    const layer = new PixelBuffer(cols * s + pad * 2, rows * s + pad * 2);
    renderInto(layer, pad, pad);
    layer.applyAutoOutline(outlineHex);
    buf.compositeFrom(layer, baseX - pad, baseY - pad);
  } else {
    renderInto(buf, baseX, baseY);
  }

  return buf;
}

/**
 * Pure, stateless sprite animation frame selector from (frames, t, fps).
 * @template T
 * @param {T[]} frames
 * @param {number} t
 * @param {number} [fps=6]
 * @returns {T|null}
 */
export function selectSpriteFrame(frames, t, fps = 6) {
  if (!Array.isArray(frames) || frames.length === 0) {
    return null;
  }
  if (frames.length === 1) {
    return frames[0];
  }
  const rate = Number.isFinite(fps) && fps > 0 ? fps : 6;
  const time = Number.isFinite(t) ? t : 0;
  const rawIdx = Math.floor(time * rate);
  const idx = ((rawIdx % frames.length) + frames.length) % frames.length;
  return frames[idx];
}
