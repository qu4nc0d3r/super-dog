/**
 * Ink-wash figures and landscapes for the donghua channel. An original design: tall brush-stroke
 * silhouettes on rice paper with one accent colour each. Everything is built from one brush, so
 * any pose is a set of joints and any robe is a fan of strokes. Pure functions of their arguments.
 *
 * Paint in 180x320 stage units on a scaled canvas, then reduce it with `pixelizeInk`.
 */

import { seededValue } from '../../core/random.mjs';

export const INK_WIDTH = 360;
export const INK_HEIGHT = 640;
export const INK_ACCENTS = {
  jade: ['#0e4a40', '#1f8a72', '#7fd1b3'],
  cinnabar: ['#6e1512', '#b8322a', '#e58a6c'],
  gold: ['#6b4a12', '#b98a2c', '#ecce7f'],
  violet: ['#33204f', '#6a4a9c', '#b9a0dc'],
  azure: ['#143a5e', '#2f78ad', '#9acbe6'],
};
const PAPER = '#efe5cf';
const SKIN = '#ecd3b4';
const PALETTE = [
  '#0d0c10', '#1b1a20', '#2c2b32', '#414148', '#5b5b61', '#787878', '#97958f', '#b3afa3', '#ccc5b4', '#ded5c0', PAPER, '#f8f2e3',
  SKIN, '#cfa886', '#a87c60', ...Object.values(INK_ACCENTS).flat(),
].map((c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const lerp = (a, b, u) => a + (b - a) * u;
const mix = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

function curve(pts, steps) {
  const at = (i) => pts[clamp(i, 0, pts.length - 1)];
  return Array.from({ length: steps + 1 }, (_, n) => {
    const q = (n / steps) * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(q));
    const u = q - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3));
  });
}

/**
 * One brush stroke. `width` is a number or [start, middle, end]; `ink` 0..1 is its strength;
 * `dry` 0..1 breaks the end into bristles; `halo` first lifts the paper around it.
 */
export function brush(ctx, pts, { width = 4, ink = 0.9, dry = 0.4, color = '#121116', seed = 'b', halo = 0, paper = PAPER } = {}) {
  const [w0, w1, w2] = Array.isArray(width) ? width : [width * 0.55, width, width * 0.35];
  const n = 26;
  const line = curve(pts, n);
  const size = (s) => (s < 0.5 ? lerp(w0, w1, Math.sin(s * Math.PI)) : lerp(w2, w1, Math.sin(s * Math.PI))) / 2;
  const dirs = line.map((_, k) => {
    const [p, q] = [line[Math.max(0, k - 1)], line[Math.min(n, k + 1)]];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
  });
  const at = (k, o) => [line[k][0] + dirs[k][0] * o, line[k][1] + dirs[k][1] * o];
  const outline = (grow, to) => {
    ctx.beginPath();
    for (let k = 0; k <= to; k += 1) ctx[k ? 'lineTo' : 'moveTo'](...at(k, size(k / n) + grow));
    for (let k = to; k >= 0; k -= 1) ctx.lineTo(...at(k, -size(k / n) - grow));
    ctx.closePath();
    ctx.fill();
  };
  ctx.save();
  if (halo) {
    ctx.fillStyle = paper;
    ctx.globalAlpha = 0.8;
    outline(halo, n);
  }
  ctx.fillStyle = color;
  ctx.globalAlpha = ink;
  const solid = Math.round(n * (1 - dry * 0.62));
  outline(0, solid);
  // Bristles: carry on past the solid part and run out at different lengths
  const widest = Math.max(w0, w1, w2);
  const count = Math.max(3, Math.round(widest * 2.2));
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i += 1) {
    const r = seededValue(`${seed}:${i}`);
    const o = ((i + 0.5) / count) * 2 - 1;
    const end = Math.round(n * (1 - dry * 0.5 * r));
    ctx.lineWidth = (widest / count) * (0.7 + 0.8 * seededValue(`${seed}:w${i}`));
    ctx.globalAlpha = ink * (0.55 + 0.45 * r);
    ctx.beginPath();
    for (let k = solid; k <= end; k += 1) ctx[k === solid ? 'moveTo' : 'lineTo'](...at(k, o * size(k / n)));
    ctx.stroke();
    // A few light streaks where the brush ran dry
    if (dry && r > 0.8) {
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = paper;
      ctx.beginPath();
      for (let k = 7; k <= solid; k += 1) ctx[k === 7 ? 'moveTo' : 'lineTo'](...at(k, o * size(k / n)));
      ctx.stroke();
      ctx.strokeStyle = color;
    }
  }
  ctx.restore();
}

