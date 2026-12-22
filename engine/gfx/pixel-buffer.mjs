/**
 * Unified 180x320 PixelBuffer framebuffer, Bayer 4x4 dithering, 1px auto-outline,
 * directional 3-tone shading, and hard-alpha vector path rasterizer.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import { PIXEL_WIDTH, PIXEL_HEIGHT } from '../core/constants.mjs';
import { clamp } from '../core/easing.mjs';
import { parseHexColor } from './palettes.mjs';

export const BAYER_4X4 = Object.freeze([
  Object.freeze([0, 8, 2, 10]),
  Object.freeze([12, 4, 14, 6]),
  Object.freeze([3, 11, 1, 9]),
  Object.freeze([15, 7, 13, 5]),
]);

function resolveAlpha(parsedAlpha, alphaOverride) {
  if (alphaOverride === undefined || alphaOverride === null) {
    return parsedAlpha;
  }
  const n = Number(alphaOverride);
  if (!Number.isFinite(n)) return parsedAlpha;
  if (n <= 0) return 0;
  if (n <= 1) return Math.round(n * 255);
  if (n >= 255) return 255;
  return Math.round(n);
}

function blendRgbaInto(data, idx, sr, sg, sb, sa) {
  if (sa <= 0) return;
  if (sa >= 255) {
    data[idx] = sr;
    data[idx + 1] = sg;
    data[idx + 2] = sb;
    data[idx + 3] = 255;
    return;
  }
  const da = data[idx + 3];
  if (da === 0) {
    data[idx] = sr;
    data[idx + 1] = sg;
    data[idx + 2] = sb;
    data[idx + 3] = sa;
    return;
  }
  const srcA = sa / 255;
  const dstA = da / 255;
  const invSrcA = 1 - srcA;
  const outA = srcA + dstA * invSrcA;
  if (outA <= 0) return;

  data[idx] = Math.round((sr * srcA + data[idx] * dstA * invSrcA) / outA);
  data[idx + 1] = Math.round((sg * srcA + data[idx + 1] * dstA * invSrcA) / outA);
  data[idx + 2] = Math.round((sb * srcA + data[idx + 2] * dstA * invSrcA) / outA);
  data[idx + 3] = Math.round(outA * 255);
}

/**
 * Pure Uint8ClampedArray RGBA framebuffer for crisp 16-bit pixel art.
 */
export class PixelBuffer {
  /**
   * @param {number} [width=PIXEL_WIDTH]
   * @param {number} [height=PIXEL_HEIGHT]
   */
  constructor(width = PIXEL_WIDTH, height = PIXEL_HEIGHT) {
    const w = Math.max(1, Math.floor(Number(width) || PIXEL_WIDTH));
    const h = Math.max(1, Math.floor(Number(height) || PIXEL_HEIGHT));
    this.width = w;
    this.height = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  /**
   * Clears the buffer to transparent (no color) or a solid fill color.
   * @param {string|number[]|null} [color=null]
   * @returns {this}
   */
  clear(color = null) {
    if (color == null || color === '' || color === 'transparent') {
      this.data.fill(0);
      return this;
    }
    const [r, g, b, a] = parseHexColor(color);
    const data = this.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
    return this;
  }

  /**
   * Reads [r, g, b, a] at integer pixel coordinate (x, y).
   * @param {number} x
   * @param {number} y
   * @returns {[number, number, number, number]}
   */
  getPixel(x, y) {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) {
      return [0, 0, 0, 0];
    }
    const idx = (py * this.width + px) * 4;
    return [this.data[idx], this.data[idx + 1], this.data[idx + 2], this.data[idx + 3]];
  }

