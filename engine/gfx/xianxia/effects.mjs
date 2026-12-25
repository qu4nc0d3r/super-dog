/** Cultivation effects. All are pure functions of `t`, `progress` (0..1) and `seed`. */

import { clamp, easeOutCubic, lerp } from '../../core/easing.mjs';
import { seededValue } from '../../core/random.mjs';
import { drawGasCloud } from '../props.mjs';
import { ellipsePoints } from '../shading.mjs';
import { cycle, tone } from './tones.mjs';

const TAU = Math.PI * 2;

function ellipseLine(buf, x, y, rx, ry, color, alpha, from = 0, to = 1) {
  const pts = ellipsePoints(x, y, rx, ry, 2, 48);
  for (let i = Math.round(from * 48); i < Math.round(to * 48); i += 1) {
    const [a, b] = [pts[i % 48], pts[(i + 1) % 48]];
    buf.drawLine(a[0], a[1], b[0], b[1], color, 1, alpha);
  }
}

/** Spirit energy spiralling into a body centered on (x, y). */
export function drawSpiritQi(buf, { x, y, t = 0, seed = 'qi', radius = 76, count = 64, color = '#a4f5bc', core = '#f4fff0' }) {
  for (let r = 4; r > 0; r -= 1) buf.fillCircle(x, y, radius * 0.14 * r, color, 0.05 + 0.015 * Math.sin(t * 3));
  for (let i = 0; i < count; i += 1) {
    const k = cycle(t * 0.32 + seededValue(`${seed}:p`, i));
    const a = seededValue(`${seed}:a`, i) * TAU + k * 3.4;
    for (let j = 0; j < 5; j += 1) {
      const back = Math.max(0, k - j * 0.024);
      const d = radius * (1 - back) ** 0.8;
      const aa = a - j * 0.08;
      buf.fillRect(Math.round(x + Math.cos(aa) * d), Math.round(y + Math.sin(aa) * d * 0.82), j < 2 ? 3 : 2, j < 2 ? 3 : 2, j === 0 ? core : color, Math.min(1, k * 5) * (0.95 - j * 0.17));
    }
  }
}

/**
 * A soul leaving one body for another: a writhing stream from (x, y) to (x2, y2).
 * Drawn over portraits on the fine layer, so `u` is its pixels per pixel-art unit.
 * `reach` 0..1 is how far it has got; `shatter` 0..1 breaks it into drifting shards.
 */
export function drawSoulStream(fine, { x, y, x2, y2, t = 0, seed = 'soul', reach = 1, shatter = 0, color = '#a23cf0', core = '#f6e4ff', u = 2 }) {
  const steps = 110;
  const at = (k, strand) => {
    const swell = Math.sin(k * Math.PI) * (7 + strand * 3);
    return [lerp(x, x2, k) * u, (lerp(y, y2, k) + Math.sin(k * 9 - t * 10 + strand * 2.1) * swell) * u];
  };
  const alive = 1 - clamp(shatter * 3, 0, 1);
  // Aura first, then the body, then the bright core, so strands read as one stream
  for (const [size, tint, alpha] of [[9, color, 0.1], [5, color, 0.5], [2, core, 0.95]]) {
    for (let strand = 0; strand < 3 && alive > 0; strand += 1) {
      for (let i = 0; i <= steps * reach; i += 1) {
        const k = i / steps;
        const [px, py] = at(k, strand);
        const r = size * (0.55 + 0.45 * Math.sin(k * 14 - t * 9 + strand)) * (strand ? 0.6 : 1);
        if (r >= 1) fine.fillCircle(Math.round(px), Math.round(py), Math.round(r), tint, alpha * alive);
      }
    }
  }
  const shards = shatter > 0 ? 60 : 26;
  for (let i = 0; i < shards; i += 1) {
    const k = seededValue(`${seed}:k`, i);
    if (shatter <= 0 && k > reach) continue;
    const a = seededValue(`${seed}:a`, i) * TAU;
    const life = shatter > 0 ? shatter : cycle(t * 0.9 + seededValue(`${seed}:l`, i));
    const d = life * (shatter > 0 ? 75 : 18) * (0.4 + seededValue(`${seed}:d`, i)) * u;
    const [px, py] = at(k, 0);
    const size = i % 3 ? 4 : 6;
    fine.fillRect(Math.round(px + Math.cos(a) * d), Math.round(py + Math.sin(a) * d), size, size, i % 4 ? color : core, 1 - life);
  }
}

