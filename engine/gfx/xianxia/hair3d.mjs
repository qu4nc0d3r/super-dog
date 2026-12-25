/**
 * Long half-up hair, rendered strand by strand.
 *
 * 1. Flow: every strand is one unbroken curve given by a smooth function of its root on the scalp.
 *    Neighbouring roots give neighbouring curves, so there are no separate pieces to join.
 * 2. Clumps: strands drift towards the centre of their lock, then of a finer wisp, from root to tip.
 * 3. Shadow: a deep opacity map (Yuksel and Keyser 2008) stores how much hair lies between each
 *    point and the light, in layers that follow the hair surface.
 * 4. Shading: Kajiya-Kay with two shifted highlights; one depth buffer shared with the face.
 *
 * Coordinates are the face units of head3d.mjs (x right, y down, z away from the viewer).
 */

import { mulberry32 } from '../../core/random.mjs';
import { poseHead } from './head3d.mjs';

const lerp = (a, b, u) => a + (b - a) * u;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (p, q, u) => p.map((v, k) => lerp(v, q[k], u));
const unit = (v) => {
  const n = Math.hypot(...v) || 1;
  return v.map((q) => q / n);
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

const SKULL = [4, -112, 196];
const RADII = [340, 380, 300];
const KNOT = unit([0.05, -0.5, 0.86]);
const HAIRLINE = [[-284, 70, 120], [-268, -50, 62], [-240, -158, 10], [-186, -240, -22], [-116, -282, -46], [-52, -288, -54], [22, -274, -58], [92, -288, -52], [164, -284, -30], [222, -238, 4], [254, -150, 34], [276, -40, 84], [290, 70, 130]];
const PARTING = 0.567;
const STEPS = 56;

// Streamlines of the hair that falls from the parting: innermost and outermost, crown to chest
const FALLS = [
  {
    inner: [[78, -396, -66], [4, -442, -98], [-112, -396, -108], [-204, -232, -84], [-250, -10, -14], [-272, 180, 28], [-302, 500, 60], [-398, 940, 60], [-535, 1430, 60], [-655, 1890, 60]],
    outer: [[72, -486, 96], [-96, -532, 60], [-280, -424, 66], [-352, -190, 116], [-350, 40, 132], [-338, 290, 120], [-366, 520, 110], [-462, 900, 90], [-588, 1400, 80], [-685, 1820, 80]],
    behind: [[-372, 290, 230], [-432, 500, 320], [-530, 760, 330], [-650, 1010, 330]],
  },
  {
    inner: [[88, -396, -66], [150, -428, -94], [226, -350, -84], [266, -200, -34], [280, -10, 30], [288, 190, 62], [262, 490, 70], [208, 890, 70], [172, 1400, 70], [95, 1900, 70]],
    outer: [[84, -486, 96], [222, -522, 66], [340, -392, 78], [372, -170, 122], [356, 50, 138], [342, 290, 126], [318, 520, 110], [272, 920, 90], [222, 1420, 80], [120, 1980, 80]],
    behind: [[378, 270, 230], [436, 450, 320], [532, 690, 330], [650, 900, 330]],
  },
];

/** Catmull-Rom point at q in 0..pts.length-1. */
function spline(pts, q) {
  const i = Math.min(pts.length - 2, Math.max(0, Math.floor(q)));
  const u = q - i;
  const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3));
}

/** Walk over the skull from a root towards the knot; `lift` raises the hair off the scalp. */
function overSkull(root, s, lift) {
  const rel = root.map((v, k) => (v - SKULL[k]) / RADII[k]);
  const start = Math.hypot(...rel);
  const a = unit(rel);
  const angle = Math.acos(clamp(dot(a, KNOT), -1, 1));
  const w = [Math.sin((1 - s) * angle) / Math.sin(angle), Math.sin(s * angle) / Math.sin(angle)];
  const r = lerp(start, 1 + lift, smooth(0, 0.35, s));
  return a.map((v, k) => SKULL[k] + RADII[k] * r * (v * w[0] + KNOT[k] * w[1]));
}

const hairline = (u) => spline(HAIRLINE, clamp(u) * (HAIRLINE.length - 1));