  /**
   * Overwrites a single pixel without blending.
   * @param {number} x
   * @param {number} y
   * @param {string|number[]} color
   * @param {number} [alphaOverride]
   * @returns {this}
   */
  setPixel(x, y, color, alphaOverride) {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) {
      return this;
    }
    const [r, g, b, pa] = parseHexColor(color);
    const a = resolveAlpha(pa, alphaOverride);
    const idx = (py * this.width + px) * 4;
    this.data[idx] = r;
    this.data[idx + 1] = g;
    this.data[idx + 2] = b;
    this.data[idx + 3] = a;
    return this;
  }

  /**
   * Alpha-over blends a single pixel onto the existing buffer pixel.
   * @param {number} x
   * @param {number} y
   * @param {string|number[]} color
   * @param {number} [alphaOverride]
   * @returns {this}
   */
  blendPixel(x, y, color, alphaOverride) {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) {
      return this;
    }
    const [r, g, b, pa] = parseHexColor(color);
    const a = resolveAlpha(pa, alphaOverride);
    const idx = (py * this.width + px) * 4;
    blendRgbaInto(this.data, idx, r, g, b, a);
    return this;
  }

  /**
   * Fills a clipped integer rectangle (blends when alpha < 255).
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @param {string|number[]} color
   * @param {number} [alphaOverride]
   * @returns {this}
   */
  fillRect(x, y, w, h, color, alphaOverride) {
    if (w <= 0 || h <= 0) return this;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x + w));
    const y1 = Math.min(this.height, Math.floor(y + h));
    if (x0 >= x1 || y0 >= y1) return this;

    const [r, g, b, pa] = parseHexColor(color);
    const a = resolveAlpha(pa, alphaOverride);
    if (a <= 0) return this;

    const data = this.data;
    const width = this.width;
    if (a >= 255) {
      for (let py = y0; py < y1; py += 1) {
        let idx = (py * width + x0) * 4;
        for (let px = x0; px < x1; px += 1) {
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
          idx += 4;
        }
      }
    } else {
      for (let py = y0; py < y1; py += 1) {
        let idx = (py * width + x0) * 4;
        for (let px = x0; px < x1; px += 1) {
          blendRgbaInto(data, idx, r, g, b, a);
          idx += 4;
        }
      }
    }
    return this;
  }

  /**
   * Draws a crisp Bresenham pixel line with optional pixel brush thickness.
   * @param {number} x0
   * @param {number} y0
   * @param {number} x1
   * @param {number} y1
   * @param {string|number[]} color
   * @param {number} [thickness=1]
   * @param {number} [alphaOverride]
   * @returns {this}
   */
  drawLine(x0, y0, x1, y1, color, thickness = 1, alphaOverride) {
    if (
      !Number.isFinite(x0) ||
      !Number.isFinite(y0) ||
      !Number.isFinite(x1) ||
      !Number.isFinite(y1)
    ) {
      return this;
    }
    const [r, g, b, pa] = parseHexColor(color);
    const a = resolveAlpha(pa, alphaOverride);
    if (a <= 0) return this;

    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);

    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;

    const thick = Math.max(1, Math.floor(Number(thickness) || 1));
    const halfLo = -Math.floor((thick - 1) / 2);
    const halfHi = Math.floor(thick / 2);
    const width = this.width;
    const height = this.height;
    const data = this.data;

    const plot = (cx, cy) => {
      if (thick === 1) {
        if (cx >= 0 && cy >= 0 && cx < width && cy < height) {
          blendRgbaInto(data, (cy * width + cx) * 4, r, g, b, a);
        }
        return;
      }
      for (let oy = halfLo; oy <= halfHi; oy += 1) {
        const py = cy + oy;
        if (py < 0 || py >= height) continue;
        for (let ox = halfLo; ox <= halfHi; ox += 1) {
          const px = cx + ox;
          if (px < 0 || px >= width) continue;
          blendRgbaInto(data, (py * width + px) * 4, r, g, b, a);
        }
      }
    };

    while (true) {
      plot(ix0, iy0);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
    return this;
  }

  /**
   * Draws a hard-edged filled pixel circle without anti-aliasing.
   * @param {number} cx
   * @param {number} cy
   * @param {number} radius
   * @param {string|number[]} color
   * @param {number} [alphaOverride]
   * @returns {this}
   */
  fillCircle(cx, cy, radius, color, alphaOverride) {
    if (radius < 0) return this;
    const [r, g, b, pa] = parseHexColor(color);
    const a = resolveAlpha(pa, alphaOverride);
    if (a <= 0) return this;

    const rSq = radius * radius;
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius));
    const data = this.data;
    const width = this.width;

    for (let py = y0; py <= y1; py += 1) {
      const dy = py - cy;
      const dySq = dy * dy;
      for (let px = x0; px <= x1; px += 1) {
        const dx = px - cx;
        if (dx * dx + dySq <= rSq) {
          blendRgbaInto(data, (py * width + px) * 4, r, g, b, a);
        }
      }
    }
    return this;
  }

  /**
   * Scanline-fills a crisp hard-edged polygon (supports [{x,y}] or [[x,y]] vertices).
   * @param {Array<{x:number,y:number}|[number,number]>} points
   * @param {string|number[]} color
   * @param {number} [alphaOverride]
   * @returns {this}
   */
  fillPolygon(points, color, alphaOverride) {
    if (!Array.isArray(points) || points.length < 3) return this;
    const [r, g, b, pa] = parseHexColor(color);
    const a = resolveAlpha(pa, alphaOverride);
    if (a <= 0) return this;

    const n = points.length;
    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < n; i += 1) {
      const pt = points[i];
      const px = Array.isArray(pt) ? pt[0] : pt.x;
      const py = Array.isArray(pt) ? pt[1] : pt.y;
      xs[i] = px;
      ys[i] = py;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    const yStart = Math.max(0, Math.floor(minY));
    const yEnd = Math.min(this.height - 1, Math.ceil(maxY));
    const width = this.width;
    const data = this.data;
    const intersections = [];

    for (let py = yStart; py <= yEnd; py += 1) {
      const sy = py + 0.5;
      intersections.length = 0;

      for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
        const yi = ys[i];
        const yj = ys[j];
        if ((yi <= sy && yj > sy) || (yj <= sy && yi > sy)) {
          const ix = xs[i] + ((sy - yi) * (xs[j] - xs[i])) / (yj - yi);
          intersections.push(ix);
        }
      }

      if (intersections.length < 2) continue;
      intersections.sort((u, v) => u - v);

      for (let k = 0; k + 1 < intersections.length; k += 2) {
        const xStart = Math.max(0, Math.ceil(intersections[k] - 0.5));
        const xEnd = Math.min(width - 1, Math.floor(intersections[k + 1] - 0.5));
        for (let px = xStart; px <= xEnd; px += 1) {
          blendRgbaInto(data, (py * width + px) * 4, r, g, b, a);
        }
      }
    }
    return this;
  }

  /**
   * Non-destructively alpha-over blends another PixelBuffer onto this buffer.
   * Transparent pixels in srcBuf never disturb uncovered destination pixels.
   * @param {PixelBuffer} srcBuf
   * @param {number} [dx=0]
   * @param {number} [dy=0]
   * @param {number} [opacity=1]
   * @returns {this}
   */
  compositeFrom(srcBuf, dx = 0, dy = 0, opacity = 1) {
    if (!srcBuf || !srcBuf.data) return this;
    const op = clamp(Number(opacity ?? 1), 0, 1);
    if (op <= 0) return this;

    const ox = Math.round(dx);
    const oy = Math.round(dy);
    const srcW = srcBuf.width;
    const srcH = srcBuf.height;
    const dstW = this.width;
    const dstH = this.height;

    const startX = Math.max(0, -ox);
    const startY = Math.max(0, -oy);
    const endX = Math.min(srcW, dstW - ox);
    const endY = Math.min(srcH, dstH - oy);
    if (startX >= endX || startY >= endY) return this;

    const srcData = srcBuf.data;
    const dstData = this.data;

    for (let sy = startY; sy < endY; sy += 1) {
      const dstY = sy + oy;
      let sIdx = (sy * srcW + startX) * 4;
      let dIdx = (dstY * dstW + (startX + ox)) * 4;
      for (let sx = startX; sx < endX; sx += 1) {
        const rawA = srcData[sIdx + 3];
        if (rawA > 0) {
          const effA = op >= 1 ? rawA : Math.round(rawA * op);
          blendRgbaInto(dstData, dIdx, srcData[sIdx], srcData[sIdx + 1], srcData[sIdx + 2], effA);
        }
        sIdx += 4;
        dIdx += 4;
      }
    }
    return this;
  }

  /**
   * Adds a 1px outline around opaque pixels without mutating any existing opaque pixel.
   * Defaults to crisp 4-connected cardinal neighbors (authentic SNES/GBA pixel art).
   * @param {string|number[]} outlineHex
   * @param {{ diagonal?: boolean }} [options]
   * @returns {this}
   */
  applyAutoOutline(outlineHex, { diagonal = false } = {}) {
    if (!outlineHex) return this;
    const [or, og, ob, oa] = parseHexColor(outlineHex);
    if (oa <= 0) return this;

    const w = this.width;
    const h = this.height;
    const data = this.data;
    const opaqueMask = new Uint8Array(w * h);

    for (let i = 0; i < w * h; i += 1) {
      opaqueMask[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
    }

    for (let y = 0; y < h; y += 1) {
      const rowOff = y * w;
      for (let x = 0; x < w; x += 1) {
        const pIdx = rowOff + x;
        if (data[pIdx * 4 + 3] > 0) continue; // never mutate interior or existing pixels

        let touchesOpaque =
          (x > 0 && opaqueMask[pIdx - 1] === 1) ||
          (x + 1 < w && opaqueMask[pIdx + 1] === 1) ||
          (y > 0 && opaqueMask[pIdx - w] === 1) ||
          (y + 1 < h && opaqueMask[pIdx + w] === 1);

        if (!touchesOpaque && diagonal) {
          touchesOpaque =
            (x > 0 && y > 0 && opaqueMask[pIdx - w - 1] === 1) ||
            (x + 1 < w && y > 0 && opaqueMask[pIdx - w + 1] === 1) ||
            (x > 0 && y + 1 < h && opaqueMask[pIdx + w - 1] === 1) ||
            (x + 1 < w && y + 1 < h && opaqueMask[pIdx + w + 1] === 1);
        }

        if (touchesOpaque) {
          const idx = pIdx * 4;
          data[idx] = or;
          data[idx + 1] = og;
          data[idx + 2] = ob;
          data[idx + 3] = oa;
        }
      }
    }
    return this;
  }

  /**
   * Applies directional top-left 3-tone 16-bit shading (highlight / mid / shadow)
   * with subtle rim beveling and Bayer 4x4 transitions to opaque pixels in this buffer.
   * Accepts either { shadowHex, midHex, highlightHex } or palette tone { shadow, mid, highlight }.
   * @param {object} tone
   * @returns {this}
   */
  applyThreeToneShading(tone = {}) {
    const shadowColor = tone.shadowHex ?? tone.shadow;
    const midColor = tone.midHex ?? tone.mid;
    const highlightColor = tone.highlightHex ?? tone.highlight;
    if (!shadowColor || !midColor || !highlightColor) {
      return this;
    }

    const [sr, sg, sb] = parseHexColor(shadowColor);
    const [mr, mg, mb] = parseHexColor(midColor);
    const [hr, hg, hb] = parseHexColor(highlightColor);
    const lightX = Number.isFinite(tone.lightX) ? tone.lightX : -0.7;
    const lightY = Number.isFinite(tone.lightY) ? tone.lightY : -0.7;
    const useDither = tone.dither !== false;

    const w = this.width;
    const h = this.height;
    const data = this.data;
    const opaqueMask = new Uint8Array(w * h);

    let minX = w;
    let maxX = -1;
    let minY = h;
    let maxY = -1;

    for (let y = 0; y < h; y += 1) {
      const rowOff = y * w;
      for (let x = 0; x < w; x += 1) {
        if (data[(rowOff + x) * 4 + 3] >= 128) {
          opaqueMask[rowOff + x] = 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) return this;

    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const lightNorm = Math.abs(lightX) + Math.abs(lightY) || 1;
    const isOpaque = (px, py) => px >= 0 && py >= 0 && px < w && py < h && opaqueMask[py * w + px] === 1;

    for (let y = minY; y <= maxY; y += 1) {
      const ny = maxY > minY ? ((y - minY) / spanY) * 2 - 1 : 0;
      const rowOff = y * w;
      for (let x = minX; x <= maxX; x += 1) {
        if (opaqueMask[rowOff + x] !== 1) continue;

        const nx = maxX > minX ? ((x - minX) / spanX) * 2 - 1 : 0;
        let score = (nx * lightX + ny * lightY) / lightNorm;

        const tlOpen1 = !isOpaque(x - 1, y) || !isOpaque(x, y - 1);
        const brOpen1 = !isOpaque(x + 1, y) || !isOpaque(x, y + 1);
        const tlOpen2 = !isOpaque(x - 2, y) || !isOpaque(x, y - 2);
        const brOpen2 = !isOpaque(x + 2, y) || !isOpaque(x, y + 2);

        if (tlOpen1 && !brOpen1) score += 0.65;
        else if (tlOpen2 && !brOpen1) score += 0.22;

        if (brOpen1 && !tlOpen1) score -= 0.65;
        else if (brOpen2 && !tlOpen1) score -= 0.22;

        if (useDither) {
          score += (BAYER_4X4[y & 3][x & 3] / 16 - 0.5) * 0.16;
        }

        const idx = (rowOff + x) * 4;
        if (score > 0.34) {
          data[idx] = hr;
          data[idx + 1] = hg;
          data[idx + 2] = hb;
        } else if (score < -0.28) {
          data[idx] = sr;
          data[idx + 1] = sg;
          data[idx + 2] = sb;
        } else {
          data[idx] = mr;
          data[idx + 1] = mg;
          data[idx + 2] = mb;
        }
        data[idx + 3] = 255;
      }
    }
    return this;
  }

  /**
   * Returns an independent RGBA Uint8ClampedArray copy of the buffer.
   * @returns {Uint8ClampedArray}
   */
  snapshot() {
    return new Uint8ClampedArray(this.data);
  }

  /**
   * Blits this framebuffer once onto a CanvasRenderingContext2D (or compatible mock).
   * @param {CanvasRenderingContext2D} ctx
   */
  blitToContext(ctx) {
    if (!ctx) return;
    let imageData;
    if (typeof ctx.createImageData === 'function') {
      imageData = ctx.createImageData(this.width, this.height);
      imageData.data.set(this.data);
    } else if (typeof ImageData !== 'undefined') {
      imageData = new ImageData(new Uint8ClampedArray(this.data), this.width, this.height);
    } else {
      imageData = {
        width: this.width,
        height: this.height,
        data: new Uint8ClampedArray(this.data),
      };
    }
    ctx.putImageData(imageData, 0, 0);
  }
}

/**
 * Bayer 4x4 ordered dithering fill between colorA (ratio=0) and colorB (ratio=1).
 * At ratio = 0.5, yields an exact 50% checkerboard across every 4x4 / 8x8 tile.
 * @param {PixelBuffer} buf
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {string|number[]|null} colorA
 * @param {string|number[]|null} colorB
 * @param {number} ratio
 * @returns {PixelBuffer}
 */
export function ditherFill(buf, x, y, w, h, colorA, colorB, ratio) {
  if (!buf || w <= 0 || h <= 0) return buf;
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(buf.width, Math.floor(x + w));
  const y1 = Math.min(buf.height, Math.floor(y + h));
  if (x0 >= x1 || y0 >= y1) return buf;

  const rClamped = clamp(Number(ratio) || 0, 0, 1);
  const cutoff = rClamped * 16;
  const [ar, ag, ab, aa] = parseHexColor(colorA);
  const [br, bg, bb, ba] = parseHexColor(colorB);
  const data = buf.data;
  const width = buf.width;

  for (let py = y0; py < y1; py += 1) {
    const bayerRow = BAYER_4X4[py & 3];
    let idx = (py * width + x0) * 4;
    for (let px = x0; px < x1; px += 1) {
      if (bayerRow[px & 3] < cutoff) {
        if (ba > 0) blendRgbaInto(data, idx, br, bg, bb, ba);
      } else if (aa > 0) {
        blendRgbaInto(data, idx, ar, ag, ab, aa);
      }
      idx += 4;
    }
  }
  return buf;
}

/**
 * Pure hard-alpha quantization: strips anti-aliased edge fringes by thresholding
 * alpha < 128 -> 0 (transparent) and alpha >= 128 -> 255 (opaque).
 * @param {Uint8ClampedArray|Uint8Array} rgbaBytes
 * @param {number} width
 * @param {number} height
 * @param {string|number[]|null} [fillHex=null]
 * @returns {PixelBuffer}
 */
export function rasterizeHardAlpha(rgbaBytes, width, height, fillHex = null) {
  const out = new PixelBuffer(width, height);
  const hasFill = fillHex != null && fillHex !== '' && fillHex !== 'transparent';
  const [fr, fg, fb] = hasFill ? parseHexColor(fillHex) : [0, 0, 0];
  const dst = out.data;
  const totalBytes = Math.min(dst.length, rgbaBytes.length);

  for (let i = 0; i < totalBytes; i += 4) {
    if (rgbaBytes[i + 3] >= 128) {
      dst[i] = hasFill ? fr : rgbaBytes[i];
      dst[i + 1] = hasFill ? fg : rgbaBytes[i + 1];
      dst[i + 2] = hasFill ? fb : rgbaBytes[i + 2];
      dst[i + 3] = 255;
    }
  }
  return out;
}

/**
 * Draws organic vector paths onto an offscreen scratch CanvasRenderingContext2D,
 * hard-alpha quantizes them into a child PixelBuffer, optionally applies 3-tone shading
 * and a 1px dark auto-outline, and composites non-destructively onto targetBuf.
 * @param {PixelBuffer} targetBuf
 * @param {CanvasRenderingContext2D} scratchCtx
 * @param {{ drawPathFn: (ctx: CanvasRenderingContext2D) => void, fillHex?: string, outlineHex?: string, tone?: object, dx?: number, dy?: number }} options
 * @returns {PixelBuffer|null}
 */
export function rasterizePath(
  targetBuf,
  scratchCtx,
  { drawPathFn, fillHex = null, outlineHex = null, tone = null, dx = 0, dy = 0 } = {},
) {
  if (!targetBuf || !scratchCtx || typeof drawPathFn !== 'function') {
    return null;
  }
  const w = scratchCtx.canvas?.width ?? targetBuf.width;
  const h = scratchCtx.canvas?.height ?? targetBuf.height;

  if (typeof scratchCtx.save === 'function') scratchCtx.save();
  try {
    if (typeof scratchCtx.setTransform === 'function') scratchCtx.setTransform(1, 0, 0, 1, 0, 0);
    if (typeof scratchCtx.clearRect === 'function') scratchCtx.clearRect(0, 0, w, h);
    if (typeof scratchCtx.beginPath === 'function') scratchCtx.beginPath();

    const defaultFill = fillHex ?? tone?.mid ?? tone?.midHex ?? '#ffffff';
    try {
      scratchCtx.fillStyle = defaultFill;
      scratchCtx.strokeStyle = defaultFill;
    } catch {
      // Minimal test mocks may not define writable style setters
    }

    drawPathFn(scratchCtx);
  } finally {
    if (typeof scratchCtx.restore === 'function') scratchCtx.restore();
  }

  const img = scratchCtx.getImageData(0, 0, w, h);
  const layer = rasterizeHardAlpha(img.data, w, h, fillHex ?? tone?.mid ?? tone?.midHex ?? null);

  if (tone) {
    layer.applyThreeToneShading(tone);
  }
  if (outlineHex) {
    layer.applyAutoOutline(outlineHex);
  }

  targetBuf.compositeFrom(layer, dx, dy);
  return layer;
}
