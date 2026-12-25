/**
 * Small software renderer for a lit 3D head: poses the mesh, opens the mouth, closes the eyes and
 * rasterises it with smooth normals. Pure functions of their arguments.
 */

import { HEAD_POINTS, HEAD_TRIANGLES, HEAD_TONES } from './han-lap-head.mjs';

const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const PIVOT = [0, 260, 190];
const UPPER_LIDS = [[246, 7], [161, 163], [160, 144], [159, 145], [158, 153], [157, 154], [173, 155], [466, 249], [388, 390], [387, 373], [386, 374], [385, 380], [384, 381], [398, 382]];
const LID_FOLDS = [[247, 7], [30, 163], [29, 144], [27, 145], [28, 153], [56, 154], [190, 155], [467, 249], [260, 390], [259, 373], [257, 374], [258, 380], [286, 381], [414, 382]];
const UPPER_LIP = new Set([61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 62, 183, 42, 41, 38, 12, 268, 271, 272, 407, 292, 76, 184, 74, 73, 72, 11, 302, 303, 304, 408, 306]);
const LOWER_LIP = new Set([146, 91, 181, 84, 17, 314, 405, 321, 375, 95, 88, 178, 87, 14, 317, 402, 318, 324, 77, 90, 180, 85, 16, 315, 404, 320, 307, 96, 89, 179, 86, 15, 316, 403, 319, 325]);
const smooth = (a, b, x) => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

let model;
function load() {
  if (model) return model;
  const points = Float32Array.from(new Int16Array(bytes(HEAD_POINTS).buffer), (v) => v / 8);
  let tris = Array.from(new Uint16Array(bytes(HEAD_TRIANGLES).buffer));
  const tones = Float32Array.from(bytes(HEAD_TONES), (v) => (v / 255) ** 2.2);
  const n = points.length / 3;
  const normals = new Float32Array(n * 3);
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i] * 3, tris[i + 1] * 3, tris[i + 2] * 3];
    const u = [0, 1, 2].map((k) => points[b + k] - points[a + k]);
    const v = [0, 1, 2].map((k) => points[c + k] - points[a + k]);
    let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (m[2] > 0) m = m.map((q) => -q);
    for (const p of [a, b, c]) for (let k = 0; k < 3; k += 1) normals[p + k] += m[k];
  }
  // Two midpoint subdivisions, in the order the tones were baked
  const splits = [];
  let count = n;
  for (let pass = 0; pass < 2; pass += 1) {
    const seen = new Map();
    const split = [];
    const start = count;
    const mid = (a, b) => {
      const key = a < b ? a * 65536 + b : b * 65536 + a;
      if (!seen.has(key)) {
        seen.set(key, start + split.length);
        split.push(a < b ? [a, b] : [b, a]);
      }
      return seen.get(key);
    };
    const next = [];
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
      const [x, y, z] = [mid(a, b), mid(b, c), mid(c, a)];
      next.push(a, x, z, x, b, y, z, y, c, x, y, z);
    }
    tris = next;
    count += split.length;
    splits.push(split);
  }
  model = { points, normals, tris, tones, splits, count, n };
  return model;
}

/** Rotate a head-space point by the pose; returns [x, y, depth]. */
export function poseHead([x, y, z], { yaw = 0, pitch = 0, roll = 0 } = {}) {
  let [a, b, c] = [x - PIVOT[0], y - PIVOT[1], z - PIVOT[2]];
  [a, c] = [a * Math.cos(yaw) - c * Math.sin(yaw), a * Math.sin(yaw) + c * Math.cos(yaw)];
  [b, c] = [b * Math.cos(pitch) - c * Math.sin(pitch), b * Math.sin(pitch) + c * Math.cos(pitch)];
  [a, b] = [a * Math.cos(roll) - b * Math.sin(roll), a * Math.sin(roll) + b * Math.cos(roll)];
  return [a + PIVOT[0], b + PIVOT[1], c + PIVOT[2]];
}

/**
 * Render the head to a canvas covering `box` (face units) at `unit` units per pixel.
 * jaw 0..1 opens the mouth, lids 0..1 (1 = open).
 */