/** Fan of strokes between a start edge and an end edge: skirts, sleeves, capes. */
function fan(ctx, from, to, { count, bend = [0, 0], width, seed, t, sway = 0, ink = 0.9, dry = 0.45, halo = 0, order = 1, tones = ROBES.black }) {
  const list = Array.from({ length: count }, (_, i) => (order > 0 ? i : count - 1 - i));
  const [a, b] = [curve(from, 20), curve(to, 20)];
  const pick = (line, u) => line[Math.round(clamp(u) * 20)];
  for (const pass of halo ? [1, 0] : [0]) {
    for (const i of list) {
      const u = count > 1 ? i / (count - 1) : 0.5;
      const r = seededValue(`${seed}:${i}`);
      const [p, q] = [pick(a, u), pick(b, u)];
      const wave = sway * Math.sin(t * 2.1 + u * 2.6 + r);
      const end = [q[0] + wave, q[1] + wave * 0.35 + (r - 0.5) * 5];
      const mid = mix(p, end, 0.52);
      const pts = [p, [mid[0] + bend[0] * (u - 0.2) + wave * 0.35, mid[1] + bend[1] * u], end];
      if (pass) brush(ctx, pts, { width, ink: 0, dry: 0, halo, seed: `${seed}${i}` });
      else brush(ctx, pts, { width: width.map((w) => w * (0.85 + 0.35 * r)), ink: ink * (0.8 + 0.2 * r), dry: dry * (0.6 + 0.7 * r), color: tones[i % 3], seed: `${seed}${i}` });
    }
  }
}

/**
 * Joints of each pose, facing right; the ground is y = 0 and a figure is about 190 units tall.
 * `hem` runs from the front of the robe to the back.
 */
export const INK_POSES = {
  stand: {
    hip: [0, -98], chest: [2, -140], head: [6, -172],
    front: [[12, -146], [21, -122], [27, -108]], back: [[-10, -146], [-19, -122], [-9, -108]],
    legs: [[[4, -96], [7, -48], [9, -3]], [[-4, -96], [-6, -48], [-9, -4]]],
    hem: [[20, -6], [4, -2], [-20, -4], [-46, -12]], drop: 36, wind: 1,
  },
  cast: {
    hip: [-4, -96], chest: [0, -138], head: [6, -170],
    front: [[11, -144], [34, -138], [58, -146]], back: [[-10, -144], [-28, -126], [-20, -106]],
    legs: [[[2, -94], [15, -50], [19, -3]], [[-8, -94], [-16, -48], [-26, -3]]],
    hem: [[26, -8], [8, -3], [-22, -4], [-60, -16]], drop: 34, wind: 1.5, seal: true,
  },
  meditate: {
    hip: [0, -26], chest: [0, -68], head: [2, -101],
    front: [[13, -74], [25, -48], [9, -36]], back: [[-13, -74], [-25, -48], [-7, -35]],
    legs: [], hem: [[52, -5], [26, 0], [-26, 0], [-54, -6]], drop: 18, wind: 0.6, seated: true,
  },
  fly: {
    hip: [-4, -98], chest: [3, -138], head: [11, -169],
    front: [[13, -144], [28, -124], [42, -116]], back: [[-8, -144], [-30, -136], [-50, -128]],
    legs: [[[2, -96], [15, -52], [17, -5]], [[-8, -96], [-9, -50], [-19, -5]]],
    hem: [[14, -14], [-10, -8], [-44, -18], [-84, -44]], drop: 30, wind: 2.6, blade: 'ride',
  },
  strike: {
    hip: [-6, -80], chest: [9, -119], head: [21, -148],
    front: [[19, -125], [42, -120], [66, -124]], back: [[-1, -126], [-24, -136], [-46, -150]],
    legs: [[[0, -78], [33, -56], [36, -3]], [[-12, -78], [-32, -44], [-66, -3]]],
    hem: [[24, -34], [-4, -18], [-42, -22], [-84, -40]], drop: 27, wind: 2.2, blade: 'thrust',
  },
};

/** The cast. Each differs in silhouette first, then in accent colour. */
const ROBES = {
  black: ['#0f0e13', '#1a1920', '#25242b'],
  grey: ['#414148', '#54545b', '#64646a'],
  pale: ['#a9a599', '#bdb8aa', '#cfc8b8'],
  wine: ['#6e1512', '#8d211c', '#a82c25'],
  night: ['#1d1730', '#17151f', '#0f0e13'],
};
export const INK_CAST = {
  hero: { accent: 'jade', hair: 'topknot' },
  swordswoman: { accent: 'cinnabar', hair: 'loose', slim: 0.84, robe: 'pale', skirt: 'wine' },
  elder: { accent: 'gold', hair: 'white', beard: true, robe: 'pale', skirt: 'grey' },
  wanderer: { accent: 'azure', hair: 'hat', robe: 'grey', skirt: 'black' },
  demon: { accent: 'violet', hair: 'hood', broad: 1.25, robe: 'night' },
};

