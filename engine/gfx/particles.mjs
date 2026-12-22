/**
 * 100% pure, stateless particle samplers and retro pulse effects.
 * Every helper computes closed-form positions from (t, seed) with zero cross-frame state.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import { PIXEL_WIDTH, PIXEL_HEIGHT } from '../core/constants.mjs';
import { seededValue } from '../core/random.mjs';
import { clamp, lerp, easeOutCubic } from '../core/easing.mjs';

/**
 * Samples a deterministic ballistic particle burst at time `t`.
 * @param {{ seed?: number|string, t?: number, originX?: number, originY?: number, count?: number, speed?: number, gravity?: number, life?: number, spread?: number, baseAngle?: number }} [opts]
 * @returns {Array<{ id: number, x: number, y: number, vx: number, vy: number, age: number, life: number, progress: number, alpha: number, size: number }>}
 */
export function sampleParticleBurst({
  seed = 0,
  t = 0,
  originX = 0,
  originY = 0,
  count = 12,
  speed = 40,
  gravity = 60,
  life = 1.0,
  spread = Math.PI * 2,
  baseAngle = 0,
} = {}) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const time = Number(t);
  const maxLife = Number(life);
  if (n === 0 || !Number.isFinite(time) || time < 0 || !Number.isFinite(maxLife) || maxLife <= 0) {
    return [];
  }

  const out = [];
  for (let i = 0; i < n; i += 1) {
    const base = i * 7;
    const angle = baseAngle + (seededValue(seed, base + 0) - 0.5) * spread;
    const speedScale = 0.45 + seededValue(seed, base + 1) * 0.85;
    const pLife = maxLife * (0.65 + seededValue(seed, base + 2) * 0.5);
    if (time > pLife) continue;

    const v0 = speed * speedScale;
    const vx = Math.cos(angle) * v0;
    const vy0 = Math.sin(angle) * v0;
    const x = originX + vx * time;
    const y = originY + vy0 * time + 0.5 * gravity * time * time;
    const progress = clamp(time / pLife, 0, 1);
    const alpha = 1 - progress;
    const size = seededValue(seed, base + 3) > 0.65 ? 2 : 1;

    out.push({
      id: i,
      x,
      y,
      vx,
      vy: vy0 + gravity * time,
      age: time,
      life: pLife,
      progress,
      alpha,
      size,
    });
  }
  return out;
}

/**
 * Samples deterministic particles streaming along a polyline path at time `t`.
 * Supports points formatted as `{ x, y }` or `[x, y]`.
 * @param {{ seed?: number|string, t?: number, points?: Array<{x:number,y:number}|[number,number]>, count?: number, speed?: number, jitter?: number }} [opts]
 * @returns {Array<{ id: number, x: number, y: number, progress: number, size: number }>}
 */
export function sampleFlowAlongPath({
  seed = 0,
  t = 0,
  points = [],
  count = 10,
  speed = 24,
  jitter = 1.5,
} = {}) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 0 || !Array.isArray(points) || points.length === 0) {
    return [];
  }

  const time = Number.isFinite(t) ? t : 0;
  const pts = points.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }));

  if (pts.length === 1) {
    const out = [];
    for (let i = 0; i < n; i += 1) {
      const jx = (seededValue(seed, i * 5 + 0) - 0.5) * 2 * jitter;
      const jy = (seededValue(seed, i * 5 + 1) - 0.5) * 2 * jitter;
      out.push({
        id: i,
        x: pts[0].x + jx,
        y: pts[0].y + jy,
        progress: 0,
        size: seededValue(seed, i * 5 + 2) > 0.7 ? 2 : 1,
      });
    }
    return out;
  }

  const segLens = [];
  let totalLen = 0;
  for (let s = 0; s < pts.length - 1; s += 1) {
    const len = Math.hypot(pts[s + 1].x - pts[s].x, pts[s + 1].y - pts[s].y);
    segLens.push(len);
    totalLen += len;
  }

  const out = [];
  for (let i = 0; i < n; i += 1) {
    const base = i * 5;
    const baseFrac = i / n + (seededValue(seed, base + 0) - 0.5) * (0.7 / n);
    const pSpeed = speed * (0.8 + seededValue(seed, base + 1) * 0.4);
    const lateral = (seededValue(seed, base + 2) - 0.5) * 2 * jitter;
    const wobble = Math.sin(time * 3.0 + seededValue(seed, base + 3) * Math.PI * 2) * (jitter * 0.35);
    const size = seededValue(seed, base + 4) > 0.7 ? 2 : 1;

    if (totalLen <= 0) {
      out.push({ id: i, x: pts[0].x, y: pts[0].y, progress: 0, size });
      continue;
    }

    const rawDist = baseFrac * totalLen + time * pSpeed;
    const dist = ((rawDist % totalLen) + totalLen) % totalLen;

    let acc = 0;
    let x = pts[0].x;
    let y = pts[0].y;
    for (let s = 0; s < segLens.length; s += 1) {
      const sl = segLens[s];
      if (dist <= acc + sl || s === segLens.length - 1) {
        const frac = sl > 0 ? clamp((dist - acc) / sl, 0, 1) : 0;
        const dx = pts[s + 1].x - pts[s].x;
        const dy = pts[s + 1].y - pts[s].y;
        const nx = sl > 0 ? -dy / sl : 0;
        const ny = sl > 0 ? dx / sl : 0;
        const offset = lateral + wobble;
        x = pts[s].x + dx * frac + nx * offset;
        y = pts[s].y + dy * frac + ny * offset;
        break;
      }
      acc += sl;
    }

    out.push({
      id: i,
      x,
      y,
      progress: dist / totalLen,
      size,
    });
  }
  return out;
}