/** The flow field: control points of the strand rooted at (u, v). */
export function flow(kind, u, v) {
  if (kind === 2) {
    // Combed back over the skull to the knot
    const root = overSkull(hairline(u), v * 0.7, 0);
    return Array.from({ length: 9 }, (_, i) => overSkull(root, (i / 8) * 0.97, 0.04 + 0.11 * v * (1 - 0.75 * Math.abs(2 * u - 1))));
  }
  if (kind === 3) {
    // Rooted on the back of the head, hanging behind the shoulders
    const x = lerp(-1, 1, u);
    const spread = Math.sign(x) * Math.abs(x) ** 0.8;
    return [[x * 250, -140 + 60 * v, 400], [x * 330, 80, 400 - 60 * v], [spread * 390, 380, 370 - 40 * v], [spread * 470, 640, 350 - 40 * v], [spread * 600, 960, 340]];
  }
  const left = u < PARTING;
  const a = left ? (PARTING - u) / PARTING : (u - PARTING) / (1 - PARTING);
  const { inner, outer, behind } = FALLS[left ? 0 : 1];
  const q = clamp(0.42 * (1 - a) + 0.58 * v);
  let line = inner.map((p, k) => mix(p, outer[k], q));
  if (kind === 1) line = [...line.slice(0, 5), ...behind.map((p, k) => (k === 0 ? mix(line[5], p, 0.7) : [p[0] * lerp(0.8, 1.02, q), p[1], p[2]]))];
  const root = overSkull(hairline(u), v * 0.32, 0);
  // Find where the streamline passes over this root, rise into it and follow it
  let best = 0;
  let near = 1e9;
  for (let s = 0; s <= 4.6; s += 0.1) {
    const p = spline(line, s);
    const d = (p[0] - root[0]) ** 2 + (p[1] - root[1]) ** 2 + 0.3 * (p[2] - root[2]) ** 2;
    if (d < near) [near, best] = [d, s];
  }
  const over = spline(line, best + 0.12);
  const lift = mix(root, over, 0.6);
  const pts = [root, lift];
  for (let s = best + 0.75; s < line.length - 1; s += 0.75) pts.push(spline(line, s));
  pts.push(line[line.length - 1]);
  return pts;
}

/** Resample control points to STEPS + 1 points evenly along the part of the length that is kept. */
function resample(pts, keep) {
  const fine = Array.from({ length: 121 }, (_, i) => spline(pts, (i / 120) * (pts.length - 1)));
  const at = [0];
  for (let i = 1; i < fine.length; i += 1) at.push(at[i - 1] + Math.hypot(...fine[i].map((v, k) => v - fine[i - 1][k])));
  const total = at[120] * keep;
  const out = new Float32Array((STEPS + 1) * 3);
  let j = 0;
  for (let i = 0; i <= STEPS; i += 1) {
    // Denser near the head, where the curve bends most
    const d = total * (i / STEPS) ** 1.25;
    while (j < 119 && at[j + 1] < d) j += 1;
    const u = clamp((d - at[j]) / (at[j + 1] - at[j] || 1));
    for (let k = 0; k < 3; k += 1) out[i * 3 + k] = lerp(fine[j][k], fine[j + 1][k], u);
  }
  return out;
}

// kind, locks, wisps per lock, strands per wisp
const GROUPS = [[0, 74, 5, 9], [1, 78, 5, 9], [2, 120, 4, 8], [3, 90, 4, 7]];