function paintBlade(ctx, [x, y], angle, length, accent, glow, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (glow) {
    for (const [k, o] of [[0, -4], [1, 4.5], [2, -7]]) {
      const from = -20 + ((t * 60 + k * 37) % 40);
      brush(ctx, [[from, o], [from + length * 0.45, o + Math.sin(t * 4 + k)], [from + length * 0.85, o * 0.6]], { width: [0.4, 1.8, 0.3], color: accent[k ? 1 : 2], ink: 0.8, dry: 0.4, seed: `glow${k}` });
    }
  }
  ctx.fillStyle = '#1b1a20';
  ctx.beginPath();
  ctx.moveTo(6, -2.6);
  ctx.lineTo(length - 9, -2);
  ctx.lineTo(length, 0);
  ctx.lineTo(length - 9, 2);
  ctx.lineTo(6, 2.6);
  ctx.fill();
  ctx.fillStyle = '#f8f2e3';
  ctx.fillRect(8, -1.3, length - 18, 1.7);
  ctx.fillStyle = accent[1];
  ctx.fillRect(3, -5.5, 4, 11);
  ctx.fillStyle = '#0d0c10';
  ctx.fillRect(-13, -1.8, 17, 3.6);
  ctx.restore();
}

function paintHead(ctx, [x, y], look, accent, t, wind, seed, talking) {
  const { hair, beard } = look;
  const white = hair === 'white';
  const tone = white ? '#d2ccbd' : '#121116';
  const flow = (k, amount) => Math.sin(t * 1.9 + k) * amount;
  ctx.save();
  ctx.translate(x, y + 4);
  // Long hair behind the head and neck
  if (hair !== 'hood') {
    for (let i = 0; i < 6; i += 1) {
      const r = seededValue(`${seed}:h${i}`);
      const reach = 20 + wind * 19 + i * 3;
      brush(ctx, [[-6, -6 + i * 1.6], [-13 - wind * 5, 14 + i * 4], [-reach * 0.7 + flow(i * 0.5, 2.5), 38 + i * 5 - wind * 6], [-reach + flow(i * 0.6 + 1, 5), 58 + i * 6 - wind * 13 + r * 6]], { width: [3.4, 5.4, 0.8], color: white ? ['#b3afa3', '#d9d2c2'][i % 2] : '#141318', dry: 0.5, ink: 0.95, seed: `${seed}t${i}` });
    }
  }
  // Neck and face, three-quarter view
  ctx.fillStyle = '#cfa886';
  ctx.fillRect(-4.5, 6, 8, 11);
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.moveTo(-7.5, -9);
  ctx.bezierCurveTo(-1, -15, 9, -13, 10.2, -5);
  ctx.lineTo(10.4, 1);
  ctx.bezierCurveTo(10.4, 6, look.slim ? 8 : 9.4, 11.4, look.slim ? 4.6 : 5.4, 12.8);
  ctx.bezierCurveTo(1, 13, look.slim ? -6 : -7, 9, -8, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(168,124,96,.45)';
  ctx.beginPath();
  ctx.moveTo(-7.8, -4);
  ctx.bezierCurveTo(-3, 3, -2, 8, 4.4, 12.6);
  ctx.bezierCurveTo(0, 12.4, -6, 8, -8, 2);
  ctx.fill();
  // Few features: brows, eyes, a tick for nose and mouth
  const blink = t % 3.7 > 3.58 ? 0.25 : 1;
  const mark = (pts, w, color = '#17151a') => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    curve(pts, 6).forEach((p, k) => ctx[k ? 'lineTo' : 'moveTo'](...p));
    ctx.stroke();
  };
  const brow = white ? '#97958f' : '#17151a';
  const stern = look.slim ? 0 : 0.35;
  mark([[-3.2, -5.6], [0.4, -5.6], [3, -4.6 + stern]], 1.1 + stern, brow);
  mark([[5.6, -4.6 + stern], [7.6, -5.6], [9.6, -5.6]], 1.1 + stern, brow);
  mark([[-1.8, -1.2], [0.6, -1.5], [2.7, -0.7]], 1.5 * blink);
  mark([[5.8, -0.7], [7.5, -1.5], [9, -1.3]], 1.4 * blink);
  mark([[5.2, 2.6], [6.1, 4]], 0.8, '#a87c60');
  const open = talking ? Math.max(0, Math.sin(t * 13)) * 1 : 0;
  mark([[2.9, 7.5], [4.5, 7.7], [6, 7.3]], 0.9 + open, open > 0.4 ? '#4a1c18' : '#a87c60');
  if (hair === 'hood') {
    // Deep hood: the face sinks into shadow and only the eyes glow
    ctx.fillStyle = 'rgba(15,14,19,.62)';
    ctx.beginPath();
    ctx.moveTo(-9, -12);
    ctx.lineTo(10.4, -12);
    ctx.lineTo(10.5, 1);
    ctx.bezierCurveTo(10.4, 6, 9.4, 11.4, 5.4, 12.8);
    ctx.bezierCurveTo(1, 13, -7, 9, -8, 2);
    ctx.fill();
    ctx.fillStyle = '#17151f';
    ctx.beginPath();
    ctx.moveTo(-2, -26);
    ctx.bezierCurveTo(9, -21, 15, -13, 14.5, -5);
    ctx.bezierCurveTo(10, -13, 3, -13, -1.5, -8);
    ctx.bezierCurveTo(-5, 0, -2, 11, 3, 20);
    ctx.lineTo(-20, 24);
    ctx.bezierCurveTo(-22, 4, -19, -16, -2, -26);
    ctx.fill();
    for (let i = 0; i < 4; i += 1) brush(ctx, [[-4 - i * 2, -21 + i * 2], [-13 - i * 1.4, -4], [-15 - i * 1.5 - wind * 2, 24 + i * 3]], { width: [1.5, 5, 2], color: ROBES.night[i % 3], dry: 0.4, seed: `${seed}hood${i}` });
    mark([[1, 14], [-3, 6], [-2.6, -5], [2, -10], [14, -5]], 1.1, accent[1]);
    mark([[-0.6, -1.3], [2.9, -0.5]], 1.7, accent[2]);
    mark([[5.9, -0.5], [9, -1.3]], 1.7, accent[2]);
  } else {
    // Hair swept from the brow to the knot
    for (let i = 0; i < 7; i += 1) {
      const u = i / 6;
      brush(ctx, [[lerp(8.6, -7.5, u), lerp(-10.8, 1, u ** 1.9)], [lerp(4, -10.5, u), lerp(-15.5, -7, u)], [-4, -15]], { width: [1.2, 5.2, 4], dry: 0.05, color: white ? ['#c4beaf', '#e4dccb', '#a9a599'][i % 3] : ['#121116', '#1d1c23', '#121116'][i % 3], seed: `${seed}c${i}` });
    }
    // A loose lock in front of the ear
    brush(ctx, [[-4.5, -5], [-6.2, 6], [-4.4 - wind + flow(2, 1), 19]], { width: [2.6, 2.4, 0.5], color: tone, dry: 0.2, seed: `${seed}lock` });
    if (hair === 'hat') {
      ctx.fillStyle = '#2c2b32';
      ctx.beginPath();
      ctx.moveTo(-31, -4);
      ctx.quadraticCurveTo(-8, -16, 0, -27);
      ctx.quadraticCurveTo(9, -16, 33, -7);
      ctx.quadraticCurveTo(2, 1, -31, -4);
      ctx.fill();
      for (let i = 0; i < 9; i += 1) mark([[0, -26], [lerp(-13, 15, i / 8), -12], [lerp(-29, 31, i / 8), -4.5 + Math.sin((i / 8) * Math.PI) * 2]], 0.8, '#787878');
      mark([[-31, -4], [2, 0.4], [33, -7]], 1.4, '#0d0c10');
    } else {
      brush(ctx, [[-1, -14], [-8, -22], [-1, -27], [4, -20], [-4, -15]], { width: [6, 8, 6], color: tone, dry: 0, seed: `${seed}bun` });
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.ellipse(-2, -20.5, 5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (hair === 'loose') brush(ctx, [[0, -17], [9, -23], [13, -18]], { width: [3, 4, 1], color: accent[1], dry: 0, seed: `${seed}fl` });
      mark([[-7, -15.2], [1.5, -16.4]], 2.6, accent[1]);
      mark([[-13, -18], [9, -23]], 1.1, accent[0]);
      // Ribbons from the knot
      for (const k of [0, 1]) brush(ctx, [[-5, -16], [-16 - wind * 5, -14 + k * 7 + flow(k, 2)], [-26 - wind * 12, -3 + k * 11 + flow(k + 1, 4) - wind * 2], [-35 - wind * 19, 9 + k * 13 + flow(k + 2, 6) - wind * 8]], { width: [1.6, 2.6, 0.7], color: accent[1], dry: 0.15, seed: `${seed}r${k}` });
    }
  }
  if (beard) {
    for (let i = 0; i < 5; i += 1) brush(ctx, [[1.4 + i * 1.3, 9 + (i % 2)], [2 + i * 0.9, 19], [-1 + i * 0.7 - wind * 3 + flow(i * 0.4, 1.4), 32 + (i % 3) * 3]], { width: [2, 2.8, 0.5], color: ['#ded5c0', '#b3afa3'][i % 2], dry: 0.25, seed: `${seed}b${i}` });
    mark([[1.4, 6.6], [4.4, 5.9], [8, 7]], 1.4, '#ccc5b4');
  }
  ctx.restore();
}

function paintSleeve(ctx, [shoulder, elbow, hand], { drop, wind, t, seed, accent, halo, tones }) {
  const cuff = [hand[0] - 9 - wind * 8, hand[1] + drop - wind * 2];
  const swing = Math.sin(t * 2 + hand[0]) * (1.4 + wind);
  cuff[0] += swing;
  const arm = [shoulder, elbow, mix(elbow, hand, 0.8)];
  const width = [8, 13.5, 11];
  // The paper line goes down first, so it only shows around the whole sleeve
  if (halo) brush(ctx, arm, { width, ink: 0, dry: 0, halo, seed: `${seed}a` });
  fan(ctx, [mix(shoulder, elbow, 0.55), elbow], [[hand[0] - 2, hand[1]], mix(hand, cuff, 0.5), cuff], { count: 6, bend: [-2, 7], width: [8, 10, 5], seed, t, sway: 0.7 * wind, dry: 0.2, halo, tones });
  brush(ctx, arm, { width, dry: 0, color: tones[1], seed: `${seed}a` });
  // Coloured lining at the cuff
  brush(ctx, [[hand[0] - 1, hand[1] - 2], [mix(hand, cuff, 0.5)[0] + 2.4, mix(hand, cuff, 0.5)[1]], cuff], { width: [2, 3.4, 1.4], color: accent[1], dry: 0.1, seed: `${seed}l` });
}

/**
 * Paint a figure standing at (x, y) in stage units. `side` -1 mirrors it. `who` is a key of
 * INK_CAST or an object of the same shape; `pose` is a key of INK_POSES.
 */
export function paintInkFigure(ctx, { x, y, t = 0, who = 'hero', pose = 'stand', scale = 0.8, side = 1, talking = false, seed = String(who) }) {
  const look = typeof who === 'string' ? INK_CAST[who] : who;
  const p = INK_POSES[pose];
  if (!look || !p) throw new Error(`Unknown ink figure "${who}" / pose "${pose}"`);
  const accent = INK_ACCENTS[look.accent];
  const { wind } = p;
  const slim = (look.slim ?? 1) * (look.broad ?? 1);
  const lift = p.blade === 'ride' ? Math.sin(t * 1.7) * 3 : 0;
  const breath = Math.sin(t * 1.6) * 0.9;
  const up = (q) => [q[0], q[1] - breath * clamp(-q[1] / 120)];
  const [hip, chest, head] = [p.hip, up(p.chest), up(p.head)];
  const [front, back] = [p.front.map(up), p.back.map(up)];
  ctx.save();
  ctx.translate(x, y + lift);
  ctx.scale(scale * side, scale);
  if (p.blade === 'ride') paintBlade(ctx, [-60, 1], 0, 134, accent, true, t);
  if (p.seated) {
    ctx.fillStyle = accent[0];
    ctx.beginPath();
    ctx.ellipse(0, 1, 46, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent[1];
    ctx.beginPath();
    ctx.ellipse(0, -1, 44, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const robe = ROBES[look.robe ?? 'black'];
  const skirt = ROBES[look.skirt ?? look.robe ?? 'black'];
  const cloth = { wind, t, accent, drop: p.drop, tones: robe };
  paintSleeve(ctx, back, { ...cloth, seed: `${seed}sb` });
  for (const [i, leg] of p.legs.entries()) {
    const shin = mix(leg[1], leg[2], 0.45);
    brush(ctx, [leg[0], mix(leg[0], leg[1], 0.5), leg[1]], { width: [14, 14, 10], ink: 0.95, dry: 0, color: '#25242b', seed: `${seed}leg${i}` });
    brush(ctx, [leg[1], [shin[0] - 1.5, shin[1]], leg[2]], { width: [11, 9.5, 6.5], ink: 0.95, dry: 0, color: '#1b1a20', seed: `${seed}shin${i}` });
    const [fx, fy] = leg[2];
    brush(ctx, [[fx - 4, fy - 5], [fx + 2, fy], [fx + 11, fy + 1]], { width: [8, 7, 3], dry: 0, color: '#0d0c10', seed: `${seed}boot${i}` });
  }
  // Skirt: back panels first, then an accent layer showing at the front opening
  const waist = [[hip[0] + 9 * slim, hip[1] - 7], [hip[0], hip[1] - 9], [hip[0] - 9 * slim, hip[1] - 7]];
  const hem = p.hem.map(([a, b]) => [a * slim, b]);
  if (!p.seated) brush(ctx, [[hip[0] + 5, hip[1] - 4], [mix(hip, hem[0], 0.6)[0] + 6, mix(hip, hem[0], 0.55)[1]], [hem[0][0] + 1 + Math.sin(t * 2) * 1.5, hem[0][1] - 9]], { width: [6, 15, 11], color: accent[1], dry: 0.3, seed: `${seed}in` });
  fan(ctx, waist, hem, { count: 11, bend: p.seated ? [14, -9] : [-7 * wind, 6], width: p.seated ? [9, 21, 12] : [7, 17, 13], seed: `${seed}sk`, t, sway: 2.2 * wind, dry: 0.42, tones: skirt });
  for (let i = 0; i < 4; i += 1) {
    const u = 0.2 + i * 0.2;
    const [a, b] = [curve(waist, 10)[Math.round(u * 10)], curve(hem, 10)[Math.round(u * 10)]];
    const m = mix(a, b, 0.5);
    brush(ctx, [mix(a, b, 0.14), [m[0] + (p.seated ? 14 : -7 * wind) * (u - 0.2), m[1] + (p.seated ? -9 : 6) * u], mix(a, b, 0.84)], { width: [0.4, 1.1, 0.3], color: skirt === ROBES.black ? '#97958f' : '#0f0e13', ink: 0.7, dry: 0, seed: `${seed}f${i}` });
  }
  // Torso
  const wide = 13 * slim;
  fan(ctx, [[chest[0] + wide, chest[1] - 5], [chest[0] + 1, chest[1] - 13], [chest[0] - wide, chest[1] - 5]], [[hip[0] + 8 * slim, hip[1] - 2], [hip[0], hip[1]], [hip[0] - 8 * slim, hip[1] - 2]], { count: 7, width: [9, 10, 8], seed: `${seed}to`, t, dry: 0, order: -1, tones: robe });
  // Crossed collar and sash
  const neck = [chest[0] + 2, chest[1] - 15];
  brush(ctx, [[neck[0] - 6, neck[1] + 1], [chest[0] + 1, chest[1] + 2], [hip[0] + 8 * slim, hip[1] - 12]], { width: [3.4, 4.4, 3], color: '#f8f2e3', dry: 0, seed: `${seed}c1` });
  brush(ctx, [[neck[0] + 7, neck[1] + 1], [chest[0] + 5, chest[1] - 3], [chest[0] + 1, chest[1] + 4]], { width: [3, 3.4, 2], color: '#f8f2e3', dry: 0, seed: `${seed}c2` });
  brush(ctx, [[neck[0] - 8, neck[1] + 2], [chest[0] - 1.5, chest[1] + 3], [hip[0] + 6 * slim, hip[1] - 11]], { width: [1.6, 2, 1.4], color: accent[1], dry: 0, seed: `${seed}c3` });
  brush(ctx, [[hip[0] - 10 * slim, hip[1] - 8], [hip[0], hip[1] - 5], [hip[0] + 10 * slim, hip[1] - 9]], { width: [8, 9, 8], color: accent[0], dry: 0, seed: `${seed}s1` });
  brush(ctx, [[hip[0] - 10 * slim, hip[1] - 10], [hip[0], hip[1] - 7], [hip[0] + 10 * slim, hip[1] - 11]], { width: [2.4, 3, 2.4], color: accent[1], dry: 0, seed: `${seed}s2` });
  if (!p.seated) for (const k of [0, 1]) brush(ctx, [[hip[0] + 4, hip[1] - 5], [hip[0] + 3 - wind * 3 + k * 3, hip[1] + 20], [hip[0] - wind * 10 + k * 6 + Math.sin(t * 2.2 + k) * 2 * wind, hip[1] + 44 - k * 8]], { width: [2.4, 4, 2], color: accent[k], dry: 0.25, seed: `${seed}st${k}` });
  paintHead(ctx, head, look, accent, t, wind, seed, talking);
  // Front arm, with a thin paper line around it so it reads against the robe
  const hand = front[2];
  if (p.blade === 'thrust') paintBlade(ctx, [hand[0] + 3, hand[1]], -0.04, 74, accent, true, t);
  paintSleeve(ctx, front, { ...cloth, seed: `${seed}sf`, halo: 1.1 });
  ctx.fillStyle = SKIN;
  ctx.beginPath();
  ctx.ellipse(hand[0] + 2, hand[1] - 0.5, 4.4, 3.4, -0.3, 0, Math.PI * 2);
  ctx.fill();
  if (p.seal) {
    ctx.strokeStyle = SKIN;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hand[0] + 4, hand[1] - 2);
    ctx.lineTo(hand[0] + 9, hand[1] - 8);
    ctx.stroke();
    paintInkSpell(ctx, { x: hand[0] + 30, y: hand[1] - 16, t, accent: look.accent, size: 17 });
  }
  ctx.restore();
}

/** Spell circle: rings of brush strokes turning around a bright core. */
export function paintInkSpell(ctx, { x, y, t = 0, accent = 'jade', size = 18 }) {
  const c = INK_ACCENTS[accent];
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.5);
  g.addColorStop(0, '#f8f2e3');
  g.addColorStop(0.25, `${c[2]}dd`);
  g.addColorStop(1, `${c[2]}00`);
  ctx.fillStyle = g;
  ctx.fillRect(-size * 2, -size * 2, size * 4, size * 4);
  for (let i = 0; i < 6; i += 1) {
    const r = size * (i % 2 ? 0.62 : 1);
    const a = t * (i % 2 ? -1.5 : 1.1) + (i / 6) * Math.PI * 2;
    brush(ctx, Array.from({ length: 5 }, (_, k) => [Math.cos(a + k * 0.32) * r, Math.sin(a + k * 0.32) * r]), { width: [0.6, i % 2 ? 1.8 : 3, 0.4], color: i % 3 ? c[1] : '#1b1a20', dry: 0.4, seed: `sp${i}` });
  }
  ctx.restore();
}

/** Ridge height 0..1 from a few octaves of seeded value noise. */
function ridge(seed, x) {
  let [sum, amount, step] = [0, 0.5, 52];
  for (let o = 0; o < 4; o += 1) {
    const q = x / step;
    const i = Math.floor(q);
    const u = (q - i) ** 2 * (3 - 2 * (q - i));
    sum += amount * lerp(seededValue(`${seed}:${o}:${i}`), seededValue(`${seed}:${o}:${i + 1}`), u);
    [amount, step] = [amount * 0.5, step * 0.46];
  }
  return sum;
}

/** Misty mountains on rice paper. `sun` is an accent key or null; `ground` is where figures stand. */
export function paintInkLandscape(ctx, { t = 0, sun = 'cinnabar', ground = 262, seed = 'peaks' } = {}) {
  ctx.save();
  const sky = ctx.createLinearGradient(0, 0, 0, 320);
  sky.addColorStop(0, '#d9d0bb');
  sky.addColorStop(0.35, PAPER);
  sky.addColorStop(1, '#e4dac5');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 180, 320);
  const layers = [[96, 74, 0.2, 1.5], [132, 92, 0.36, 3], [176, 96, 0.58, 5]];
  layers.forEach(([base, tall, dark, drift], l) => {
    const top = (x) => base - (ridge(`${seed}${l}`, x + 200 + t * drift * 0.35) ** 1.7) * tall * 1.7 + 14;
    const g = ctx.createLinearGradient(0, base - tall * 0.8, 0, base + 44);
    g.addColorStop(0, `rgba(34,36,46,${dark})`);
    g.addColorStop(0.55, `rgba(52,56,66,${dark * 0.55})`);
    g.addColorStop(1, 'rgba(90,92,96,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-2, base + 60);
    for (let x = -2; x <= 182; x += 1) ctx.lineTo(x, top(x));
    ctx.lineTo(182, base + 60);
    ctx.fill();
    // Ridge line and rock strokes
    for (let i = 0; i < 26 + l * 8; i += 1) {
      const x = seededValue(`${seed}${l}s${i}`) * 180;
      const h = 8 + seededValue(`${seed}${l}h${i}`) * 22;
      const y = top(x);
      brush(ctx, [[x, y + 1], [x + 2 + h * 0.12, y + h * 0.5], [x + (seededValue(`${seed}${l}d${i}`) - 0.3) * 9, y + h]], { width: [1.4, 2.6 + l, 0.4], ink: dark * 0.42, dry: 0.7, seed: `${seed}${l}${i}` });
    }
  });
  // The sun is a flat seal of colour over the washes, so they never muddy it
  if (sun) {
    ctx.fillStyle = INK_ACCENTS[sun][1];
    ctx.beginPath();
    ctx.arc(126, 74, 19, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mist drifting between the peaks
  for (let i = 0; i < 7; i += 1) {
    const y = 122 + i * 17;
    const x = ((seededValue(`${seed}m${i}`) * 260 + t * (3 + i)) % 300) - 60;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(248,242,227,.75)');
    g.addColorStop(1, 'rgba(248,242,227,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(64 + i * 5, 9 + i);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Birds
  for (let i = 0; i < 4; i += 1) {
    const bx = ((36 + i * 11 + t * 4) % 210) - 12;
    const by = 92 + (i % 2) * 7 + i * 2 + Math.sin(t + i) * 2;
    const flap = Math.sin(t * 6 + i * 1.3) * 1.6;
    for (const s of [-1, 1]) brush(ctx, [[bx, by], [bx + s * 2.2, by - 1.4 - flap], [bx + s * 4.8, by + flap * 0.4]], { width: [1, 1, 0.3], ink: 0.8, dry: 0, seed: `bird${i}` });
  }
  if (ground) {
    // Rock shelf in the foreground
    for (let i = 0; i < 26; i += 1) {
      const u = seededValue(`rock${i}`);
      const y = ground + 1 + (i / 25) ** 1.2 * 54;
      const x = -20 + u * 130;
      brush(ctx, [[x, y + 2], [x + 38, y - 1 + u * 3], [x + 84, y + 4]], { width: [3, 6 + (i / 25) * 9, 1.5], ink: 0.5 + 0.4 * (i / 25), dry: 0.6, color: ['#2c2b32', '#1b1a20', '#414148'][i % 3], seed: `rock${i}` });
    }
  }
  ctx.restore();
}

/** Bank of clouds below a flying figure. */
export function paintInkClouds(ctx, { y = 240, t = 0, seed = 'cloud' } = {}) {
  for (let i = 0; i < 22; i += 1) {
    const u = seededValue(`${seed}${i}`);
    const cy = y + (i / 21) * 76 + Math.sin(t * 0.8 + i) * 1.5;
    const x = ((u * 260 + t * (6 + i * 0.7)) % 280) - 90;
    const w = 42 + u * 50;
    brush(ctx, [[x, cy + 4], [x + w * 0.3, cy - 5 - u * 5], [x + w * 0.65, cy - 1], [x + w, cy + 4]], { width: [3, 9 + (i / 21) * 9, 2], color: ['#ccc5b4', '#b3afa3', '#f8f2e3', '#97958f'][i % 4], ink: 0.75, dry: 0.7, seed: `${seed}${i}` });
  }
}

/** Pine branch reaching in from a corner; `side` 1 is the left edge, -1 the right. */
export function paintInkPine(ctx, { x = -6, y = 60, side = 1, t = 0, scale = 1 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side * scale, scale);
  ctx.rotate(Math.sin(t * 0.9) * 0.012);
  const branches = [[[0, 12], [22, 2], [40, 8], [66, -4]], [[20, 3], [32, -10], [48, -14]], [[38, 7], [50, 18], [64, 20]]];
  branches.forEach((b, i) => brush(ctx, b, { width: i ? [3, 2.6, 0.8] : [8, 5, 1.2], dry: 0.3, seed: `pine${i}` }));
  const clusters = [[18, -2], [33, -11], [47, -16], [44, 1], [57, -6], [68, -7], [52, 15], [65, 18], [29, 8]];
  clusters.forEach(([cx, cy], c) => {
    for (let i = 0; i < 17; i += 1) {
      const a = Math.PI * (1.02 + (i / 16) * 0.96);
      const r = 9 + seededValue(`needle${c}:${i}`) * 5;
      brush(ctx, [[cx, cy], [cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.45], [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.62 + 1]], { width: [0.8, 0.9, 0.3], ink: 0.85, dry: 0, color: i % 5 ? '#1b1a20' : '#0e4a40', seed: `n${c}${i}` });
    }
  });
  ctx.restore();
}

/** Reduce the painted canvas to a 360x640 pixel grid in the ink palette. */
export function pixelizeInk(source, makeCanvas, { dither = 13 } = {}) {
  const [canvas, ctx] = makeCanvas(INK_WIDTH, INK_HEIGHT);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, INK_WIDTH, INK_HEIGHT);
  const img = ctx.getImageData(0, 0, INK_WIDTH, INK_HEIGHT);
  quantizeInk(img.data, INK_WIDTH, dither);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

const nearest = new Map();
/** Map RGBA pixels to the ink palette in place, with Bayer 4x4 dithering. */
export function quantizeInk(data, width, dither = 13) {
  for (let i = 0; i < data.length; i += 4) {
    const px = i / 4;
    const add = (BAYER[((Math.floor(px / width) & 3) << 2) | (px % width & 3)] / 15 - 0.5) * dither;
    const [r, g, b] = [0, 1, 2].map((k) => clamp(Math.round(data[i + k] + add), 0, 255));
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let best = nearest.get(key);
    if (best === undefined) {
      const [cr, cg, cb] = [(key >> 12) * 4 + 2, ((key >> 6) & 63) * 4 + 2, (key & 63) * 4 + 2];
      let near = 1e9;
      PALETTE.forEach((c, n) => {
        const d = 2 * (c[0] - cr) ** 2 + 4 * (c[1] - cg) ** 2 + 3 * (c[2] - cb) ** 2;
        if (d < near) [near, best] = [d, n];
      });
      nearest.set(key, best);
    }
    [data[i], data[i + 1], data[i + 2]] = PALETTE[best];
    data[i + 3] = 255;
  }
}