/**
 * Samples deterministic floating/falling flakes wrapping cleanly inside `bounds`.
 * @param {{ seed?: number|string, t?: number, bounds?: { x: number, y: number, w?: number, h?: number, width?: number, height?: number }, count?: number, vy?: number, driftAmp?: number }} [opts]
 * @returns {Array<{ id: number, x: number, y: number, size: number, alpha: number }>}
 */
export function sampleFloatingFlakes({
  seed = 0,
  t = 0,
  bounds = { x: 0, y: 0, w: PIXEL_WIDTH, h: PIXEL_HEIGHT },
  count = 16,
  vy = 14,
  driftAmp = 4,
} = {}) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const bx = Number(bounds?.x ?? 0);
  const by = Number(bounds?.y ?? 0);
  const bw = Number(bounds?.w ?? bounds?.width ?? PIXEL_WIDTH);
  const bh = Number(bounds?.h ?? bounds?.height ?? PIXEL_HEIGHT);
  if (n === 0 || bw <= 0 || bh <= 0) {
    return [];
  }

  const time = Number.isFinite(t) ? t : 0;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const base = i * 6;
    const x0 = seededValue(seed, base + 0) * bw;
    const y0 = seededValue(seed, base + 1) * bh;
    const vyScale = 0.6 + seededValue(seed, base + 2) * 0.8;
    const swayFreq = 1.2 + seededValue(seed, base + 3) * 2.0;
    const swayPhase = seededValue(seed, base + 4) * Math.PI * 2;
    const size = seededValue(seed, base + 5) > 0.65 ? 2 : 1;

    const rawY = y0 + time * vy * vyScale;
    const wrappedY = ((rawY % bh) + bh) % bh;
    const rawX = x0 + Math.sin(time * swayFreq + swayPhase) * driftAmp;
    const wrappedX = ((rawX % bw) + bw) % bw;
    const alpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.cos(time * swayFreq * 0.7 + swayPhase));

    out.push({
      id: i,
      x: bx + wrappedX,
      y: by + wrappedY,
      size,
      alpha,
    });
  }
  return out;
}

function drawMidpointCircle(buf, cx, cy, radius, color, alpha, checkerboardFade = false) {
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const ir = Math.round(radius);
  if (ir <= 0) {
    buf.blendPixel(icx, icy, color, alpha);
    return;
  }

  const plot = (px, py) => {
    if (checkerboardFade && ((px + py) & 1) === 1) return;
    buf.blendPixel(px, py, color, alpha);
  };

  let x = ir;
  let y = 0;
  let err = 1 - ir;

  while (x >= y) {
    plot(icx + x, icy + y);
    plot(icx - x, icy + y);
    if (y !== 0) {
      plot(icx + x, icy - y);
      plot(icx - x, icy - y);
    }
    if (x !== y) {
      plot(icx + y, icy + x);
      plot(icx + y, icy - x);
      if (y !== 0) {
        plot(icx - y, icy + x);
        plot(icx - y, icy - x);
      }
    }
    y += 1;
    if (err < 0) {
      err += 2 * y + 1;
    } else {
      x -= 1;
      err += 2 * (y - x) + 1;
    }
  }
}

/**
 * Draws a crisp expanding 16-bit concentric radar/shockwave pulse ring.
 * @param {import('./pixel-buffer.mjs').PixelBuffer} buf
 * @param {number} cx
 * @param {number} cy
 * @param {number} maxR
 * @param {number} progress
 * @param {string|number[]} color
 * @returns {import('./pixel-buffer.mjs').PixelBuffer}
 */
export function drawRadarPulse(buf, cx, cy, maxR, progress, color) {
  if (!buf || maxR <= 0) return buf;
  const p = clamp(Number(progress) || 0, 0, 1);
  const radius = Math.max(1, Math.round(lerp(1, maxR, easeOutCubic(p))));
  const mainAlpha = clamp(1 - p * 0.72, 0.22, 1);

  drawMidpointCircle(buf, cx, cy, radius, color, mainAlpha, p > 0.65);

  if (radius >= 8 && p < 0.85) {
    const innerR = Math.round(radius * 0.62);
    const innerAlpha = clamp(mainAlpha * 0.65, 0.15, 0.8);
    drawMidpointCircle(buf, cx, cy, innerR, color, innerAlpha, true);
  }
  return buf;
}