/** Realm breakthrough: a light pillar with rising motes and shock rings; (x, y) is the ground. */
export function drawBreakthrough(buf, { x, y, t = 0, seed = 'break', progress = 1, height = 190, color = '#ffd268', core = '#fffbe0' }) {
  const p = clamp(progress, 0, 1);
  const grow = easeOutCubic(clamp(p * 2.2, 0, 1));
  const half = lerp(2, 24, grow) * (1 + 0.05 * Math.sin(t * 20));
  const top = Math.max(0, Math.round(y - height * grow));
  for (let yy = top; yy < y; yy += 1) {
    const fade = clamp((yy - top) / 40, 0.15, 1);
    for (const [k, c, a] of [[1, color, 0.2], [0.68, color, 0.26], [0.36, core, 0.42]]) {
      const w = half * k + Math.sin(yy * 0.22 - t * 14) * 1.1;
      buf.fillRect(Math.round(x - w), yy, Math.max(1, Math.round(w * 2)), 1, c, a * fade);
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const k = cycle(t * 0.7 + i / 3);
    ellipseLine(buf, x, y - 2, 14 + k * 56, (14 + k * 56) * 0.22, core, (1 - k) * grow);
    ellipseLine(buf, x, y - 1, 13 + k * 56, (13 + k * 56) * 0.22, color, (1 - k) * grow);
  }
  for (let i = 0; i < 34; i += 1) {
    const k = cycle(t * 0.8 + seededValue(`${seed}:k`, i));
    const px = x + (seededValue(`${seed}:x`, i) - 0.5) * 78;
    buf.fillRect(Math.round(px), Math.round(y - k * 130 * grow), 1, 5, i % 3 ? color : core, (1 - k) * grow);
  }
}

/** Heavenly tribulation: storm clouds at `cloudY` and lightning down to (x, y). */
export function drawTribulation(buf, { x, y, t = 0, seed = 'storm', cloudY = 62, strength = 1, color = '#b48cff', core = '#ffffff' }) {
  const strike = Math.floor(t * 5);
  const phase = cycle(t * 5);
  const flash = phase < 0.55 ? 1 - phase / 0.55 : 0;
  for (let i = 0; i < 9; i += 1) {
    drawGasCloud(buf, { x: x - 84 + i * 21 + Math.sin(t * 0.8 + i) * 4, y: cloudY - 10 + (i % 3) * 8, radius: 21, t: t * 0.6, phase: i, tone: tone('#171430', flash > 0.4 ? '#5a4c98' : '#342b60', '#7a68b8'), density: 1 });
  }
  const bolt = (id, x0, y0, x1, y1, width, forks) => {
    let px = x0;
    let py = y0;
    const steps = 9;
    for (let i = 1; i <= steps; i += 1) {
      const wobble = i === steps ? 0 : (seededValue(`${seed}:${strike}:${id}`, i) - 0.5) * 24;
      const nx = lerp(x0, x1, i / steps) + wobble;
      const ny = lerp(y0, y1, i / steps);
      buf.drawLine(px, py, nx, ny, color, width + 4, 0.28 * flash);
      buf.drawLine(px, py, nx, ny, color, width + 2, 0.75 * flash);
      buf.drawLine(px, py, nx, ny, core, width, Math.min(1, flash * 1.6));
      if (forks && i % 3 === 0) bolt(`${id}f${i}`, nx, ny, nx + (wobble > 0 ? 30 : -30), ny + 26, 1, false);
      px = nx;
      py = ny;
    }
  };
  if (flash > 0) {
    bolt('main', x + (seededValue(`${seed}:o`, strike) - 0.5) * 50, cloudY, x, y, 2, true);
    if (strength > 0.5) bolt('side', x - 50 + seededValue(`${seed}:s`, strike) * 100, cloudY, x + (seededValue(`${seed}:e`, strike) - 0.5) * 120, y, 1, false);
    for (let r = 3; r > 0; r -= 1) buf.fillCircle(x, y, r * 8 * flash, core, 0.16);
  }
  for (let i = 0; i < 12; i += 1) {
    const a = -Math.PI * seededValue(`${seed}:${strike}:sa`, i);
    const d = phase * (14 + 26 * seededValue(`${seed}:${strike}:sd`, i));
    buf.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 2, 2, i % 2 ? core : color, (1 - phase) * strength);
  }
}

