/**
 * Shorts Safe Zone bounds, coordinate-space validators, and diagnostic overlay.
 * Enforces TikTok / Reels / YouTube Shorts UI margins on 1080x1920 (and 360x640 text grid).
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import {
  OUTPUT_WIDTH,
  OUTPUT_HEIGHT,
  PIXEL_WIDTH,
  PIXEL_HEIGHT,
  TEXT_WIDTH,
  TEXT_HEIGHT,
} from '../core/constants.mjs';

export {
  OUTPUT_WIDTH,
  OUTPUT_HEIGHT,
  PIXEL_WIDTH,
  PIXEL_HEIGHT,
  TEXT_WIDTH,
  TEXT_HEIGHT,
};

/** Safe Zone bounds in final 1080x1920 output space (top >= 180, bottom <= 1500, left >= 48, right <= 920). */
export const SAFE_ZONE = Object.freeze({
  left: 48,
  top: 180,
  right: 920,
  bottom: 1500,
});

/** Safe Zone bounds in 360x640 text-layer space (scales exact 3x to 1080x1920 inside SAFE_ZONE). */
export const SAFE_ZONE_TEXT = Object.freeze({
  left: 16,
  top: 60,
  right: 306,
  bottom: 500,
});

/** Safe Zone bounds in 180x320 pixel-art space (scales exact 6x to 1080x1920 inside SAFE_ZONE). */
export const SAFE_ZONE_PIXEL = Object.freeze({
  left: 8,
  top: 30,
  right: 153,
  bottom: 250,
});

/**
 * Like / comment / share column shown over the lower right of a Reel, in 360x640 text space
 * (x >= 852, y >= 1152 on 1080x1920). Text must stay left of it.
 */
export const REEL_BUTTONS_TEXT = Object.freeze({ left: 284, top: 384 });

function getBoundsForSpace(space) {
  if (space === 'output') return SAFE_ZONE;
  if (space === 'text') return SAFE_ZONE_TEXT;
  if (space === 'pixel') return SAFE_ZONE_PIXEL;
  throw new RangeError(`Unknown safe-zone coordinate space "${String(space)}". Expected "output", "text", or "pixel".`);
}

/**
 * Checks whether a rectangle lies completely inside the Shorts Safe Zone.
 * Accepts `{ x, y, w, h }`, `{ x, y, width, height }`, or `{ left, top, right, bottom }`.
 *
 * @param {{ x?: number, y?: number, w?: number, h?: number, width?: number, height?: number, left?: number, top?: number, right?: number, bottom?: number }|null|undefined} rect
 * @param {'output'|'text'|'pixel'} [space='output']
 * @returns {boolean}
 */
export function isRectInsideSafeZone(rect, space = 'output') {
  const bounds = getBoundsForSpace(space);
  if (!rect || typeof rect !== 'object') {
    return false;
  }

  let left;
  let top;
  let right;
  let bottom;

  if (
    rect.left !== undefined &&
    rect.top !== undefined &&
    rect.right !== undefined &&
    rect.bottom !== undefined
  ) {
    left = Number(rect.left);
    top = Number(rect.top);
    right = Number(rect.right);
    bottom = Number(rect.bottom);
  } else {
    left = Number(rect.x);
    top = Number(rect.y);
    const w = Number(rect.w ?? rect.width);
    const h = Number(rect.h ?? rect.height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 0 || h < 0) {
      return false;
    }
    right = left + w;
    bottom = top + h;
  }

  if (
    !Number.isFinite(left) ||
    !Number.isFinite(top) ||
    !Number.isFinite(right) ||
    !Number.isFinite(bottom) ||
    right < left ||
    bottom < top
  ) {
    return false;
  }

  return (
    left >= bounds.left &&
    top >= bounds.top &&
    right <= bounds.right &&
    bottom <= bounds.bottom
  );
}

/**
 * Draws a translucent Shorts Safe Zone diagnostic overlay onto the 360x640 text canvas.
 * Shades the 4 platform-obscured exclusion margins and outlines the active Safe Zone.
 *
 * @param {CanvasRenderingContext2D} textCtx
 */
export function drawSafeZoneOverlay(textCtx) {
  if (!textCtx) return;

  const { left, top, right, bottom } = SAFE_ZONE_TEXT;
  const safeW = right - left;
  const safeH = bottom - top;

  if (typeof textCtx.save === 'function') textCtx.save();
  try {
    // Translucent magenta-red shading over platform UI exclusion zones
    textCtx.fillStyle = 'rgba(255, 48, 96, 0.24)';
    textCtx.fillRect(0, 0, TEXT_WIDTH, top);
    textCtx.fillRect(0, bottom, TEXT_WIDTH, TEXT_HEIGHT - bottom);
    textCtx.fillRect(0, top, left, safeH);
    textCtx.fillRect(right, top, TEXT_WIDTH - right, safeH);

    textCtx.fillRect(REEL_BUTTONS_TEXT.left, REEL_BUTTONS_TEXT.top, right - REEL_BUTTONS_TEXT.left, bottom - REEL_BUTTONS_TEXT.top);

    // Crisp dashed Safe Zone perimeter frame
    if (typeof textCtx.setLineDash === 'function') {
      textCtx.setLineDash([4, 3]);
    }
    textCtx.strokeStyle = '#00ffaa';
    textCtx.lineWidth = 1;
    textCtx.strokeRect(left + 0.5, top + 0.5, safeW - 1, safeH - 1);
    if (typeof textCtx.setLineDash === 'function') {
      textCtx.setLineDash([]);
    }

    // Compact labels strictly inside exclusion bands for visual QA
    textCtx.font = "12px 'VT323', monospace";
    textCtx.textBaseline = 'top';
    textCtx.textAlign = 'left';
    textCtx.fillStyle = '#00ffaa';
    textCtx.fillText('SAFE ZONE 1080x1920', left, Math.max(4, top - 14));

    textCtx.fillStyle = 'rgba(255, 190, 205, 0.9)';
    textCtx.fillText('CAPTION / CTA ZONE', left, bottom + 6);
    textCtx.fillText('UI', right + 6, top + 6);
  } finally {
    if (typeof textCtx.restore === 'function') textCtx.restore();
  }
}
