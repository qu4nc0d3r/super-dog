/**
 * Shared props with five-step volume shading: gas clouds, ball-and-stick molecules, droplets,
 * cells with faces, and a showerhead. All motion derives purely from `t` and `phase`.
 */

import { BAYER_4X4 } from './pixel-buffer.mjs';
import { drawSolid, ellipsePoints, limbPolygons, makeRamp, rampColor, smoothClosedPath } from './shading.mjs';

const tone = (shadow, mid, highlight) => Object.freeze({ shadow, mid, highlight });

const GAS = tone('#7f9a2e', '#b4d444', '#e6f77e');
const WATER = tone('#2f79b8', '#5cc0ee', '#b9f0ff');
const CHROME = tone('#53688c', '#a3b8d4', '#e6f1ff');
const ATOMS = Object.freeze({
  H: tone('#8794b8', '#d3dcee', '#ffffff'),
  O: tone('#9c2438', '#e2483f', '#ff9470'),
  C: tone('#2c2f45', '#555b78', '#8f97b5'),
  N: tone('#2a3d94', '#4a70dc', '#8db4ff'),
  S: tone('#a87416', '#f0c02e', '#fff08a'),
});

// Atom offsets in molecule space; the first atom is the center. Bonds join it to the others.
const MOLECULES = Object.freeze({
  h2s: [['S', 0, 0, 5.2], ['H', -6.5, 4.5, 3.4], ['H', 6.5, 4.5, 3.4]],
  h2o: [['O', 0, 0, 4.6], ['H', -5.8, 4.2, 3.4], ['H', 5.8, 4.2, 3.4]],
  co2: [['C', 0, 0, 4.4], ['O', -8.5, 0, 4], ['O', 8.5, 0, 4]],
  o2: [['O', -3.6, 0, 4.4], ['O', 3.6, 0, 4.4]],
  n2: [['N', -3.6, 0, 4.4], ['N', 3.6, 0, 4.4]],
  ch4: [['C', 0, 0, 4.8], ['H', 0, -7.5, 3.3], ['H', -7, 3.5, 3.3], ['H', 7, 3.5, 3.3], ['H', 0, 7.5, 3.3]],
});
export const MOLECULE_KINDS = Object.freeze(Object.keys(MOLECULES));
export const CELL_MOODS = Object.freeze(['calm', 'happy', 'angry', 'scared']);

/**
 * Billowing gas cloud: overlapping lit spheres that churn over time, with a dithered, outline-free
 * edge so it reads as vapor rather than rock.
 *
 * @param {import('./pixel-buffer.mjs').PixelBuffer} buf
 * @param {{ x: number, y: number, radius?: number, t?: number, phase?: number, tone?: object, density?: number }} options
 */
export function drawGasCloud(buf, { x, y, radius = 16, t = 0, phase = 0, tone: gas = GAS, density = 1 }) {
  const ramp = makeRamp(gas);
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + phase;
    const swell = 1 + 0.09 * Math.sin(t * 2.2 + i * 1.9 + phase);
    if (i === 8) return [x, y, radius * 0.72 * swell];
    return [
      x + Math.cos(a + 0.18 * Math.sin(t * 1.1 + i)) * radius * 0.82,
      y + Math.sin(a + 0.18 * Math.sin(t * 1.1 + i)) * radius * 0.46,
      radius * (0.4 + 0.12 * Math.sin(i * 2.4 + phase)) * swell,
    ];
  });

  const reach = Math.ceil(radius * 1.6);
  for (let py = Math.floor(y - reach); py <= y + reach; py += 1) {
    for (let px = Math.floor(x - reach * 1.2); px <= x + reach * 1.2; px += 1) {
      let best = 0;
      let lit = 0;
      let halo = 9;
      for (const [cx, cy, r] of puffs) {
        const dx = (px - cx) / r;
        const dy = (py - cy) / r;
        const d2 = dx * dx + dy * dy;
        halo = Math.min(halo, Math.sqrt(d2));
        if (d2 >= 1) continue;
        const z = Math.sqrt(1 - d2);
        if (z * r > best) {
          best = z * r;
          lit = dx * -0.48 + dy * -0.62 + z * 0.62;
        }
      }
      const threshold = (BAYER_4X4[py & 3][px & 3] + 0.5) / 16;
      if (best > 0) {
        // Break up the rim and dissolve the underside, so the cloud floats.
        const thin = Math.min(1, best / (radius * 0.28));
        const fade = 1 - Math.max(0, (py - y) / radius - 0.1) * 1.15;
        if (threshold > Math.min(thin * 1.25, fade) * density) continue;
        buf.blendPixel(px, py, rampColor(ramp, lit * 0.7 + 0.32, px, py, 0.2), 0.78);
      } else if (halo < 1.45 && threshold < (1.45 - halo) * 0.7 * density) {
        buf.blendPixel(px, py, gas.mid, 0.4);
      }
    }
  }
  return buf;
}

