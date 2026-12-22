/**
 * Pure interpolation, clamping, and retro easing helpers.
 */

export function clamp(v, min, max) {
  if (v < min) return min;
  if (v > max) return max;
  return v;
}

export function lerp(a, b, t) {
  if (t === 0) return a;
  if (t === 1) return b;
  return a + (b - a) * t;
}

export function easeInOut(t) {
  const x = clamp(t, 0, 1);
  if (x < 0.5) {
    return 4 * x * x * x;
  }
  const f = -2 * x + 2;
  return 1 - (f * f * f) / 2;
}

export function easeOutCubic(t) {
  const x = clamp(t, 0, 1);
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

export function easeInCubic(t) {
  const x = clamp(t, 0, 1);
  return x * x * x;
}

export function stepProgress(t, steps) {
  const x = clamp(t, 0, 1);
  const n = Math.floor(steps);
  if (!Number.isFinite(n) || n <= 0) {
    return x;
  }
  if (x >= 1) {
    return 1;
  }
  return Math.floor(x * n) / n;
}
