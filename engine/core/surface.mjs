/**
 * Dual-grid stage compositor managing internal 180x320 pixel/scratch surfaces
 * and 360x640 text surface, upscaling integer 6x and 3x onto 1080x1920 with
 * strict nearest-neighbor rendering (`imageSmoothingEnabled = false`).
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import {
  OUTPUT_WIDTH,
  OUTPUT_HEIGHT,
  PIXEL_WIDTH,
  PIXEL_HEIGHT,
  TEXT_WIDTH,
  TEXT_HEIGHT,
} from './constants.mjs';

function disableSmoothing(ctx) {
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }
}

function defaultCreateCanvas(outputCanvas, width, height) {
  const doc = outputCanvas?.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  if (doc && typeof doc.createElement === 'function') {
    const canvas = doc.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  throw new Error('createStageCompositor could not construct offscreen canvases in this environment');
}

/**
 * Creates the unified stage compositor bound to an output 1080x1920 canvas:
 * - `pixelCanvas` (180x320): receives ONE blit per seek(t) from PixelBuffer, upscales 6x.
 * - `scratchCanvas` (180x320): offscreen vector path scratchpad for `rasterizePath`.
 * - `fineCanvas` (360x640): optional character portraits between pixel art and UI, upscales 3x.
 * - `textCanvas` (360x640): receives callouts, HUD, JRPG dialogue, and optional Safe Zone overlay, upscales 3x.
 *
 * @param {HTMLCanvasElement|object} outputCanvas
 * @param {{ createCanvas?: (w: number, h: number) => HTMLCanvasElement|object }} [options]
 */
export function createStageCompositor(outputCanvas, { createCanvas } = {}) {
  if (!outputCanvas || typeof outputCanvas.getContext !== 'function') {
    throw new Error('createStageCompositor requires an outputCanvas with getContext("2d")');
  }

  outputCanvas.width = OUTPUT_WIDTH;
  outputCanvas.height = OUTPUT_HEIGHT;

  const makeCanvas =
    typeof createCanvas === 'function'
      ? (w, h) => {
          const c = createCanvas(w, h);
          c.width = w;
          c.height = h;
          return c;
        }
      : (w, h) => defaultCreateCanvas(outputCanvas, w, h);

  const pixelCanvas = makeCanvas(PIXEL_WIDTH, PIXEL_HEIGHT);
  const scratchCanvas = makeCanvas(PIXEL_WIDTH, PIXEL_HEIGHT);
  const fineCanvas = makeCanvas(TEXT_WIDTH, TEXT_HEIGHT);
  const textCanvas = makeCanvas(TEXT_WIDTH, TEXT_HEIGHT);

  const outputCtx = outputCanvas.getContext('2d');
  const pixelCtx = pixelCanvas.getContext('2d');
  const scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  const fineCtx = fineCanvas.getContext('2d');
  const textCtx = textCanvas.getContext('2d');

  disableSmoothing(outputCtx);
  disableSmoothing(pixelCtx);
  disableSmoothing(scratchCtx);
  disableSmoothing(fineCtx);
  disableSmoothing(textCtx);

  function clearText() {
    if (textCtx && typeof textCtx.clearRect === 'function') {
      textCtx.clearRect(0, 0, TEXT_WIDTH, TEXT_HEIGHT);
    }
  }

  function clearScratch() {
    if (scratchCtx && typeof scratchCtx.clearRect === 'function') {
      scratchCtx.clearRect(0, 0, PIXEL_WIDTH, PIXEL_HEIGHT);
    }
  }

  /** Pass `fine: true` only when this frame's portraits were blitted onto `fineCtx`. */
  function composite({ fine = false } = {}) {
    disableSmoothing(outputCtx);
    outputCtx.clearRect(0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);
    // Exact 6x integer upscale (180x320 -> 1080x1920)
    outputCtx.drawImage(
      pixelCanvas,
      0,
      0,
      PIXEL_WIDTH,
      PIXEL_HEIGHT,
      0,
      0,
      OUTPUT_WIDTH,
      OUTPUT_HEIGHT,
    );
    // Exact 3x integer upscale (360x640 -> 1080x1920)
    for (const layer of fine ? [fineCanvas, textCanvas] : [textCanvas]) {
      outputCtx.drawImage(layer, 0, 0, TEXT_WIDTH, TEXT_HEIGHT, 0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);
    }
  }

  return {
    outputCanvas,
    outputCtx,
    pixelCanvas,
    pixelCtx,
    scratchCanvas,
    scratchCtx,
    fineCanvas,
    fineCtx,
    textCanvas,
    textCtx,
    clearText,
    clearScratch,
    composite,
  };
}
