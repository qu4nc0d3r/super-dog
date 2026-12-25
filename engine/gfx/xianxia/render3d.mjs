/**
 * Pre-rendered-3D look in pixels: figures are painted with soft light on a smooth canvas, then
 * reduced to a 360x640 grid and a fixed palette with ordered dithering. Faces are lit 3D meshes
 * (head3d.mjs); hair and clothes are hand-authored shapes.
 * Pure functions of `t`.
 */

import { seededValue } from '../../core/random.mjs';
import { poseHead, renderHead } from './head3d.mjs';

export const PIXEL3D_WIDTH = 360;
export const PIXEL3D_HEIGHT = 640;

const PALETTE = [
  // skin
  '#2e1a1b', '#4a2f2e', '#654541', '#7a564e', '#8f6a60', '#a67e72', '#b78b79', '#c69a87', '#d3aa95', '#dfbaa3', '#e8c8b2', '#f0d6c3', '#f8e6d6',
  '#5a3f39', '#85604f', '#9c7465', '#ad8170', '#bf9280', '#d9b39c',
  '#8a4644', '#b0625e', '#c98079', '#d08d82',
  // eye whites
  '#6e5752', '#a58f88', '#d2c3bb', '#efe6e0',
  // hair
  '#07070b', '#110e12', '#1d1617', '#2d201d', '#432e26', '#5e4233', '#7f5c45', '#a37d5f', '#2a2328', '#40373c', '#5c5054', '#7c6d6f', '#a08f8c',
  // deep blue and teal cloth
  '#050c1f', '#081737', '#0b2453', '#0f3672', '#154c93', '#2167b0', '#3a86c8',
  '#052f40', '#08495a', '#0c6476', '#128291', '#26a0a8', '#52bfc0',
  // pale blue silk
  '#33587a', '#4d7a9c', '#6d9cba', '#93bdd3', '#bcdbe8', '#e4f3f8',
  // gold
  '#33240f', '#5a421d', '#846532', '#ad8b50', '#cfb079', '#e8d3a5', '#fbf1d3',
  '#6e5c3c', '#9a855a', '#c2ad7e', '#ddcda3', '#f1e8cf', '#fffaf0',
  // forest, mist and qi
  '#04100f', '#081f1d', '#0d312e', '#15463f', '#22604f', '#3b7f62', '#1d4a55', '#2f6672', '#4d8894', '#79aeb6', '#acd2d5',
  '#0f8f4c', '#25d072', '#7dffae', '#dcffe9', '#8f1f24', '#d0453c',
].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const makeCanvas = (w, h) => {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  return [c, c.getContext('2d', { willReadFrequently: true })];
};
const path = (d) => new Path2D(d);
const f = (n) => n.toFixed(1);