/**
 * Tumbling ball-and-stick molecule centered on (x, y).
 * @param {import('./pixel-buffer.mjs').PixelBuffer} buf
 * @param {{ x: number, y: number, kind?: string, t?: number, phase?: number, scale?: number, outlineHex?: string }} options
 */
export function drawMolecule(
  buf,
  { x, y, kind = 'h2s', t = 0, phase = 0, scale = 1, outlineHex = '#170f1d' },
) {
  const atoms = MOLECULES[kind];
  if (!atoms) throw new Error(`drawMolecule: unknown kind "${kind}" (use ${MOLECULE_KINDS.join(', ')})`);
  const angle = Math.sin(t * 1.7 + phase * 2.3) * 0.7 + phase;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  const placed = atoms.map(([symbol, ax, ay, r]) => [
    symbol,
    Math.round(x + ax * cos - ay * sin),
    Math.round(y + ax * sin + ay * cos),
    r * scale,
  ]);
  const [center, ...others] = placed;
  for (const [, ax, ay] of others) {
    buf.drawLine(center[1], center[2], ax, ay, outlineHex, 4);
    buf.drawLine(center[1], center[2], ax, ay, '#c9d3ea', 2);
  }
  for (const [symbol, ax, ay, r] of [...others, center]) {
    drawSolid(buf, [ellipsePoints(ax + 0.5, ay + 0.5, r, r, 2, 24)], ATOMS[symbol], { outlineHex });
    buf.setPixel(Math.round(ax - r * 0.4), Math.round(ay - r * 0.4), '#ffffff');
  }
  return buf;
}

/** Water drop with a refracted light crescent; `stretch` elongates it for falling drops. */
export function drawDroplet(
  buf,
  { x, y, size = 5, t = 0, phase = 0, stretch = 1, tone: water = WATER, outlineHex = '#170f1d' },
) {
  const wob = 1 + 0.08 * Math.sin(t * 7 + phase);
  const rx = size * 0.8 * wob;
  const ry = (size / wob) * stretch;
  const body = smoothClosedPath([
    [x, y - ry * 1.25],
    [x + rx * 0.62, y - ry * 0.35],
    [x + rx, y + ry * 0.35],
    [x, y + ry],
    [x - rx, y + ry * 0.35],
    [x - rx * 0.62, y - ry * 0.35],
  ]);
  drawSolid(buf, [body], water, { outlineHex });
  const glint = Math.max(1, Math.round(size * 0.35));
  buf.fillRect(Math.round(x - rx * 0.5), Math.round(y - ry * 0.1), 1, glint + 1, '#ffffff');
  buf.fillRect(Math.round(x + rx * 0.1), Math.round(y + ry * 0.6), glint, 1, '#e4fbff');
  return buf;
}

/**
 * Soft-bodied cell with a nucleus and a small face.
 * @param {import('./pixel-buffer.mjs').PixelBuffer} buf
 * @param {{ x: number, y: number, radius?: number, tone: object, nucleus?: object, mood?: string,
 *   t?: number, phase?: number, outlineHex?: string, rim?: string|null }} options
 */
