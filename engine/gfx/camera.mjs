/**
 * Pure stateless camera transforms, nearest-neighbor buffer zoom/pan,
 * radial speed-line zoom-dive transition, and VHS/CRT glitch rewind loop.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import { DEFAULT_FPS } from '../core/constants.mjs';
import { seededValue } from '../core/random.mjs';
import { clamp, easeInCubic } from '../core/easing.mjs';
import { getPalette, parseHexColor } from './palettes.mjs';
import { BAYER_4X4 } from './pixel-buffer.mjs';

/**
 * Computes a deterministic camera transform purely from (t, seed).
 * @param {{ zoom?: number, panX?: number, panY?: number, shakeAmp?: number, t?: number, seed?: number|string }} [opts]
 * @returns {{ scale: number, tx: number, ty: number }}
 */
export function computeCameraTransform({
  zoom = 1,
  panX = 0,
  panY = 0,
  shakeAmp = 0,
  t = 0,
  seed = 0,
} = {}) {
  const scale = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const amp = Number.isFinite(shakeAmp) && shakeAmp > 0 ? shakeAmp : 0;
  const time = Number.isFinite(t) ? t : 0;

  let shakeX = 0;
  let shakeY = 0;
  if (amp > 0) {
    const tick = Math.floor(time * DEFAULT_FPS);
    shakeX = (seededValue(seed, tick * 2 + 0) * 2 - 1) * amp;
    shakeY = (seededValue(seed, tick * 2 + 1) * 2 - 1) * amp;
  }

  return {
    scale,
    tx: (Number.isFinite(panX) ? panX : 0) + shakeX,
    ty: (Number.isFinite(panY) ? panY : 0) + shakeY,
  };
}

/**
 * Applies a nearest-neighbor zoom/pan transform in-place onto a PixelBuffer.
 * Uses strict nearest-neighbor sampling to preserve razor-sharp 16-bit pixels.
 * @param {import('./pixel-buffer.mjs').PixelBuffer} buf
 * @param {{ scale?: number, tx?: number, ty?: number }} transform
 * @param {string|number[]|null} [bgHex=null]
 * @returns {import('./pixel-buffer.mjs').PixelBuffer}
 */
export function applyCameraToBuffer(buf, transform, bgHex = null) {
  if (!buf || !transform) return buf;
  const scale = Number.isFinite(transform.scale) && transform.scale > 0 ? transform.scale : 1;
  const tx = Number.isFinite(transform.tx) ? transform.tx : 0;
  const ty = Number.isFinite(transform.ty) ? transform.ty : 0;

  if (scale === 1 && tx === 0 && ty === 0) {
    return buf;
  }

  const w = buf.width;
  const h = buf.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const src = buf.snapshot();
  const dst = buf.data;
  const [br, bg, bb, ba] = bgHex ? parseHexColor(bgHex) : [0, 0, 0, 0];
  const invScale = 1 / scale;

  for (let y = 0; y < h; y += 1) {
    const sy = Math.floor((y + 0.5 - cy - ty) * invScale + cy);
    const outOfY = sy < 0 || sy >= h;
    let dIdx = y * w * 4;
    for (let x = 0; x < w; x += 1) {
      if (outOfY) {
        dst[dIdx] = br;
        dst[dIdx + 1] = bg;
        dst[dIdx + 2] = bb;
        dst[dIdx + 3] = ba;
      } else {
        const sx = Math.floor((x + 0.5 - cx - tx) * invScale + cx);
        if (sx >= 0 && sx < w) {
          const sIdx = (sy * w + sx) * 4;
          dst[dIdx] = src[sIdx];
          dst[dIdx + 1] = src[sIdx + 1];
          dst[dIdx + 2] = src[sIdx + 2];
          dst[dIdx + 3] = src[sIdx + 3];
        } else {
          dst[dIdx] = br;
          dst[dIdx + 1] = bg;
          dst[dIdx + 2] = bb;
          dst[dIdx + 3] = ba;
        }
      }
      dIdx += 4;
    }
  }
  return buf;
}

/** Camera scale of the zoom dive at `progress`, shared by every layer it moves. */
export function zoomDiveScale(progress) {
  return 1 + easeInCubic(progress) * 1.15;
}

/**
 * Renders a kinetic 16-bit radial speed-line zoom-dive transition onto `buf`.
 * Pure deterministic function of (progress, seed).
 * @param {import('./pixel-buffer.mjs').PixelBuffer} buf
 * @param {number} progress - Normalized transition progress in [0, 1].
 * @param {string|object} palette
 * @param {number|string} [seed=0]
 * @returns {import('./pixel-buffer.mjs').PixelBuffer}
 */
