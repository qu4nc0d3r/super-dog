/**
 * Five-step volume shading for 16-bit characters and props.
 * Treats a filled silhouette as an inflated solid, lights it from the top left, and
 * quantizes the result to a hue-shifted ramp. Pure browser- and Node-compatible ESM.
 */

import { BAYER_4X4, PixelBuffer } from './pixel-buffer.mjs';
import { parseHexColor, rgbaToHex } from './palettes.mjs';

const LIGHT = Object.freeze([-0.48, -0.62, 0.62]);
const LEVELS = Object.freeze(['deep', 'shadow', 'mid', 'highlight', 'shine']);
const THRESHOLDS = Object.freeze([0.12, 0.42, 0.8, 0.965]);

/** Linear mix of two hex colors (`amount` 0 → a, 1 → b). */
export function mixHex(a, b, amount) {
  const ca = parseHexColor(a);
  const cb = parseHexColor(b);
  return rgbaToHex(
    Math.round(ca[0] + (cb[0] - ca[0]) * amount),
    Math.round(ca[1] + (cb[1] - ca[1]) * amount),
    Math.round(ca[2] + (cb[2] - ca[2]) * amount),
  );
}

/**
 * Extends a 3-tone ramp with a cool `deep` and a warm `shine` step.
 * @param {{ shadow: string, mid: string, highlight: string, deep?: string, shine?: string }} tone
 */
export function makeRamp(tone) {
  return {
    deep: tone.deep ?? mixHex(tone.shadow, '#1a1036', 0.42),
    shadow: tone.shadow,
    mid: tone.mid,
    highlight: tone.highlight,
    shine: tone.shine ?? mixHex(tone.highlight, '#fffdf0', 0.6),
  };
}

/** Chamfer distance (in pixels) from each opaque pixel to the silhouette edge. */
function distanceToEdge(layer) {
  const { width: w, height: h, data } = layer;
  const stride = w + 2;
  const dist = new Float32Array(stride * (h + 2));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] >= 128) dist[(y + 1) * stride + x + 1] = 1e6;
    }
  }
  const relax = (i, a, b, c, d) => {
    if (dist[i] === 0) return;
    dist[i] = Math.min(dist[i], dist[a] + 1, dist[b] + 1, dist[c] + 1.41, dist[d] + 1.41);
  };
  for (let y = 1; y <= h; y += 1) {
    for (let x = 1; x <= w; x += 1) {
      const i = y * stride + x;
      relax(i, i - 1, i - stride, i - stride - 1, i - stride + 1);
    }
  }
  for (let y = h; y >= 1; y -= 1) {
    for (let x = w; x >= 1; x -= 1) {
      const i = y * stride + x;
      relax(i, i + 1, i + stride, i + stride + 1, i + stride - 1);
    }
  }
  return { dist, stride };
}

/** Picks the ramp step for a light intensity, dithering only close to a step boundary. */
export function rampColor(ramp, intensity, x, y, dither = 0.05) {
  const value = intensity + (BAYER_4X4[y & 3][x & 3] / 15 - 0.5) * dither;
  let level = 0;
  while (level < THRESHOLDS.length && value >= THRESHOLDS[level]) level += 1;
  return ramp[LEVELS[level]];
}

/**
 * Recolors every opaque pixel of `layer` as a rounded, lit volume.
 *
 * @param {import('./pixel-buffer.mjs').PixelBuffer} layer
 * @param {object} tone 3- or 5-step ramp
 * @param {{ roundness?: number, rim?: string|null, dither?: number, ambient?: number, flipLight?: boolean }} [options]
 *   `ambient` lifts the darkest steps, `flipLight` lights from the top right for art mirrored later;
 *   `roundness` is the bevel radius in pixels (defaults to the silhouette's own half-width);
 *   `rim` is a back-light color for the edge facing away from the light.
 */