/** Reduce a painted canvas to the pixel grid and palette; returns a canvas of 360x640. */
export function pixelize3d(source, { dither = 11, sharpen = 0.38 } = {}) {
  const w = PIXEL3D_WIDTH;
  const h = PIXEL3D_HEIGHT;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const cache = new Map();
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const l = (y * w + Math.max(0, x - 1)) * 4;
      const r = (y * w + Math.min(w - 1, x + 1)) * 4;
      const u = (Math.max(0, y - 1) * w + x) * 4;
      const d = (Math.min(h - 1, y + 1) * w + x) * 4;
      const bias = ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * dither;
      const c = [0, 1, 2].map((k) => {
        const v = src[i + k];
        return Math.max(0, Math.min(255, v + sharpen * (v - (src[l + k] + src[r + k] + src[u + k] + src[d + k]) / 4) + bias));
      });
      const key = ((c[0] >> 2) << 12) | ((c[1] >> 2) << 6) | (c[2] >> 2);
      let best = cache.get(key);
      if (best === undefined) {
        let score = Infinity;
        PALETTE.forEach((p, n) => {
          const dr = p[0] - c[0];
          const dg = p[1] - c[1];
          const db = p[2] - c[2];
          const rm = (p[0] + c[0]) / 512;
          const s = (2 + rm) * dr * dr + 4 * dg * dg + (3 - rm) * db * db;
          if (s < score) [score, best] = [s, n];
        });
        cache.set(key, best);
      }
      [img.data[i], img.data[i + 1], img.data[i + 2]] = PALETTE[best];
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Soft-edged paint clipped inside `clip`. Blur is in local units. */
function airbrush(ctx, clip, layers) {
  const k = ctx.getTransform().a;
  ctx.save();
  if (clip) ctx.clip(clip);
  for (const [d, color, blur = 0, alpha = 1, op = 'source-over'] of layers) {
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = op;
    ctx.filter = blur ? `blur(${(blur * k).toFixed(2)}px)` : 'none';
    ctx.fillStyle = color;
    ctx.fill(typeof d === 'string' ? path(d) : d);
  }
  ctx.restore();
}

function line(ctx, d, color, w, alpha = 1, blur = 0) {
  ctx.save();
  if (blur) ctx.filter = `blur(${(blur * ctx.getTransform().a).toFixed(2)}px)`;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(path(d));
  ctx.restore();
}

const lerp = (a, b, u) => a + (b - a) * u;

/** Points along a Catmull-Rom curve through `pts`. */
function spline(pts, steps = 16) {
  const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  return Array.from({ length: steps + 1 }, (_, n) => {
    const q = (n / steps) * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(q));
    const u = q - i;
    return [0, 1].map((k) => {
      const [a, b, c, d] = [at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k]];
      return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3);
    });
  });
}
const poly = (pts) => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join('L')}`;

/**
 * A lock of hair between two guide curves (same number of points). `shine` is a list of
 * [where along the lock, spread, strength]; `side` 0..1 says which edge faces the light.
 */
function lock(ctx, a, b, n, seed, { t = 0, sway = 0, width = 6, shine = [[0.3, 0.12, 0.8]], side = 0.6, tone = [126, 108, 102], lift = 1, steps = 20, ragged = 0.08, roots = null, clumps = 7, spread = 0 } = {}) {
  const crown = ([px, py]) => [px, py < -260 ? -260 + (py + 260) * 0.8 : py];
  const edge = roots && spline(roots, 40);
  const guide = (u, j = 0) => a.map((p, i) => {
    const k = i / (a.length - 1);
    const wave = sway * k * k * (Math.sin(t * 1.5 + u * 1.3 + seed.length) + 0.4 * Math.sin(t * 2.7 + u * 3));
    const q = crown([lerp(p[0], b[i][0], u) + wave + j * Math.sin(k * Math.PI), lerp(p[1], b[i][1], u)]);
    if (!edge || i > 1) return q;
    const e = edge[Math.round(u * 40)];
    return i ? [lerp(q[0], e[0], 0.45), Math.min(q[1], e[1] - 18)] : e;
  });
  const l = spline(guide(0), steps);
  const r = spline(guide(1), steps).reverse();
  const solid = spread ? Math.round(steps * 0.62) : steps;
  l.length = solid + 1;
  r.splice(0, steps - solid);
  ctx.fillStyle = '#0c090c';
  ctx.fill(path(`${poly(l)}L${poly(r).slice(1)}${edge ? `L${poly([...edge].reverse()).slice(1)}` : ''}Z`));
  for (let i = 0; i < n; i += 1) {
    const v = seededValue(`${seed}:v${i}`);
    const w = seededValue(`${seed}:w${i}`);
    const u = (i * 0.618034 + v * 0.1) % 1;
    const cell = u * clumps + 0.35 * Math.sin(u * 9 + seed.length);
    const inside = cell - Math.floor(cell);
    const body = 0.18 + 0.82 * Math.sin(Math.PI * inside) ** 1.5;
    const own = 0.55 + 0.45 * seededValue(`${seed}:c${Math.floor(cell)}`);
    const pts = spline(guide(u, (v - 0.5) * 16), steps).map(([px, py], k) => {
      const loose = spread * Math.max(0, k / steps - 0.45) ** 2 * 3.3;
      return [px + ((v * 7.3) % 1 - 0.5) * loose + (0.5 - inside) * loose * 0.5, py];
    });
    const end = Math.round(steps * (1 - ragged * w));
    const facing = 1 - Math.min(1, Math.abs(u - side) * 1.35);
    ctx.lineCap = 'round';
    for (let k = 0; k < end; k += 1) {
      const along = (k + 0.5) / steps;
      const glow = shine.reduce((sum, [at, spread, power]) => sum + power * Math.exp(-(((along - at - (w - 0.5) * 0.1) / spread) ** 2)), 0);
      const g = Math.min(1, (0.08 + 2.1 * glow * (0.35 + 0.65 * v)) * (0.3 + 0.7 * facing) * lift * body * own * 1.5) * (v < 0.3 ? 0.25 : 1);
      ctx.strokeStyle = `rgb(${[14, 10, 12].map((c, m) => Math.round(lerp(c, tone[m], g))).join(',')})`;
      ctx.lineWidth = width * (0.55 + w * 0.6) * (1 - 0.6 * Math.max(0, along - 0.7) / 0.3);
      ctx.beginPath();
      ctx.moveTo(...pts[k]);
      ctx.lineTo(...pts[k + 1]);
      ctx.stroke();
    }
  }
}

/** Broad moulded metal band, pointed at both ends, with ridges running along it. */
function ribbon(ctx, pts, w, dim = 0) {
  const p = spline(pts, 44);
  const last = p.length - 1;
  const dirs = p.map((_, k) => Math.atan2(p[Math.min(last, k + 1)][1] - p[Math.max(0, k - 1)][1], p[Math.min(last, k + 1)][0] - p[Math.max(0, k - 1)][0]));
  const size = (k) => w * 0.5 * (0.04 + 0.96 * Math.sin(Math.PI * (0.16 + 0.83 * (k / last))) ** 0.8);
  const at = (k, o) => [p[k][0] + Math.sin(dirs[k]) * size(k) * o, p[k][1] - Math.cos(dirs[k]) * size(k) * o];
  const band = (a, b) => path(`${poly(p.map((_, k) => at(k, a)))}L${poly(p.map((_, k) => at(k, b)).reverse()).slice(1)}Z`);
  const stops = [[51, 36, 15], [110, 92, 60], [194, 173, 126], [221, 205, 163], [255, 250, 240]];
  const tone = (g) => {
    const q = Math.max(0, Math.min(3.999, g * 4));
    return `rgb(${stops[Math.floor(q)].map((c, m) => Math.round(lerp(c, stops[Math.floor(q) + 1][m], q % 1))).join(',')})`;
  };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#1e150a';
  ctx.lineWidth = 9;
  ctx.stroke(band(1, -1));
  ctx.fillStyle = tone(0.4);
  ctx.fill(band(1, -1));
  // Light every strip across the band by the direction its moulded surface faces
  const strips = 9;
  for (let k = 0; k < last; k += 1) {
    for (let n = 0; n < strips; n += 1) {
      const o = 1 - ((n + 0.5) / strips) * 2;
      const slope = Math.sin(o * Math.PI * 1.5) * 0.9 + o * 0.5;
      const lit = Math.sin(dirs[k]) * slope * 0.55 + Math.cos(dirs[k]) * slope * 0.8;
      ctx.strokeStyle = tone(0.55 + 0.55 * lit - dim * 0.14);
      ctx.lineWidth = (size(k) * 2) / strips + 1.2;
      ctx.beginPath();
      ctx.moveTo(...at(k, o * 0.94));
      ctx.lineTo(...at(k + 1, o * 0.94));
      ctx.stroke();
    }
  }
  ctx.restore();
}

const lidOpen = (t) => {
  const c = ((t % 4.1) + 4.1) % 4.1;
  return c < 3.84 ? 1 : Math.abs(c - 3.97) / 0.13;
};

const LASHES = [[33, 246, 161, 160, 159, 158, 157, 173, 133], [362, 398, 384, 385, 386, 387, 388, 466, 263]];
const LOWER = [[33, 7, 163, 144, 145, 153, 154, 155, 133], [362, 382, 381, 380, 374, 373, 390, 249, 263]];
const INNER_LIP = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];

function paintFace(ctx, t, talking, pose, gaze) {
  const jaw = talking ? Math.max(0, 0.42 + 0.4 * Math.sin(t * 18) + 0.25 * Math.sin(t * 29)) : 0;
  const lids = lidOpen(t) * 0.86;
  const head = renderHead(makeCanvas, { pose, jaw, lids, brow: 0.55, unit: 2 });
  const pick = (list) => list.map((i) => head.at(i));
  // Mouth cavity and teeth sit behind the lips
  const mouth = path(`${poly(pick(INNER_LIP))}Z`);
  ctx.fillStyle = '#2a0d12';
  ctx.fill(mouth);
  if (jaw > 0.12) {
    const [x, y] = head.at(13);
    airbrush(ctx, mouth, [[`M${f(x - 62)},${f(y - 20)}h124v${f(24 + jaw * 6)}q-62,10 -124,0Z`, '#d2c3bb', 3, 0.9]]);
  }
  // Eyeballs, seen through the lids
  [[-144, 0], [145, 1]].forEach(([ex, n]) => {
    const [x, y] = poseHead([ex + gaze[0] * 16, -5 + gaze[1] * 8, 30], pose);
    const ring = pick([...LASHES[n], ...[...LOWER[n]].reverse()]);
    ctx.save();
    ctx.clip(path(`${poly(ring)}Z`));
    ctx.fillStyle = n ? '#d6cac3' : '#b3a5a0';
    ctx.fillRect(ex - 120, -80, 240, 160);
    ctx.translate(x, y);
    airbrush(ctx, null, [
      ['M-31,0A31,31 0 1 0 31,0A31,31 0 1 0 -31,0Z', '#1a1110', 1.2],
      ['M-25,3A25,24 0 1 0 25,3A25,24 0 1 0 -25,3Z', '#4a3127', 2.5],
      ['M-20,11A20,13 0 1 0 20,11A20,13 0 1 0 -20,11Z', '#74523e', 3.5, 0.9],
      ['M-13,0A13,13 0 1 0 13,0A13,13 0 1 0 -13,0Z', '#050304', 0.8],
      ['M4,-8A6,6 0 1 0 16,-8A6,6 0 1 0 4,-8Z', '#ffffff', 0.4],
      ['M-18,12A5,4 0 1 0 -8,12A5,4 0 1 0 -18,12Z', '#d2c3bb', 0.8, 0.8],
    ]);
    ctx.restore();
    // Shadow the upper lid drops on the eyeball
    ctx.save();
    ctx.clip(path(`${poly(ring)}Z`));
    line(ctx, poly(pick(LASHES[n])), '#1a0f10', 20, 0.55, 4);
    ctx.restore();
  });
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(head.canvas, head.box[0], head.box[1], head.box[2] - head.box[0], head.box[3] - head.box[1]);
  // Lashes, waterline and brow hairs
  LASHES.forEach((list, n) => {
    const p = pick(list);
    line(ctx, poly(p.slice(n ? 1 : 0, n ? undefined : -1)), '#120a0c', 8, 1, 0.4);
    const outer = n ? p.at(-1) : p[0];
    const dir = n ? 1 : -1;
    line(ctx, `M${f(outer[0] - dir * 26)},${f(outer[1] - 9)}L${f(outer[0] + dir * 5)},${f(outer[1] - 1)}`, '#1a0f10', 5, 0.8);
    line(ctx, poly(pick(LOWER[n]).slice(1, -1)), '#5a3a34', 4, 0.6, 1);
  });
  for (const [upper, lower] of [[[107, 66, 105, 63, 70], [55, 65, 52, 53, 46]], [[336, 296, 334, 293, 300], [285, 295, 282, 283, 276]]]) {
    const u = spline(pick(upper), 26);
    const l = spline(pick(lower), 26);
    for (let i = 0; i < 26; i += 1) {
      const k = i / 26;
      const lo = [lerp(l[i][0], u[i][0], 0.12), lerp(l[i][1], u[i][1], 0.12 + 0.4 * k * k)];
      const hi = [lerp(u[i + 1][0], l[i + 1][0], 0.22), lerp(u[i + 1][1], l[i + 1][1], 0.22 + 0.25 * k)];
      line(ctx, `M${f(lo[0])},${f(lo[1])}L${f(hi[0])},${f(hi[1])}`, i % 3 ? '#1a1112' : '#33231f', 6 - 3 * k, 0.3 + 0.5 * Math.min(1, k * 5), 0.8);
    }
  }
}

function paintEar(ctx) {
  const ear = path('M286,20C300,-10 350,-16 378,14C402,50 396,120 372,170C354,212 318,240 292,222Z');
  ctx.fillStyle = '#c9a193';
  ctx.fill(ear);
  airbrush(ctx, ear, [
    ['M280,0L318,0C306,70 306,150 312,240L280,240Z', '#7a564e', 14, 0.9],
    ['M322,40C346,30 366,50 362,90C352,130 334,150 328,130C340,100 336,70 322,40Z', '#85584f', 8, 0.9],
    ['M350,0C392,10 404,80 376,160C388,90 380,40 350,0Z', '#ecd0c3', 6],
    ['M300,186C320,180 340,190 334,214L300,226Z', '#dcb8a2', 8, 0.9],
  ]);
}

function paintNeck(ctx) {
  const neck = path('M-184,330C-170,470 -176,560 -232,640L-130,960L180,640C214,560 214,450 222,320Z');
  ctx.fillStyle = '#c49c87';
  ctx.fill(neck);
  airbrush(ctx, neck, [
    ['M-260,300L260,300L230,470C140,560 -20,590 -120,530L-190,440Z', '#654541', 26, 0.95],
    ['M-240,360L-120,420C-110,560 -130,700 -120,960L-300,700Z', '#4a2f2e', 30, 0.8],
    ['M80,540C120,560 150,600 110,680C60,760 -20,850 -80,900C-40,760 40,650 80,540Z', '#dcb8a2', 26, 0.7],
    ['M-300,300L300,300L300,980L-300,980Z', '#fbe6d2', 0, 1, 'multiply'],
    ['M-40,560C-20,600 -30,660 -60,700C-70,650 -62,600 -40,560Z', '#8f6a60', 12, 0.7],
    ['M-20,700C-60,730 -120,700 -170,660L-160,690C-120,730 -70,760 -30,740Z', '#7a564e', 9, 0.6],
  ]);
}

function speckle(ctx, clip, n, seed, box, colors, size = 5) {
  ctx.save();
  ctx.clip(clip);
  for (let i = 0; i < n; i += 1) {
    const r = (k) => seededValue(`${seed}:${k}${i}`);
    ctx.globalAlpha = 0.35 + r('a') * 0.6;
    ctx.fillStyle = colors[Math.floor(r('c') * colors.length)];
    ctx.fillRect(lerp(box[0], box[2], r('x')), lerp(box[1], box[3], r('y')), size * (0.5 + r('s')), size * (0.5 + r('s')));
  }
  ctx.restore();
}

function paintRobes(ctx) {
  const mirror = (fn) => [-1, 1].forEach((s) => fn(s));
  // Wide blue sleeves
  mirror((s) => {
    const d = s > 0
      ? 'M840,900C1040,960 1200,1100 1280,1400C1340,1650 1380,2000 1400,2700L640,2700C660,2100 700,1500 840,900Z'
      : 'M-760,900C-960,940 -1120,1080 -1210,1380C-1290,1650 -1330,2000 -1360,2700L-600,2700C-610,2100 -640,1500 -760,900Z';
    const p = path(d);
    ctx.fillStyle = '#0f3672';
    ctx.fill(p);
    const X = (q) => q.replace(/(-?\d+),(-?\d+)/g, (_, a, b) => `${s * Number(a)},${b}`);
    airbrush(ctx, p, [
      [X('M1000,1000C1140,1100 1230,1300 1270,1600L1180,2000C1160,1600 1100,1300 960,1100Z'), '#2f78bd', 40, s > 0 ? 0.95 : 0.55],
      [X('M700,1200L900,1300C920,1700 900,2200 860,2700L600,2700Z'), '#050c1f', 46, 0.95],
      [X('M1000,1500C1060,1800 1060,2200 1040,2700L970,2700C1000,2200 1000,1800 960,1480Z'), '#081737', 22, 0.9],
      [X('M1080,1500C1140,1800 1150,2200 1140,2700L1100,2700C1110,2200 1110,1800 1050,1480Z'), '#3a86c8', 16, s > 0 ? 0.8 : 0.4],
      [X('M1220,1700C1260,2000 1270,2300 1270,2700L1220,2700C1226,2300 1220,2000 1180,1700Z'), '#081737', 20, 0.8],
    ]);
  });
  // Dark scaled caps under the shoulder ornament
  mirror((s) => {
    const p = path(s > 0 ? 'M900,800C1040,860 1140,1000 1170,1210C1060,1330 920,1400 760,1400L780,900Z' : 'M-880,760C-1000,820 -1080,960 -1090,1160C-1000,1290 -880,1360 -740,1360L-740,860Z');
    ctx.fillStyle = '#0b1a30';
    ctx.fill(p);
    airbrush(ctx, p, [[s > 0 ? 'M980,820C1100,920 1160,1060 1170,1200L1090,1200C1080,1060 1040,940 940,850Z' : 'M-960,790C-1060,880 -1090,1000 -1090,1100L-1040,1100C-1030,1000 -1000,900 -930,830Z', '#33587a', 24, 0.8]]);
    for (let r = 0; r < 7; r += 1) {
      for (let i = 0; i < 9; i += 1) {
        const a = -1.05 + i * 0.22;
        const rad = 170 + r * 52;
        const x = s > 0 ? 780 + Math.cos(a) * rad : -760 - Math.cos(a) * rad;
        const y = 1060 + Math.sin(a) * rad;
        ctx.save();
        ctx.clip(p);
        ctx.fillStyle = (i + r) % 3 ? '#6d9cba' : '#e8d3a5';
        ctx.fillRect(x, y, 11, 11);
        ctx.restore();
      }
    }
  });
  // Night-coloured undershirt in the V
  const under = path('M-232,560L-124,940L190,560L240,700L-120,1760L-340,1000Z');
  ctx.fillStyle = '#111a2e';
  ctx.fill(under);
  speckle(ctx, under, 260, 'under', [-330, 760, 200, 1700], ['#6d9cba', '#ad8b50', '#33587a', '#bcdbe8'], 9);
  // Pale silk robe, left over right
  const silk = (d, layers) => {
    const p = path(d);
    ctx.fillStyle = '#93bdd3';
    ctx.fill(p);
    airbrush(ctx, p, layers);
    return p;
  };
  silk('M-230,540C-300,570 -360,590 -400,610C-560,1200 -640,1900 -640,2700L40,2700L-250,1660C-330,1300 -330,900 -230,540Z', [
    ['M-420,600L-330,600C-430,1100 -500,1700 -520,2700L-680,2700Z', '#4d7a9c', 40, 0.85],
    ['M-300,900C-350,1200 -330,1500 -260,1700L-120,2300L-220,2300C-360,1800 -400,1300 -340,900Z', '#93bdd3', 26, 0.9],
    ['M-240,540L-300,570C-340,760 -350,900 -340,1040L-300,900C-290,760 -270,640 -240,540Z', '#bcdbe8', 14, 0.9],
  ]);
  const right = silk('M196,520C260,530 330,560 390,600C330,1200 250,1900 220,2700L-600,2700C-420,2300 -260,1900 -110,1460C20,1120 130,820 196,520Z', [
    ['M400,600L300,640C240,1100 190,1700 150,2700L300,2700Z', '#33587a', 40, 0.85],
    ['M190,560C130,860 20,1150 -100,1480L-260,1900L-180,1900C-20,1560 130,1200 230,760Z', '#bcdbe8', 22, 0.95],
    ['M100,1300C40,1700 -80,2100 -200,2700L-60,2700C40,2200 110,1800 160,1300Z', '#4d7a9c', 24, 0.8],
  ]);
  ctx.save();
  ctx.clip(right);
  for (const d of ['M190,900C120,980 210,1040 130,1130C60,1210 150,1270 70,1370C0,1460 60,1540 -30,1640', 'M230,960C170,1050 240,1110 170,1200C110,1290 180,1350 110,1450', 'M130,1130c-40,-30 -70,10 -40,34c24,16 44,-10 26,-26', 'M170,1200c44,-24 66,14 40,36']) line(ctx, d, '#33587a', 9, 0.8);
  ctx.restore();
  for (const d of ['M-420,900C-360,980 -440,1040 -380,1130C-330,1220 -430,1280 -370,1390C-320,1480 -390,1560 -320,1680', 'M-470,1000C-420,1080 -480,1150 -430,1240', 'M-380,1130c40,-26 66,16 36,36']) line(ctx, d, '#33587a', 9, 0.75);
  // White edge and brocade inner collar
  airbrush(ctx, null, [
    ['M196,512L300,540C250,760 180,960 100,1130L40,1010C110,850 170,690 196,512Z', '#e4f3f8', 4],
    ['M270,540L306,544C256,770 190,960 104,1134L84,1100C170,930 230,750 270,540Z', '#93bdd3', 8, 0.9],
    ['M-236,528L-330,570C-330,740 -300,900 -262,1040L-190,960C-220,820 -240,690 -236,528Z', '#bcdbe8', 5],
    ['M-196,470L-246,520C-240,690 -200,840 -140,990L-104,900C-150,780 -190,640 -196,470Z', '#3a3630', 3],
    ['M216,450L250,520C190,700 40,860 -160,1080L-200,1000C-30,850 150,680 216,450Z', '#4a4438', 3],
  ]);
  line(ctx, 'M-196,476C-190,640 -150,780 -104,900', '#1a2348', 13);
  line(ctx, 'M218,456C150,680 -20,850 -190,1000', '#1a2348', 13);
  line(ctx, 'M-222,520C-216,680 -176,830 -130,950M236,510C176,700 30,860 -168,1050', '#cfb079', 7, 0.8);

  // Teal vest over the shoulders, with shimmering weave
  mirror((s) => {
    const p = path(s > 0
      ? 'M400,590C560,610 820,680 1000,780C930,980 850,1180 790,1400C700,1800 660,2200 650,2700L230,2700C260,2000 330,1300 400,590Z'
      : 'M-400,600C-560,610 -760,630 -900,680C-880,900 -830,1150 -780,1400C-740,1800 -720,2200 -720,2700L-660,2700C-640,1900 -560,1200 -400,600Z');
    ctx.fillStyle = s > 0 ? '#128291' : '#0c6476';
    ctx.fill(p);
    airbrush(ctx, p, s > 0 ? [
      ['M420,600C600,620 800,680 960,770L880,900C740,800 560,740 420,740Z', '#52bfc0', 40, 0.75],
      ['M400,1300L800,1300L660,2700L230,2700Z', '#154c93', 90, 0.85],
      ['M820,1000L1010,780L800,1500L650,2700L560,2700C640,2100 720,1500 820,1000Z', '#052f40', 34, 0.85],
      ['M400,600L470,620C400,1200 330,1900 310,2700L230,2700Z', '#052f40', 26, 0.8],
      ['M520,900C560,1200 500,1600 470,2000L540,2000C590,1600 640,1200 610,900Z', '#26a0a8', 34, 0.7],
    ] : [
      ['M-880,690C-760,650 -560,630 -420,640L-470,760C-600,740 -760,760 -860,810Z', '#26a0a8', 34, 0.8],
      ['M-420,620C-520,1000 -600,1500 -640,2200L-560,2200L-400,640Z', '#052f40', 30, 0.9],
      ['M-900,1300L-560,1300L-600,2700L-800,2700Z', '#0f3672', 80, 0.9],
    ]);
    speckle(ctx, p, 420, `vest${s}`, s > 0 ? [260, 640, 1000, 2300] : [-900, 660, -420, 2300], ['#52bfc0', '#26a0a8', '#0c6476', '#bcdbe8'], 8);
  });
  // Sculpted gold lapels
  for (const [d, edge, curls] of [
    ['M366,560C410,570 450,590 478,616C420,1000 330,1400 230,1840L96,1840C200,1400 300,980 366,560Z', 'M468,616C410,1000 320,1400 222,1830', [[405, 700], [372, 850], [336, 1000], [296, 1150], [258, 1290], [216, 1430], [182, 1570], [152, 1710]]],
    ['M-392,582C-350,574 -316,566 -286,566C-400,960 -530,1360 -590,1760L-664,1760C-620,1360 -500,960 -392,582Z', 'M-296,570C-410,960 -540,1360 -600,1750', [[-376, 700], [-424, 850], [-470, 1000], [-514, 1150], [-552, 1300], [-586, 1450], [-610, 1600]]],
  ]) {
    const p = path(d);
    ctx.fillStyle = '#9a855a';
    ctx.fill(p);
    airbrush(ctx, p, [[d, '#ddcda3', 26, 0.95], ['M-420,560L-300,560L-560,1800L-700,1800Z M340,540L396,560L150,1860L60,1860Z', '#846532', 15, 0.7]]);
    line(ctx, edge, '#fbf1d3', 13, 0.95);
    const run = (k) => curls.map(([x, y], n) => [x + (k - 1) * 30 + Math.sin(n * 1.15 + k * 1.9) * 20, y - 60]);
    ctx.save();
    ctx.clip(p);
    [0, 2, 1].forEach((k) => ribbon(ctx, run(k), 58 - k * 6, k === 0));
    ctx.restore();
    line(ctx, d, '#33240f', 8, 0.9);
  }
  // Moulded gold on the shoulders: nested loops hanging from the tip, long ribbons trailing down
  const loops = [
    [[-250, 330], [-200, 440], [-210, 560], [-280, 690]],
    [[10, -20], [48, 150], [34, 340], [-40, 510], [-130, 660]],
    [[-60, -30], [-26, 130], [-66, 300], [-160, 440], [-270, 540], [-360, 540], [-370, 470], [-310, 460]],
    [[-150, -44], [-104, 70], [-140, 200], [-236, 300], [-336, 340], [-392, 290], [-350, 236], [-300, 262]],
    [[-250, -60], [-200, 40], [-228, 130], [-310, 196], [-396, 190], [-420, 126], [-366, 96], [-334, 128]],
    [[-350, -78], [-300, 0], [-326, 60], [-396, 84], [-452, 50], [-440, 6]],
    [[-440, -96], [-300, -76], [-140, -58], [16, -30]],
  ];
  for (const [side, dx, dy] of [[1, 930, 724], [-0.9, -850, 676]]) {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(side, 1);
    const plate = path(`${poly(spline([[-250, -52], [6, -6], [46, 260], [0, 460], [-90, 640], [-200, 660], [-140, 500], [-90, 330], [-70, 160], [-190, 70], [-250, -52]], 50))}Z`);
    ctx.fillStyle = '#846532';
    ctx.fill(plate);
    airbrush(ctx, plate, [['M20,-30L-440,-90L-460,120L-60,200Z', '#ddcda3', 34, 0.75], ['M-40,240L-120,680L-420,560L-240,260Z', '#5a421d', 34, 0.7]]);
    loops.forEach((pts, k) => ribbon(ctx, pts, [40, 74, 72, 66, 56, 44, 40][k], k < 1));
    ctx.restore();
  }
}

function paintPin(ctx) {
  line(ctx, 'M-420,-228L-330,-206', '#33587a', 20);
  line(ctx, 'M-424,-232L-330,-210', '#e4f3f8', 12);
  line(ctx, 'M370,-46L496,-12', '#33587a', 18);
  line(ctx, 'M370,-50L496,-16', '#ffffff', 10);
  airbrush(ctx, null, [['M-450,-234a22,18 0 1 0 44,0a22,18 0 1 0 -44,0Z', '#e4f3f8', 2]]);
}

/**
 * Close-up of Hàn Lập; (x, y) in 180x320 stage units is the point between the eyes.
 * `yaw` and `pitch` (radians) turn the head up to about 0.35; `gaze` is [-1..1, -1..1].
 */
export function paintHanLap3d(ctx, { x, y, t = 0, talking = false, scale = 1, yaw = -0.1, pitch = 0, gaze = [0, 0] }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale / 12, scale / 12);
  const breath = Math.sin(t * 1.6) * 7;
  const pose = {
    yaw: yaw + Math.sin(t * 0.7) * 0.025,
    pitch: pitch + Math.sin(t * 0.9) * 0.012 + (talking ? Math.sin(t * 4.1) * 0.014 : 0),
    roll: Math.sin(t * 0.8) * 0.01,
  };
  // Hair is flat art: each layer follows the skull point it grows from
  const follow = (p, fn) => {
    const q = poseHead(p, pose);
    ctx.save();
    ctx.translate(q[0], q[1]);
    ctx.rotate(pose.roll);
    ctx.translate(-p[0], -p[1]);
    fn();
    ctx.restore();
  };
  follow([0, -100, 330], () => {
    lock(ctx, [[-250, -250], [-370, 60], [-430, 420], [-560, 760], [-690, 980]], [[40, -150], [-60, 200], [-150, 520], [-260, 780], [-380, 1010]], 105, 'backL', { clumps: 9, spread: 90, t, sway: 16, shine: [[0.45, 0.2, 0.3]], side: 0.2, width: 8 });
    lock(ctx, [[60, -150], [160, 260], [230, 560], [330, 760], [400, 900]], [[290, -200], [400, 100], [450, 440], [560, 700], [700, 880]], 105, 'backR', { clumps: 9, spread: 90, t, sway: 16, shine: [[0.5, 0.2, 0.6]], side: 0.8, width: 8 });
  });
  ctx.save();
  ctx.translate(0, breath);
  paintNeck(ctx);
  paintRobes(ctx);
  ctx.restore();
  follow([0, -200, 200], () => {
    paintPin(ctx);
    // Skull hair combed back, behind the parting
    ctx.fillStyle = '#0c090c';
    ctx.fill(path('M-330,60C-392,-180 -340,-400 -180,-496C-60,-560 150,-568 270,-496C390,-410 420,-170 340,60Z'));
    lock(ctx, [[70, -400], [-90, -585], [-300, -500], [-390, -270], [-352, -40], [-290, 120]], [[80, -380], [-20, -430], [-180, -380], [-270, -220], [-290, -20], [-270, 120]], 195, 'crownL', { clumps: 11, shine: [[0.3, 0.13, 0.42], [0.62, 0.12, 0.25]], side: 0.25, tone: [122, 112, 122], width: 6.5 });
    lock(ctx, [[70, -390], [40, -620], [150, -640], [310, -520], [410, -290], [366, -60], [318, 60]], [[80, -370], [110, -440], [170, -430], [250, -350], [300, -220], [306, -60], [296, 60]], 195, 'crownR', { clumps: 11, shine: [[0.34, 0.12, 0.75], [0.6, 0.1, 0.4]], side: 0.3, width: 6.5 });
    lock(ctx, [[-230, -470], [-150, -590], [0, -625], [150, -628], [260, -560]], [[-60, -400], [-20, -440], [60, -450], [130, -450], [200, -420]], 105, 'crownT', { clumps: 8, shine: [[0.45, 0.2, 0.4]], side: 0.4, width: 6.5 });
  });
  follow([330, 80, 230], () => paintEar(ctx));
  paintFace(ctx, t, talking, pose, gaze);
  // Long locks over the chest
  ctx.save();
  ctx.translate(0, breath);
  lock(ctx, [[318, 20], [226, 480], [176, 860], [150, 1400], [70, 1960]], [[342, 20], [306, 520], [272, 900], [226, 1420], [96, 2000]], 90, 'lockR', { clumps: 4, spread: 46, t, sway: 22, shine: [[0.22, 0.12, 0.7], [0.55, 0.14, 0.4]], width: 6.5 });
  lock(ctx, [[-344, 20], [-362, 520], [-480, 900], [-600, 1400], [-690, 1860]], [[-318, 20], [-294, 540], [-380, 940], [-510, 1430], [-660, 1890]], 90, 'lockL', { clumps: 4, spread: 46, t, sway: 22, shine: [[0.25, 0.14, 0.4], [0.6, 0.14, 0.25]], side: 0.7, tone: [122, 112, 122], width: 6.5 });
  ctx.restore();
  follow([0, -240, -20], () => {
    // Soft root line, then dark hair drawn up from the peak to the parting
    airbrush(ctx, null, [['M-240,-50C-220,-170 -180,-240 -110,-272C-50,-282 -8,-276 26,-252C76,-278 150,-286 206,-262C240,-220 256,-160 266,-50L320,-330L-300,-330Z', '#1c1314', 9, 0.85]]);
    lock(ctx, [[-236, -60], [-250, -300], [-110, -450], [80, -430]], [[26, -262], [36, -306], [66, -360], [92, -414]], 170, 'peakL', { clumps: 8, roots: [[-236, -60], [-214, -170], [-170, -246], [-110, -282], [-50, -286], [26, -262]], shine: [[0.75, 0.22, 0.35]], side: 0.2, ragged: 0 });
    lock(ctx, [[26, -262], [44, -310], [70, -364], [92, -414]], [[264, -60], [300, -300], [210, -430], [100, -440]], 140, 'peakR', { clumps: 7, roots: [[26, -262], [90, -284], [160, -290], [214, -262], [246, -180], [264, -60]], shine: [[0.65, 0.22, 0.5]], side: 0.5, ragged: 0 });
    // The two front locks: over the parting, round the temples, down in front of the ears
    lock(ctx, [[92, -404], [-60, -560], [-280, -450], [-368, -230], [-338, 20], [-322, 230], [-316, 400]], [[96, -396], [-30, -440], [-150, -350], [-214, -180], [-246, 20], [-292, 230], [-308, 420]], 180, 'frontL', { clumps: 8, spread: 60, t, sway: 5, shine: [[0.27, 0.1, 0.85], [0.6, 0.12, 0.3]], ragged: 0.4, side: 0.45, tone: [132, 118, 118], width: 6 });
    lock(ctx, [[90, -404], [160, -440], [236, -330], [256, -170], [266, 0], [294, 210], [316, 380]], [[92, -414], [230, -540], [376, -370], [382, -180], [338, 20], [334, 210], [322, 390]], 165, 'frontR', { clumps: 7, spread: 60, t, sway: 5, shine: [[0.28, 0.1, 0.95], [0.58, 0.12, 0.5]], ragged: 0.4, side: 0.6, tone: [152, 126, 112], width: 6 });
    // Loose hairs
    for (let i = 0; i < 46; i += 1) {
      const v = seededValue(`fly:${i}`);
      const w = seededValue(`fly2:${i}`);
      const a = -2.75 + (i / 45) * 2.5;
      const at = (q, rad) => [24 + Math.cos(q) * 392 * rad, -210 + Math.sin(q) * 322 * rad];
      const dir = a < -1.45 ? -1 : 1;
      line(ctx, poly(spline([at(a, 0.93), at(a + dir * (0.12 + v * 0.1), 1.0 + w * 0.025), at(a + dir * (0.26 + v * 0.2), 0.99 + w * 0.06)], 8)), v > 0.6 ? '#40373c' : '#1d1617', 3.5 + v * 2, 0.8);
    }
    // A few wisps crossing the left temple
    for (const [q, w] of [[[[-150, -330], [-206, -170], [-232, 0], [-226, 170]], 4], [[[-120, -330], [-186, -190], [-216, -40], [-238, 110]], 3]]) line(ctx, poly(spline(q, 14)), '#241a1c', w, 0.8);
  });
  ctx.restore();
}

/** Misty ravine: waterfall, old trees with hanging vines, drifting spores. Stage units. */
export function paintRavine3d(ctx, { t = 0 } = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, 320);
  ['#1d4a55', '#2f6672', '#4d8894', '#2f6672', '#0f3672'].forEach((c, i) => g.addColorStop(i / 4, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 180, 320);
  airbrush(ctx, null, [
    ['M18,0L58,0L64,200L8,200Z', '#79aeb6', 9, 0.9],
    ['M30,0L46,0L50,190L24,190Z', '#dceff0', 7, 0.6],
    ['M-20,180C30,150 90,170 120,200L120,260L-20,260Z', '#79aeb6', 16, 0.8],
    ['M80,40L180,20L180,240L90,220Z', '#15463f', 22, 0.6],
    ['M96,60a26,34 0 1 0 52,0a26,34 0 1 0 -52,0ZM60,20a16,30 0 1 0 32,0a16,30 0 1 0 -32,0ZM140,130a20,30 0 1 0 40,0a20,30 0 1 0 -40,0Z', '#22604f', 9, 0.55],
    ['M70,90a14,22 0 1 0 28,0a14,22 0 1 0 -28,0ZM120,120a14,40 0 1 0 28,0a14,40 0 1 0 -28,0ZM0,80a8,40 0 1 0 16,0a8,40 0 1 0 -16,0Z', '#79aeb6', 9, 0.4],
  ]);
  for (let i = 0; i < 34; i += 1) {
    const v = seededValue(`fall:${i}`);
    const len = 26 + v * 40;
    const y = ((v * 733 + t * (52 + v * 30)) % 250) - 50;
    line(ctx, `M${f(20 + ((v * 97) % 1) * 38)},${f(y)}l0.4,${f(len)}`, v > 0.5 ? '#ffffff' : '#4d8894', 0.9, 0.5);
  }
  for (const [d, w] of [['M150,330C142,240 156,180 146,110C140,70 152,30 160,-10', 25], ['M150,150C166,110 176,90 196,76', 11], ['M146,110C128,86 116,70 92,64', 7], ['M2,330C-6,240 6,150 -4,-10', 16]]) {
    line(ctx, d, '#0d312e', w, 0.85, 2.6);
    line(ctx, d.replace(/M(-?\d+)/, (_, a) => `M${Number(a) - 3}`), '#22604f', w * 0.4, 0.7, 3);
  }
  for (let i = 0; i < 46; i += 1) {
    const v = seededValue(`vine:${i}`);
    const x = v < 0.25 ? v * 60 : 84 + ((v * 53) % 1) * 100;
    const len = 30 + ((v * 191) % 1) * 90;
    const sway = Math.sin(t * 0.9 + i) * 1.6;
    line(ctx, `M${f(x)},-4Q${f(x + sway)},${f(len / 2)} ${f(x + sway * 1.6)},${f(len)}`, ['#081f1d', '#15463f', '#22604f', '#3b7f62'][i % 4], 0.7 + v * 0.9, 0.55, 0.5);
    for (let j = 0; j < len / 3; j += 1) {
      const q = seededValue(`leaf:${i}:${j}`);
      const ly = j * 3 + q * 3;
      ctx.save();
      ctx.globalAlpha = 0.25 + q * 0.4;
      ctx.fillStyle = ['#0d312e', '#15463f', '#22604f', '#3b7f62'][Math.floor(((q * 37) % 1) * 4)];
      ctx.beginPath();
      ctx.ellipse(x + sway * (ly / len) * 1.6 + (q - 0.5) * 6, ly, 1 + q * 1.3, 0.8 + q * 0.7, q * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const x = ((i * 47 + t * 5) % 260) - 40;
    airbrush(ctx, null, [[`M${f(x - 50)},${150 + i * 22}a50,13 0 1 0 100,0a50,13 0 1 0 -100,0Z`, '#79aeb6', 9, 0.22]]);
  }
}

/** Green spirit light drifting past the camera. Stage units. */
export function paintSpirit3d(ctx, { t = 0, count = 34 } = {}) {
  for (let i = 0; i < count; i += 1) {
    const v = seededValue(`sp:${i}`);
    const x = ((v * 613 + Math.sin(t * 0.7 + i) * 5 + t * (4 + v * 6)) % 190) - 5;
    const y = 320 - ((v * 977 + t * (9 + v * 15)) % 330);
    const a = 0.35 + 0.6 * Math.abs(Math.sin(t * 1.8 + i * 1.7));
    const r = 0.55 + v * 0.75;
    if (i % 4 === 0) airbrush(ctx, null, [[`M${f(x - r * 4)},${f(y)}a${f(r * 4)},${f(r * 4)} 0 1 0 ${f(r * 8)},0a${f(r * 4)},${f(r * 4)} 0 1 0 ${f(-r * 8)},0Z`, '#25d072', 2.4, a * 0.6]]);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = i % 4 ? '#acd2d5' : '#dcffe9';
    ctx.fillRect(x - r / 2, y - r / 2, r, r);
    ctx.restore();
  }
}