let groom;
/** Grow all strands once, in head space. */
export function growHair() {
  if (groom) return groom;
  const strands = [];
  for (const [kind, locks, wisps, each] of GROUPS) {
    const rand = mulberry32(9100 + kind * 77);
    for (let c = 0; c < locks; c += 1) {
      const u = kind < 2 ? lerp(0.05, 0.95, (c + rand()) / locks) : (c + rand()) / locks;
      const a = u < PARTING ? (PARTING - u) / PARTING : (u - PARTING) / (1 - PARTING);
      // Inner hair comes forward over the chest, outer hair goes behind the shoulder
      const v = kind === 0 ? rand() ** 1.5 * 0.62 : kind === 1 ? 0.3 + 0.7 * rand() : rand();
      const short = kind === 0 && a > 0.45 && rand() < 0.6;
      const length = short ? 0.2 + 0.2 * rand() : 0.84 + 0.16 * rand();
      // A lock never crosses the parting
      const own = (x) => (kind > 1 ? clamp(x, 0.012, 0.988) : u < PARTING ? clamp(x, 0.012, PARTING - 0.002) : clamp(x, PARTING + 0.002, 0.988));
      const phase = rand() * 6.28;
      const wander = [(rand() - 0.5) * 2, (rand() - 0.5) * 2];
      const lockTint = 0.62 + 0.76 * rand();
      const lockGuide = resample(flow(kind, u, v), length);
      for (let w = 0; w < wisps; w += 1) {
        const [du, dv] = [(rand() - 0.5) * 0.045, (rand() - 0.5) * 0.24];
        const wispOff = [(rand() - 0.5) * 2, (rand() - 0.5) * 2];
        const wispGuide = resample(flow(kind, own(u + du), clamp(v + dv)), length * (0.9 + 0.1 * rand()));
        for (let i = 0; i < each; i += 1) {
          const su = own(u + du + (rand() - 0.5) * 0.05);
          const sv = clamp(v + dv + (rand() - 0.5) * 0.22);
          const curve = resample(flow(kind, su, sv), length * (0.72 + 0.28 * rand()));
          const free = rand() < 0.045 ? 1 : 0;
          const off = [(rand() - 0.5) * 2, (rand() - 0.5) * 2, rand() * 6.28, rand() * 6.28];
          const soft = kind < 3 ? 15 * rand() ** 2.2 : 0;
          for (let k = 0; k <= STEPS; k += 1) {
            const s = k / STEPS;
            const lock = 0.62 * smooth(0.12, 0.75, s) * (free ? 0.4 : 1);
            const wisp = 0.82 * smooth(0.1, 0.85, s) * (free ? 0.3 : 1);
            const grown = smooth(0.12, 0.7, s);
            for (let m = 0; m < 3; m += 1) {
              const j = k * 3 + m;
              const inWisp = lerp(curve[j], wispGuide[j], wisp);
              curve[j] = lerp(inWisp, lerp(inWisp, lockGuide[j], 0.8), lock);
            }
            const body = kind === 0 ? 1 : 0.8;
            curve[k * 3] += grown * body * (wander[0] * 15 * Math.sin(s * 5 + phase) + wispOff[0] * lerp(17, 5, smooth(0.7, 1, s)) + off[0] * lerp(6, 2, smooth(0.6, 1, s)) + free * 26 * off[0] * s) + 2.4 * Math.sin(s * 17 + off[2]) * grown;
            curve[k * 3 + 2] += grown * (wander[1] * 14 + wispOff[1] * 12 + off[1] * 5) + 2.4 * Math.sin(s * 14 + off[3]) * grown;
            if (free) {
              const lifted = 26 * Math.sin(Math.PI * clamp(s * 1.6)) * Math.abs(off[1]);
              curve[k * 3] += (Math.sign(curve[k * 3]) * lifted) / 2;
              curve[k * 3 + 1] -= curve[k * 3 + 1] < -200 ? lifted : 0;
            }
            // A few roots start lower, so the hairline thins out instead of ending in an edge
            curve[k * 3 + 1] += soft * (1 - smooth(0, 0.05, s)) * (sv < 0.12 ? 1 : 0);
          }
          strands.push({ kind, curve, phase, tint: lockTint * (0.72 + 0.56 * rand()), shift: (rand() - 0.5) * 0.16, seed: Math.floor(rand() * 65536), free });
        }
      }
    }
  }
  groom = strands;
  return groom;
}

const LIGHT = unit([0.4, -0.62, -0.68]);
const SIDE = unit(cross(LIGHT, [0, 1, 0]));
const UP = cross(SIDE, LIGHT);
const CELL = 11;
const GRID = [260, 330];
const ORIGIN = [-1430, -1700];
const LAYERS = [0, 14, 40, 100, 260];

