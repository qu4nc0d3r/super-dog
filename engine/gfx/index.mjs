/**
 * Public entry point for the 16-bit Pixel-Art Graphics Toolkit (`engine/gfx/`).
 * Re-exports all pixel-art modules and provides `createGfxToolkit(buf, scratchCtx)`
 * bound to a unified `PixelBuffer(180, 320)` framebuffer.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

export {
  PALETTES,
  PALETTE_NAMES,
  getPalette,
  parseHexColor,
  rgbaToHex,
} from './palettes.mjs';

export {
  BAYER_4X4,
  ditherFill,
  PixelBuffer,
  rasterizeHardAlpha,
  rasterizePath,
} from './pixel-buffer.mjs';

export {
  drawSpriteGrid,
  selectSpriteFrame,
} from './sprites.mjs';

export {
  applyVolumeShading,
  drawGroundShadow,
  drawSolid,
  ellipsePoints,
  limbPolygons,
  makeRamp,
  smoothClosedPath,
} from './shading.mjs';

export {
  BEARDS,
  EXPRESSIONS,
  HAIR_STYLES,
  HAIR_TONES,
  ORNAMENTS,
  OUTFITS,
  POSES,
  SKIN_TONES,
  drawCharacter,
} from './characters.mjs';

export {
  CELL_MOODS,
  MOLECULE_KINDS,
  drawCell,
  drawDroplet,
  drawGasCloud,
  drawMolecule,
  drawShowerhead,
} from './props.mjs';

export {
  ORGANIC_SURFACE_KINDS,
  drawOrganicSurface,
} from './surfaces.mjs';

export {
  sampleParticleBurst,
  sampleFlowAlongPath,
  sampleFloatingFlakes,
  drawRadarPulse,
} from './particles.mjs';

export {
  computeCameraTransform,
  applyCameraToBuffer,
  drawZoomDiveTransition,
  applyGlitchRewind,
  zoomDiveScale,
} from './camera.mjs';

import {
  PixelBuffer,
  ditherFill,
  rasterizePath,
} from './pixel-buffer.mjs';
import {
  drawSpriteGrid,
  selectSpriteFrame,
} from './sprites.mjs';
import { drawOrganicSurface } from './surfaces.mjs';
import { drawGroundShadow, drawSolid } from './shading.mjs';
import { drawCharacter } from './characters.mjs';
import { drawCell, drawDroplet, drawGasCloud, drawMolecule, drawShowerhead } from './props.mjs';
import {
  sampleParticleBurst,
  sampleFlowAlongPath,
  sampleFloatingFlakes,
  drawRadarPulse,
} from './particles.mjs';
import {
  computeCameraTransform,
  applyCameraToBuffer,
  drawZoomDiveTransition,
  applyGlitchRewind,
} from './camera.mjs';

/**
 * Creates a bound 16-bit graphics toolkit targeting a unified `PixelBuffer`.
 * Episodes draw exclusively through this toolkit + `buf`, avoiding direct
 * `CanvasRenderingContext2D` pixel writes and destructive `putImageData` overwrites.
 *
 * @param {PixelBuffer} buf
 * @param {CanvasRenderingContext2D|null} [scratchCtx=null]
 */
export function createGfxToolkit(buf, scratchCtx = null) {
  if (!buf) {
    throw new Error('createGfxToolkit requires a PixelBuffer instance');
  }

  return {
    buf,
    width: buf.width,
    height: buf.height,

    clear(color = null) {
      return buf.clear(color);
    },

    setPixel(x, y, color, alphaOverride) {
      return buf.setPixel(x, y, color, alphaOverride);
    },

    blendPixel(x, y, color, alphaOverride) {
      return buf.blendPixel(x, y, color, alphaOverride);
    },

    fillRect(x, y, w, h, color, alphaOverride) {
      return buf.fillRect(x, y, w, h, color, alphaOverride);
    },

    drawLine(x0, y0, x1, y1, color, thickness = 1, alphaOverride) {
      return buf.drawLine(x0, y0, x1, y1, color, thickness, alphaOverride);
    },

    fillCircle(cx, cy, radius, color, alphaOverride) {
      return buf.fillCircle(cx, cy, radius, color, alphaOverride);
    },

    fillPolygon(points, color, alphaOverride) {
      return buf.fillPolygon(points, color, alphaOverride);
    },

    ditherFill(x, y, w, h, colorA, colorB, ratio) {
      return ditherFill(buf, x, y, w, h, colorA, colorB, ratio);
    },

    sprite(gridRows, paletteMap, x, y, options) {
      return drawSpriteGrid(buf, gridRows, paletteMap, x, y, options);
    },

    selectSpriteFrame(frames, t, fps = 6) {
      return selectSpriteFrame(frames, t, fps);
    },

    surface(kind, rect, palette, t = 0, seed = 0) {
      return drawOrganicSurface(buf, kind, rect, palette, t, seed);
    },

    solid(polygons, tone, options) {
      return drawSolid(buf, polygons, tone, options);
    },

    groundShadow(cx, cy, rx, ry, color) {
      return drawGroundShadow(buf, cx, cy, rx, ry, color);
    },

    character(options) {
      return drawCharacter(buf, options);
    },

    gasCloud(options) {
      return drawGasCloud(buf, options);
    },

    molecule(options) {
      return drawMolecule(buf, options);
    },

    droplet(options) {
      return drawDroplet(buf, options);
    },

    cell(options) {
      return drawCell(buf, options);
    },

    showerhead(options) {
      return drawShowerhead(buf, options);
    },

    rasterizePath(options) {
      return rasterizePath(buf, scratchCtx, options);
    },

    particleBurst(options) {
      return sampleParticleBurst(options);
    },

    flow(options) {
      return sampleFlowAlongPath(options);
    },

    flakes(options) {
      return sampleFloatingFlakes(options);
    },

    radarPulse(cx, cy, maxR, progress, color) {
      return drawRadarPulse(buf, cx, cy, maxR, progress, color);
    },

    createLayer(w = buf.width, h = buf.height) {
      return new PixelBuffer(w, h);
    },

    composite(subBuf, dx = 0, dy = 0, opacity = 1) {
      return buf.compositeFrom(subBuf, dx, dy, opacity);
    },

    cameraTransform(options) {
      return computeCameraTransform(options);
    },

    applyCamera(transform, bgHex = null) {
      return applyCameraToBuffer(buf, transform, bgHex);
    },

    zoomDive(progress, palette, seed = 0) {
      return drawZoomDiveTransition(buf, progress, palette, seed);
    },

    glitchRewind(frame0Pixels, progress, seed = 0) {
      return applyGlitchRewind(buf, frame0Pixels, progress, seed);
    },
  };
}