export function renderHead(makeCanvas, { pose = {}, jaw = 0, lids = 1, brow = 0, key = [0.62, -0.42, -0.66], rim = [-0.9, -0.1, 0.25], box = [-400, -400, 400, 620], unit = 2.5 } = {}) {
  const { points, normals, tris, tones, splits, count, n } = load();
  const P = new Float32Array(count * 3);
  const N = new Float32Array(count * 3);
  P.set(points);
  if (lids < 1) {
    for (const [group, amount] of [[LID_FOLDS, 0.45], [UPPER_LIDS, 1]]) {
      for (const [a, b] of group) for (let k = 0; k < 3; k += 1) P[a * 3 + k] += (points[b * 3 + k] - points[a * 3 + k]) * (1 - lids) * amount - (k === 2 ? (1 - lids) * 5 * amount : 0);
    }
  }
  for (let i = 0; i < n; i += 1) {
    const [x, y] = [points[i * 3], points[i * 3 + 1]];
    if (jaw && y > 270 && !UPPER_LIP.has(i)) {
      const down = LOWER_LIP.has(i) ? 1 - Math.min(1, Math.abs(x) / 100) ** 2 : smooth(300, 350, y) * (1 - 0.75 * smooth(90, 230, Math.abs(x)));
      P[i * 3 + 1] += jaw * 46 * down;
    }
    if (brow && y < -40 && y > -120) P[i * 3 + 1] += brow * 14 * (1 - smooth(60, 190, Math.abs(x)));
  }
  for (let i = 0; i < n; i += 1) {
    const p = poseHead([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], pose);
    const m = poseHead([normals[i * 3] + PIVOT[0], normals[i * 3 + 1] + PIVOT[1], normals[i * 3 + 2] + PIVOT[2]], pose);
    const v = [m[0] - PIVOT[0], m[1] - PIVOT[1], m[2] - PIVOT[2]];
    const len = Math.hypot(...v) || 1;
    for (let k = 0; k < 3; k += 1) {
      P[i * 3 + k] = p[k];
      N[i * 3 + k] = v[k] / len;
    }
  }
  let at = n;
  for (const split of splits) {
    for (const [a, b] of split) {
      for (let k = 0; k < 3; k += 1) {
        P[at * 3 + k] = (P[a * 3 + k] + P[b * 3 + k]) / 2;
        N[at * 3 + k] = (N[a * 3 + k] + N[b * 3 + k]) / 2;
      }
      at += 1;
    }
  }
  // Light every point: warm key, cool sky fill, a thin cool rim
  const lit = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const [x, y, z] = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
    const len = Math.hypot(x, y, z) || 1;
    const d = Math.max(0, (x * key[0] + y * key[1] + z * key[2]) / len);
    const r = Math.max(0, (x * rim[0] + y * rim[1] + z * rim[2]) / len) ** 2;
    const facing = Math.max(0, -z / len);
    const fill = 0.3 + 0.16 * facing;
    const edge = 0.42 + 0.66 * smooth(0, 0.85, facing);
    const light = [fill * 0.98 + d * 0.98, fill + d * 0.9, fill * 1.08 + d * 0.8].map((q) => q * edge);
    const shine = Math.max(0, d) ** 14 * 0.05;
    for (let k = 0; k < 3; k += 1) lit[i * 3 + k] = tones[i * 3 + k] * light[k] + shine + r * [0.004, 0.014, 0.026][k];
  }
  const w = Math.round((box[2] - box[0]) / unit);
  const h = Math.round((box[3] - box[1]) / unit);
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const depth = new Float32Array(w * h).fill(1e9);
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i] * 3, tris[i + 1] * 3, tris[i + 2] * 3];
    const [ax, ay, bx, by, cx, cy] = [(P[a] - box[0]) / unit, (P[a + 1] - box[1]) / unit, (P[b] - box[0]) / unit, (P[b + 1] - box[1]) / unit, (P[c] - box[0]) / unit, (P[c + 1] - box[1]) / unit];
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-6) continue;
    const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= y1; y += 1) {
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= x1; x += 1) {
        const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
        const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
        const s = 1 - u - v;
        if (u < -0.02 || v < -0.02 || s < -0.02) continue;
        const z = s * P[a + 2] + u * P[b + 2] + v * P[c + 2];
        const q = y * w + x;
        if (z >= depth[q]) continue;
        depth[q] = z;
        for (let k = 0; k < 3; k += 1) img.data[q * 4 + k] = 255 * Math.min(1, s * lit[a + k] + u * lit[b + k] + v * lit[c + k]) ** (1 / 2.2);
        img.data[q * 4 + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, box, unit, depth, width: w, height: h, at: (i) => [P[i * 3], P[i * 3 + 1]] };
}