/** Deep opacity map: hair in front of each depth, in layers measured from the first hair hit. */
function opacityMap(points, count) {
  const [gw, gh] = GRID;
  const first = new Float32Array(gw * gh).fill(1e9);
  const layers = LAYERS.map(() => new Float32Array(gw * gh));
  const locate = (x, y, z) => [
    clamp((x * SIDE[0] + y * SIDE[1] + z * SIDE[2] - ORIGIN[0]) / CELL, 0, gw - 2),
    clamp((x * UP[0] + y * UP[1] + z * UP[2] - ORIGIN[1]) / CELL, 0, gh - 2),
    -(x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]),
  ];
  const n = STEPS + 1;
  const visit = (fn) => {
    for (let i = 0; i < count; i += 1) {
      for (let k = 0; k < STEPS; k += 1) {
        const a = (i * n + k) * 3;
        const len = Math.hypot(points[a + 3] - points[a], points[a + 4] - points[a + 1], points[a + 5] - points[a + 2]);
        const parts = Math.max(1, Math.round(len / 16));
        for (let q = 0; q < parts; q += 1) {
          const u = (q + 0.5) / parts;
          const [gx, gy, d] = locate(lerp(points[a], points[a + 3], u), lerp(points[a + 1], points[a + 4], u), lerp(points[a + 2], points[a + 5], u));
          fn(Math.round(gy) * gw + Math.round(gx), d, len / parts);
        }
      }
    }
  };
  visit((c, d) => { if (d < first[c]) first[c] = d; });
  // Fill the first-hit map over its neighbours so that single stray hairs do not cut holes
  const start = Float32Array.from(first);
  for (let c = gw + 1; c < gw * gh - gw - 1; c += 1) {
    let [sum, m] = [0, 0];
    for (const o of [0, -1, 1, -gw, gw, -gw - 1, -gw + 1, gw - 1, gw + 1]) if (first[c + o] < 1e8) { sum += first[c + o]; m += 1; }
    if (m) start[c] = Math.min(first[c], sum / m);
  }
  visit((c, d, len) => {
    for (let l = 1; l < LAYERS.length; l += 1) if (d - start[c] < LAYERS[l]) layers[l][c] += len / (CELL * CELL);
  });
  return (x, y, z) => {
    const [gx, gy, d] = locate(x, y, z);
    const [ix, iy] = [Math.floor(gx), Math.floor(gy)];
    let sum = 0;
    for (let q = 0; q < 4; q += 1) {
      const [ox, oy] = [q & 1, q >> 1];
      const c = (iy + oy) * gw + ix + ox;
      const deep = d - start[c];
      let amount = 0;
      if (deep > 0) {
        amount = layers[LAYERS.length - 1][c];
        for (let l = 1; l < LAYERS.length; l += 1) {
          if (deep < LAYERS[l]) {
            amount = lerp(layers[l - 1][c], layers[l][c], (deep - LAYERS[l - 1]) / (LAYERS[l] - LAYERS[l - 1]));
            break;
          }
        }
      }
      sum += amount * (ox ? gx - ix : 1 - gx + ix) * (oy ? gy - iy : 1 - gy + iy);
    }
    return sum;
  };
}