export function applyVolumeShading(
  layer,
  tone,
  { roundness = null, rim = null, dither = 0.05, ambient = 0, flipLight = false } = {},
) {
  const ramp = makeRamp(tone);
  const { width: w, height: h, data } = layer;
  const { dist, stride } = distanceToEdge(layer);

  let maxDist = 0;
  for (const d of dist) if (d > maxDist) maxDist = d;
  if (maxDist === 0) return layer;
  const radius = Math.max(1.5, roundness ?? maxDist);

  let height = new Float32Array(dist.length);
  for (let i = 0; i < dist.length; i += 1) {
    const k = 1 - Math.min(dist[i], radius) / radius;
    height[i] = radius * Math.sqrt(Math.max(0, 1 - k * k));
  }
  // Two box blurs remove the creases a distance field leaves along its medial axis.
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float32Array(height.length);
    for (let y = 1; y <= h; y += 1) {
      for (let x = 1; x <= w; x += 1) {
        const i = y * stride + x;
        if (dist[i] === 0) continue;
        next[i] =
          (height[i] * 2 + height[i - 1] + height[i + 1] + height[i - stride] + height[i + stride]) / 6;
      }
    }
    height = next;
  }

  const rimRgb = rim ? parseHexColor(rim) : null;
  const colors = Object.fromEntries(LEVELS.map((name) => [ramp[name], parseHexColor(ramp[name])]));
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y + 1) * stride + x + 1;
      if (dist[i] === 0) continue;
      const nx = ((height[i - 1] - height[i + 1]) / 2) * (flipLight ? -1 : 1);
      const ny = (height[i - stride] - height[i + stride]) / 2;
      const direct = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / Math.hypot(nx, ny, 1);
      const lit = direct + ambient * (1 - Math.max(0, direct));
      const isRim = rimRgb && dist[i] <= 1.05 && nx > 0.35 && direct < 0.35;
      const rgb = isRim ? rimRgb : colors[rampColor(ramp, lit, x, y, dither)];
      const o = (y * w + x) * 4;
      data[o] = rgb[0];
      data[o + 1] = rgb[1];
      data[o + 2] = rgb[2];
      data[o + 3] = 255;
    }
  }
  return layer;
}

/** Closed Catmull-Rom curve through `points`, for smooth silhouettes without a canvas context. */
export function smoothClosedPath(points, steps = 6) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]);
    for (let s = 0; s < steps; s += 1) {
      const u = s / steps;
      out.push(
        [0, 1].map(
          (a) =>
            0.5 *
            (2 * p1[a] +
              (p2[a] - p0[a]) * u +
              (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * u * u +
              (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * u * u * u),
        ),
      );
    }
  }
  return out;
}

/** Polygon points of an ellipse; `power` > 2 squares it off. */
export function ellipsePoints(cx, cy, rx, ry, power = 2, steps = 40) {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [
      cx + rx * Math.sign(c) * Math.abs(c) ** (2 / power),
      cy + ry * Math.sign(s) * Math.abs(s) ** (2 / power),
    ];
  });
}

/**
 * Fills one or more polygons as a single shaded, outlined solid and composites it onto `buf`.
 *
 * @param {PixelBuffer} buf
 * @param {number[][][]} polygons
 * @param {object} tone
 * @param {{ outlineHex?: string|null, roundness?: number, rim?: string, dither?: number, ambient?: number, flipLight?: boolean }} [options]
 */
export function drawSolid(buf, polygons, tone, { outlineHex = null, ...shading } = {}) {
  const points = polygons.flat();
  if (points.length < 3) return buf;
  const pad = 2;
  const x0 = Math.floor(Math.min(...points.map((p) => p[0]))) - pad;
  const y0 = Math.floor(Math.min(...points.map((p) => p[1]))) - pad;
  const x1 = Math.ceil(Math.max(...points.map((p) => p[0]))) + pad;
  const y1 = Math.ceil(Math.max(...points.map((p) => p[1]))) + pad;
  if (![x0, y0, x1, y1].every(Number.isFinite)) return buf;

  const layer = new PixelBuffer(x1 - x0, y1 - y0);
  for (const polygon of polygons) {
    layer.fillPolygon(polygon.map(([x, y]) => [x - x0, y - y0]), tone.mid);
  }
  applyVolumeShading(layer, tone, shading);
  if (outlineHex) layer.applyAutoOutline(outlineHex);
  return buf.compositeFrom(layer, x0, y0);
}

/** Polygons (one per joint and bone) for a tapered limb through `points`. */
export function limbPolygons(points, startWidth, endWidth) {
  const out = [];
  const n = points.length - 1;
  points.forEach(([x, y], i) => {
    const r = (startWidth + (endWidth - startWidth) * (i / n)) / 2;
    out.push(ellipsePoints(x, y, r, r, 2, 16));
    if (i === n) return;
    const [bx, by] = points[i + 1];
    const br = (startWidth + (endWidth - startWidth) * ((i + 1) / n)) / 2;
    const len = Math.hypot(bx - x, by - y) || 1;
    const nx = -(by - y) / len;
    const ny = (bx - x) / len;
    out.push([
      [x + nx * r, y + ny * r],
      [bx + nx * br, by + ny * br],
      [bx - nx * br, by - ny * br],
      [x - nx * r, y - ny * r],
    ]);
  });
  return out;
}

/** Dithered contact shadow that grounds a subject on the floor. */
export function drawGroundShadow(buf, cx, cy, rx, ry, color = '#0a0612') {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d <= 1 && BAYER_4X4[y & 3][x & 3] < (1.15 - d) * 16) buf.blendPixel(x, y, color, 0.55);
    }
  }
  return buf;
}