export function drawCell(
  buf,
  { x, y, radius = 12, tone: body, nucleus = null, mood = 'calm', t = 0, phase = 0, outlineHex = '#170f1d', rim = null },
) {
  if (!CELL_MOODS.includes(mood)) throw new Error(`drawCell: unknown mood "${mood}" (use ${CELL_MOODS.join(', ')})`);
  const membrane = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const r = radius * (1 + 0.05 * Math.sin(a * 3 + t * 2.6 + phase) + 0.03 * Math.sin(a * 5 - t * 1.7 + phase));
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
  drawSolid(buf, [smoothClosedPath(membrane, 5)], body, { outlineHex, rim, ambient: 0.25 });

  const ramp = makeRamp(body);
  const core = nucleus ?? { shadow: ramp.deep, mid: ramp.shadow, highlight: ramp.mid };
  drawSolid(buf, [ellipsePoints(x + radius * 0.3, y - radius * 0.42, radius * 0.36, radius * 0.3, 2, 20)], core, {});

  const eye = Math.max(2, Math.round(radius / 5));
  const gap = Math.round(radius * 0.38);
  const ey = Math.round(y + radius * 0.12);
  const cx = Math.round(x);
  const blink = (((t + phase) % 2.7) + 2.7) % 2.7 > 2.57;
  for (const side of [-1, 1]) {
    const ex = cx + side * gap;
    if (blink) {
      buf.fillRect(ex - 1, ey + 1, eye + 1, 1, outlineHex);
      continue;
    }
    const tall = mood === 'scared' ? eye + 2 : eye + 1;
    if (mood === 'scared') buf.fillRect(ex - 1, ey - 2, eye + 2, tall + 2, '#ffffff');
    buf.fillRect(ex, ey - 1, eye, tall, outlineHex);
    buf.setPixel(ex, ey - 1, '#ffffff');
    if (mood === 'angry') buf.drawLine(ex - side * 1, ey - 2, ex + side * 3, ey - 4, outlineHex, 2);
  }
  const my = ey + eye + 2;
  if (mood === 'happy') {
    buf.fillRect(cx - 1, my, 4, 2, outlineHex);
    buf.fillRect(cx, my + 2, 2, 1, outlineHex);
  } else if (mood === 'scared') {
    buf.fillRect(cx, my, 2, 3, outlineHex);
  } else {
    const frown = mood === 'angry' ? 1 : 0;
    buf.fillRect(cx - 1, my + 1 - frown, 4, 1, outlineHex);
    if (frown) for (const dx of [-2, 3]) buf.setPixel(cx + dx, my + 1, outlineHex);
  }
  return buf;
}

/** Chrome rain showerhead tilted down-left; (x, y) is the center of the spray face. */
export function drawShowerhead(buf, { x, y, wallX = buf.width, tone: metal = CHROME, outlineHex = '#170f1d' }) {
  const pipe = [[x + 7, y - 10], [x + 16, y - 21], [x + 28, y - 24], [wallX + 6, y - 24]];
  drawSolid(buf, limbPolygons(pipe, 6, 6), metal, { outlineHex });
  drawSolid(buf, [ellipsePoints(wallX - 2, y - 24, 4, 8, 2.6, 24)], metal, { outlineHex });
  drawSolid(buf, [ellipsePoints(x + 7, y - 9, 5, 5, 2, 20)], metal, { outlineHex });
  // Bell and its darker spray face share one axis, pointing down-left.
  const along = (d, w) => [x + 0.64 * d + 0.77 * w, y - 0.77 * d + 0.64 * w];
  drawSolid(
    buf,
    [smoothClosedPath([along(11, -4), along(11, 4), along(5, 10), along(0, 15), along(-2, 0), along(0, -15), along(5, -10)], 5)],
    metal,
    { outlineHex },
  );
  const ramp = makeRamp(metal);
  for (let w = -11; w <= 11; w += 1) {
    const [fx, fy] = along(-0.5, w);
    buf.fillRect(Math.round(fx), Math.round(fy), 1, 2, Math.abs(w) % 4 === 1 ? ramp.shine : ramp.deep);
  }
  return buf;
}