/** Sword light: a crescent slash sweeping through (x, y), followed by smaller blades of qi. */
export function drawSwordLight(buf, { x, y, progress = 0.5, radius = 46, dir = 1, color = '#6fe8ff', core = '#ffffff' }) {
  const p = clamp(progress, 0, 1);
  const head = lerp(-2.3, 1.1, easeOutCubic(p));
  const fade = p > 0.7 ? (1 - p) / 0.3 : 1;
  for (let i = 0; i < 90; i += 1) {
    const u = i / 90;
    const a = head - u * 2.2;
    if (a < -2.5) break;
    const thick = Math.sin((1 - u) * Math.PI * 0.94) * 11 * (1 - u * 0.4);
    for (let k = 0; k <= thick; k += 1) {
      const r = radius - k;
      const px = Math.round(x + dir * Math.cos(a) * r);
      const py = Math.round(y + Math.sin(a) * r * 0.86);
      buf.fillRect(px, py, 2, 2, k < thick * 0.35 ? core : color, (1 - u) * fade * (k < thick * 0.35 ? 0.95 : 0.6));
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const q = clamp(p * 1.7 - 0.25 - i * 0.09, 0, 1);
    if (q <= 0 || q >= 1) continue;
    const sx = x + dir * lerp(6, 78, q);
    const sy = y - 26 + i * 13;
    buf.drawLine(sx - dir * 15, sy, sx, sy, color, 3, 0.55 * (1 - q));
    buf.drawLine(sx - dir * 11, sy, sx + dir * 4, sy, core, 1, 1 - q * 0.6);
  }
}

/** Protective barrier: a hex-patterned dome around (x, y). `hit` (0..1) ripples from the side. */
export function drawBarrier(buf, { x, y, t = 0, radius = 46, hit = null, color = '#7cc8ff', core = '#eaffff' }) {
  const ripple = hit === null ? null : clamp(hit, 0, 1) * radius * 2.2;
  for (let dy = -radius; dy <= radius; dy += 1) {
    const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
    for (let dx = -half; dx <= half; dx += 1) {
      const d = Math.hypot(dx, dy) / radius;
      const row = Math.floor((dy + 500) / 9);
      const ox = dx + 500 + (row % 2) * 6;
      const inX = ox % 12;
      const inY = (dy + 500) % 9;
      const edge = inX === 0 || (inY === 0 && inX > 0);
      let alpha = 0.05 + d ** 5 * 0.35;
      if (edge) alpha += (0.1 + 0.3 * d ** 2) * (0.75 + 0.25 * Math.sin(t * 3 + row + dx * 0.1));
      if (ripple !== null && Math.abs(Math.hypot(dx - radius * 0.9, dy) - ripple) < 3) alpha += 0.5 * (1 - hit);
      buf.blendPixel(Math.round(x + dx), Math.round(y + dy), edge ? core : color, Math.min(0.9, alpha));
    }
  }
  ellipseLine(buf, x, y, radius, radius, core, 0.95);
  ellipseLine(buf, x, y, radius + 1, radius + 1, color, 0.7);
  ellipseLine(buf, x, y, radius - 5, radius - 5, '#ffffff', 0.8, 0.56, 0.7);
}

export const EFFECTS = Object.freeze({
  linh_khi: { label: 'Tụ linh khí', draw: drawSpiritQi },
  dot_pha: { label: 'Đột phá', draw: drawBreakthrough },
  loi_kiep: { label: 'Lôi kiếp', draw: drawTribulation },
  kiem_quang: { label: 'Kiếm quang', draw: drawSwordLight },
  ho_thuan: { label: 'Hộ thuẫn', draw: drawBarrier },
});