/** Pose, light and shade all strands. Shared by the passes behind and in front of the body. */
export function shadeHair(pose = {}, { t = 0, breath = 0 } = {}) {
  const strands = growHair();
  const n = STEPS + 1;
  const points = new Float32Array(strands.length * n * 3);
  const colors = new Float32Array(strands.length * n * 3);
  // The pose is affine: take its matrix from poseHead
  const o = poseHead([0, 0, 0], pose);
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => poseHead(e, pose).map((v, k) => v - o[k]));
  strands.forEach(({ curve, phase, kind }, i) => {
    for (let k = 0; k < n; k += 1) {
      const s = k / STEPS;
      const [x, y, z] = [curve[k * 3], curve[k * 3 + 1], curve[k * 3 + 2]];
      // Hair follows the head above the jaw and rests on the body below it
      const rest = smooth(120, 560, y);
      const sway = kind === 2 ? 0 : s * s * (13 * Math.sin(t * 1.4 + phase * 0.35 + s * 1.5) + 5 * Math.sin(t * 2.5 + phase)) * smooth(-100, 300, y);
      const j = (i * n + k) * 3;
      for (let m = 0; m < 3; m += 1) {
        const posed = o[m] + axes[0][m] * x + axes[1][m] * y + axes[2][m] * z;
        points[j + m] = lerp(posed, [x, y + breath, z][m], rest) + (m === 0 ? sway : 0);
      }
    }
  });
  const cover = opacityMap(points, strands.length);
  const half = unit([LIGHT[0], LIGHT[1], LIGHT[2] - 1]);
  const centre = poseHead(SKULL, pose);
  strands.forEach(({ tint, shift, kind }, i) => {
    for (let k = 0; k < n; k += 1) {
      const j = (i * n + k) * 3;
      const [p, q] = [Math.max(0, k - 1), Math.min(STEPS, k + 1)].map((e) => (i * n + e) * 3);
      const tx = points[q] - points[p];
      const ty = points[q + 1] - points[p + 1];
      const tz = points[q + 2] - points[p + 2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      const [x, y, z] = [points[j], points[j + 1], points[j + 2]];
      // Surface direction, used to shift the highlights and for the soft sky light
      let [nx, ny, nz] = [(x - centre[0]) / RADII[0], Math.min(0, (y - centre[1]) / RADII[1]), (z - centre[2]) / RADII[2]];
      if (y > 0) nz = lerp(nz, -1, smooth(0, 300, y));
      const nl = Math.hypot(nx, ny, nz) || 1;
      [nx, ny, nz] = [nx / nl, ny / nl, nz / nl];
      const th = (tx * half[0] + ty * half[1] + tz * half[2]) / tl;
      const nh = nx * half[0] + ny * half[1] + nz * half[2];
      const spec = (move, power) => {
        const e = move + shift;
        const c = (th + e * nh) / Math.sqrt(1 + e * e);
        return Math.sqrt(Math.max(0, 1 - c * c)) ** power;
      };
      const tL = (tx * LIGHT[0] + ty * LIGHT[1] + tz * LIGHT[2]) / tl;
      const diffuse = Math.sqrt(Math.max(0, 1 - tL * tL));
      const lit = Math.exp(-0.8 * cover(x, y, z));
      const wrap = clamp(0.45 + 0.55 * (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]));
      const sky = 0.3 + 0.35 * clamp(-ny) + 0.3 * clamp(-nx);
      const back = kind === 3 ? 0.55 : 1;
      const root = lerp(0.3, 1, smooth(0.01, 0.12, k / STEPS));
      const hang = smooth(-150, 150, y);
      const silk = hang * (0.35 + 0.65 * Math.sin(y * 0.0085 + shift * 22 + 1.2) ** 2);
      const first = spec(-0.1, 110) * 0.2 * lit * wrap * root;
      const second = spec(0.14, 22) * 0.085 * lit * wrap * root + silk * diffuse * lit * wrap * 0.075;
      const base = diffuse * lit * wrap * 0.026;
      const fill = sky * (0.12 + 0.88 * lit) * 0.017;
      const glow = [0.0035 + base + fill * 0.85 + first + second * 1.15, 0.0024 + base * 0.74 + fill * 0.86 + first * 0.92 + second * 0.78, 0.0032 + base * 0.7 + fill * 1.15 + first * 0.9 + second * 0.68];
      for (let m = 0; m < 3; m += 1) colors[j + m] = 255 * Math.min(1, glow[m] * tint * back) ** (1 / 2.2);
    }
  });
  return { strands, points, colors };
}

/** Behind the body: the back hair and everything that passes over the shoulder. */
export const HAIR_BACK = 'back';
export const HAIR_FRONT = 'front';

/**
 * Rasterise strands to RGBA. `view` maps face units to pixels: { w, h, scale, x, y }.
 * `face` is the result of renderHead: hair behind it is hidden, hair in front shades it.
 */