export function drawZoomDiveTransition(buf, progress, palette, seed = 0) {
  if (!buf) return buf;
  const p = clamp(Number(progress) || 0, 0, 1);
  if (p <= 0 || p >= 1) return buf;

  const pal = getPalette(palette);
  const w = buf.width;
  const h = buf.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxDist = Math.hypot(cx, cy) + 4;
  const intensity = Math.sin(p * Math.PI);

  // Subtle nearest-neighbor zoom-in on underlying scene content
  const diveScale = zoomDiveScale(p);
  applyCameraToBuffer(buf, { scale: diveScale, tx: 0, ty: 0 }, pal.bgDark);

  // Bayer-dithered outer tunnel vignette framing the dive
  const vignetteColors = parseHexColor(pal.bgDark);
  const data = buf.data;
  for (let y = 0; y < h; y += 1) {
    const dy = y - cy;
    const bayerRow = BAYER_4X4[y & 3];
    for (let x = 0; x < w; x += 1) {
      const dx = x - cx;
      const normR = Math.hypot(dx, dy) / maxDist;
      const edgeWeight = clamp((normR - 0.32) / 0.68, 0, 1) * intensity * 0.85;
      if (edgeWeight > 0 && bayerRow[x & 3] < edgeWeight * 16) {
        const idx = (y * w + x) * 4;
        data[idx] = vignetteColors[0];
        data[idx + 1] = vignetteColors[1];
        data[idx + 2] = vignetteColors[2];
        data[idx + 3] = 255;
      }
    }
  }

  // Crisp 16-bit radial speed-lines converging toward the dive center
  const rayCount = 44;
  const tick = Math.floor(p * 18);
  const rayColors = [
    pal.accent,
    pal.tones.highlight.highlight,
    pal.tones.primary.highlight,
    pal.outline,
  ];

  for (let i = 0; i < rayCount; i += 1) {
    const baseAngle = (i / rayCount) * Math.PI * 2;
    const angleJitter = (seededValue(seed, i * 5 + 0) - 0.5) * (Math.PI / rayCount);
    const angle = baseAngle + angleJitter;

    const pulsePhase = seededValue(seed, tick * 61 + i * 5 + 1);
    const innerR = (10 + pulsePhase * 34) * (1.25 - intensity * 0.72);
    const outerR = maxDist;
    const thickness = seededValue(seed, i * 5 + 2) > 0.72 ? 2 : 1;
    const colorIdx = Math.floor(seededValue(seed, tick * 31 + i * 5 + 3) * rayColors.length);
    const color = rayColors[colorIdx % rayColors.length];

    const x0 = cx + Math.cos(angle) * innerR;
    const y0 = cy + Math.sin(angle) * innerR;
    const x1 = cx + Math.cos(angle) * outerR;
    const y1 = cy + Math.sin(angle) * outerR;
    buf.drawLine(x0, y0, x1, y1, color, thickness);
  }

  return buf;
}

/**
 * Applies a deterministic 16-bit CRT/VHS glitch rewind effect transitioning `buf`
 * into `frame0Pixels`. Strictly converges byte-identically to `frame0Pixels` at `progress >= 1.0`.
 * @param {import('./pixel-buffer.mjs').PixelBuffer} buf
 * @param {Uint8ClampedArray|import('./pixel-buffer.mjs').PixelBuffer} frame0Pixels
 * @param {number} progress - Normalized progress in [0, 1].
 * @param {number|string} [seed=0]
 * @param {number} [scale=1] - Layer pixels per pixel-art pixel (2 on the fine layer), so tears line up.
 * @returns {import('./pixel-buffer.mjs').PixelBuffer}
 */
export function applyGlitchRewind(buf, frame0Pixels, progress, seed = 0, scale = 1) {
  if (!buf || !frame0Pixels) return buf;
  const target = frame0Pixels.data instanceof Uint8ClampedArray ? frame0Pixels.data : frame0Pixels;
  if (target.length !== buf.data.length) {
    return buf;
  }

  const p = clamp(Number(progress) || 0, 0, 1);
  if (p <= 0) {
    return buf;
  }
  if (p >= 1) {
    buf.data.set(target);
    return buf;
  }

  const w = buf.width;
  const h = buf.height;
  const src = buf.snapshot();
  const dst = buf.data;
  const intensity = Math.sin(p * Math.PI);
  const tick = Math.floor(p * 24);
  const trackingBarY = Math.floor(((1 - p * 1.8) % 1 + 1) % 1 * h);
  const sliceH = Math.max(4, Math.floor(h / scale / 28)) * scale;
  const chromaOffset = Math.max(1, Math.round(3 * intensity)) * scale;

  for (let y = 0; y < h; y += 1) {
    const sliceIdx = Math.floor(y / sliceH);
    const sliceRoll = seededValue(seed, tick * 131 + sliceIdx * 5 + 0);
    const useTarget = sliceRoll < p;
    const baseSrc = useTarget ? target : src;

    const shiftNorm = seededValue(seed, tick * 131 + sliceIdx * 5 + 1) * 2 - 1;
    const activeTear = seededValue(seed, tick * 131 + sliceIdx * 5 + 2) < 0.45 + intensity * 0.4;
    const shiftX = activeTear ? Math.round(shiftNorm * 22 * intensity) * scale : 0;

    const inTrackingBar = Math.abs(y - trackingBarY) <= 2 * scale;
    const scanlineDarken = (y & 3) === 0 ? 1 - 0.14 * intensity : 1;

    for (let x = 0; x < w; x += 1) {
      const dIdx = (y * w + x) * 4;

      if (inTrackingBar && seededValue(seed, tick * 997 + y * w + x) > 0.35) {
        const bright = seededValue(seed, tick * 313 + x) > 0.45 ? 235 : 55;
        dst[dIdx] = bright;
        dst[dIdx + 1] = Math.min(255, bright + 15);
        dst[dIdx + 2] = 255;
        dst[dIdx + 3] = 255;
        continue;
      }

      const sx = (((x + shiftX) % w) + w) % w;
      const sxR = (((sx + chromaOffset) % w) + w) % w;
      const sxB = (((sx - chromaOffset) % w) + w) % w;

      const idxG = (y * w + sx) * 4;
      const idxR = (y * w + sxR) * 4;
      const idxB = (y * w + sxB) * 4;

      dst[dIdx] = Math.round(baseSrc[idxR] * scanlineDarken);
      dst[dIdx + 1] = Math.round(baseSrc[idxG + 1] * scanlineDarken);
      dst[dIdx + 2] = Math.round(baseSrc[idxB + 2] * scanlineDarken);
      dst[dIdx + 3] = baseSrc[idxG + 3];
    }
  }

  return buf;
}