export function rasterHair({ strands, points, colors }, layer, view, face) {
  const { w, h, scale, x: ox, y: oy } = view;
  const data = new Uint8ClampedArray(w * h * 4);
  const depth = new Float32Array(w * h).fill(1e9);
  const faceDepth = (px, py) => {
    if (!face) return 1e9;
    const fx = Math.floor(((px - ox) / scale - face.box[0]) / face.unit);
    const fy = Math.floor(((py - oy) / scale - face.box[1]) / face.unit);
    return fx < 0 || fy < 0 || fx >= face.width || fy >= face.height ? 1e9 : face.depth[fy * face.width + fx];
  };
  const front = layer === HAIR_FRONT;
  const CAST = 6;
  const [sw, sh] = [Math.ceil(w / CAST) + 2, Math.ceil(h / CAST) + 2];
  let cast = new Float32Array(sw * sh);
  const n = STEPS + 1;
  strands.forEach(({ kind, seed, free }, i) => {
    if (front ? kind === 3 : kind === 0 || kind === 2) return;
    for (let k = 0; k < STEPS; k += 1) {
      const a = (i * n + k) * 3;
      const b = a + 3;
      // Hair that goes behind the shoulder leaves the front pass where the robe begins
      if (front && kind === 1 && points[a + 1] > 520) return;
      const [x0, y0, x1, y1] = [points[a] * scale + ox, points[a + 1] * scale + oy, points[b] * scale + ox, points[b + 1] * scale + oy];
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      const s = k / STEPS;
      const solid = Math.min(1, 0.4 + s * 16);
      const wide = !free && s > 0.02 && s < 0.8;
      for (let q = 0; q < steps; q += 1) {
        const u = q / steps;
        const px = Math.round(lerp(x0, x1, u));
        const py = Math.round(lerp(y0, y1, u));
        if (px < 0 || py < 0 || px >= w - 1 || py >= h) continue;
        if (solid < 1 && ((seed + (k * 64 + q) * 40503) % 1009) / 1009 > solid) continue;
        const z = lerp(points[a + 2], points[b + 2], u);
        for (let e = 0; e <= (wide ? 1 : 0); e += 1) {
          const c = py * w + px + e;
          if (z >= depth[c] || (front && z > faceDepth(px + e, py) + 14)) continue;
          depth[c] = z;
          for (let m = 0; m < 3; m += 1) data[c * 4 + m] = lerp(colors[a + m], colors[b + m], u);
          data[c * 4 + 3] = 255;
        }
      }
      if (front && points[a + 2] < faceDepth(x0, y0) + 14 && (kind !== 2 || s < 0.1)) cast[Math.floor(clamp((y0 + 16 * scale) / CAST, 0, sh - 1)) * sw + Math.floor(clamp((x0 - 9 * scale) / CAST, 0, sw - 1))] += (steps / (CAST * CAST)) * 0.55;
    }
  });
  if (!front) return data;
  // Soft shadow of the hair on the skin and on the robe
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float32Array(cast.length);
    for (let y = 1; y < sh - 1; y += 1) {
      for (let x = 1; x < sw - 1; x += 1) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) sum += Math.min(1, cast[(y + dy) * sw + x + dx]);
        next[y * sw + x] = sum / 9;
      }
    }
    cast = next;
  }
  for (let y = 0; y < h; y += 1) {
    const chest = smooth(600, 860, (y - oy) / scale);
    for (let x = 0; x < w; x += 1) {
      const c = y * w + x;
      if (data[c * 4 + 3] || (chest === 0 && faceDepth(x, y) > 1e8)) continue;
      const [gx, gy] = [x / CAST - 0.5, y / CAST - 0.5];
      const [ix, iy] = [Math.max(0, Math.floor(gx)), Math.max(0, Math.floor(gy))];
      const [fx, fy] = [clamp(gx - ix), clamp(gy - iy)];
      const e = iy * sw + ix;
      const shade = lerp(lerp(cast[e], cast[e + 1], fx), lerp(cast[e + sw], cast[e + sw + 1], fx), fy);
      if (shade < 0.02) continue;
      data.set([34, 16, 18, 255 * Math.min(0.62, shade * 0.62) * (faceDepth(x, y) < 1e8 ? 1 : chest)], c * 4);
    }
  }
  return data;
}

/** Draw one pass of shaded hair on a canvas whose transform maps face units to pixels. */
export function paintHair(ctx, shaded, layer, face, makeCanvas) {
  const m = ctx.getTransform();
  const [w, h] = [ctx.canvas.width, ctx.canvas.height];
  const [canvas, target] = makeCanvas(w, h);
  target.putImageData(new ImageData(rasterHair(shaded, layer, { w, h, scale: m.a, x: m.e, y: m.f }, face), w, h), 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(canvas, 0, 0);
  ctx.restore();
}

/** Dark scalp to paint before the face, so that no background shows between strands. */
export function paintScalp(ctx, pose) {
  const [x, y] = poseHead(SKULL, pose);
  ctx.save();
  ctx.fillStyle = '#120d0f';
  ctx.beginPath();
  ctx.ellipse(x, y, RADII[0] * 0.97, RADII[1] * 0.99, pose.roll ?? 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
