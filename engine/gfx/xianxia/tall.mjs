/**
 * Tall donghua-style figures, drawn with smooth curves on an HD art layer (540x960, 3x the pixel
 * buffer) instead of the 180x320 grid. Coordinates stay in 180x320 stage units; the caller scales
 * the context. `drawTallFigure` is the full body, `drawTallBust` the dialogue close-up; both use the
 * same head. Pure functions of `t` and `seed`.
 */

const INK = '#141a30';

export const TALL_LOOKS = Object.freeze({
  han_lap: {
    label: 'Hàn Lập',
    skin: { light: '#fff1e6', mid: '#fbdcc9', shade: '#e6a99c', line: '#a8606a', blush: '#f0908c' },
    hair: { light: '#7f9ad0', mid: '#2e3760', dark: '#161a35' },
    robe: { light: '#7fcfc0', mid: '#35908f', dark: '#1a5560' },
    outer: { light: '#5f86ae', mid: '#2a4066', dark: '#15213d' },
    inner: { light: '#ffffff', mid: '#e6eef8', dark: '#9fb2d4' },
    trim: { light: '#fff0b8', mid: '#e0b050', dark: '#97682c' },
    iris: ['#0f3340', '#23807a', '#86dcc0'],
    jade: '#8af5d0',
  },
});

const path = (d) => new Path2D(d);
const f = (n) => n.toFixed(2);

function vertical(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

/** Fill, then hard-edged shapes clipped inside it, then the ink line. */
function shape(ctx, p, fill, inside = [], line = INK, lw = 0.6) {
  ctx.fillStyle = fill;
  ctx.fill(p);
  if (inside.length) {
    ctx.save();
    ctx.clip(p);
    for (const [q, color, alpha = 1] of inside) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fill(q);
    }
    ctx.restore();
  }
  if (line) stroke(ctx, p, line, lw);
}

function stroke(ctx, p, color, lw, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(p);
  ctx.restore();
}

/**
 * A tapered lock of hair or ribbon along a cubic curve. A wave travels from root to tip, so the end
 * trails behind the root the way hair does under water or in wind.
 */
function lock([p0, p1, p2, p3], width, t, { sway = 3, phase = 0, root = 0.5, speed = 1.7, tip = 0 } = {}) {
  const n = 22;
  const mid = [];
  for (let i = 0; i <= n; i += 1) {
    const u = i / n;
    const v = 1 - u;
    const at = (k) => v ** 3 * p0[k] + 3 * v * v * u * p1[k] + 3 * v * u * u * p2[k] + u ** 3 * p3[k];
    const w = sway * u ** 1.7;
    mid.push([
      at(0) + w * (Math.sin(t * speed - u * 3.2 + phase) + 0.35 * Math.sin(t * speed * 1.9 - u * 5 + phase * 2)),
      at(1) + w * 0.4 * Math.cos(t * speed - u * 2.6 + phase),
    ]);
  }
  const a = [];
  const b = [];
  mid.forEach(([x, y], i) => {
    const u = i / n;
    const [x0, y0] = mid[Math.max(0, i - 1)];
    const [x1, y1] = mid[Math.min(n, i + 1)];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const body = u < 0.35 ? root + (1 - root) * Math.sin((u / 0.35) * (Math.PI / 2)) : tip + (1 - tip) * Math.cos(((u - 0.35) / 0.65) * (Math.PI / 2)) ** 0.85;
    const w = (width / 2) * body;
    a.push([x - ((y1 - y0) / len) * w, y + ((x1 - x0) / len) * w]);
    b.push([x + ((y1 - y0) / len) * w, y - ((x1 - x0) / len) * w]);
  });
  const poly = [...a, ...b.reverse()].map(([x, y]) => `${f(x)},${f(y)}`).join('L');
  const spine = (off, from, to) =>
    path(`M${mid.slice(Math.round(from * n), Math.round(to * n) + 1).map(([x, y], i, all) => {
      const u = i / Math.max(1, all.length - 1);
      return `${f(x + off * width * Math.sin(u * Math.PI))},${f(y)}`;
    }).join('L')}`);
  return { outline: path(`M${poly}Z`), spine };
}

function drawHair(ctx, curve, width, t, L, o = {}) {
  const l = lock(curve, width, t, o);
  const m = o.lw ?? 1;
  shape(ctx, l.outline, o.fill ?? L.hair.mid, [], L.hair.dark, 0.6 * m);
  ctx.save();
  ctx.clip(l.outline);
  stroke(ctx, l.spine(0.3, 0, 1), L.hair.dark, width * 0.3, 0.55);
  stroke(ctx, l.spine(-0.2, 0.12, 0.8), L.hair.light, Math.max(0.5 * m, width * 0.09), o.shine ?? 0.75);
  stroke(ctx, l.spine(0.05, 0.05, 0.95), L.hair.dark, 0.4 * m, 0.7);
  ctx.restore();
}

function drawRibbon(ctx, curve, width, t, color, o = {}) {
  const l = lock(curve, width, t, { root: 0.8, tip: 0.55, ...o });
  shape(ctx, l.outline, color.mid, [], INK, 0.5 * (o.lw ?? 1));
  ctx.save();
  ctx.clip(l.outline);
  stroke(ctx, l.spine(0.3, 0, 1), color.dark, width * 0.35, 0.8);
  stroke(ctx, l.spine(-0.25, 0.05, 0.9), color.light, width * 0.14, 0.9);
  ctx.restore();
}

const lidOpen = (t, seed) => {
  const c = (((t + seed * 0.83) % 3.9) + 3.9) % 3.9;
  return c < 3.66 ? 1 : Math.abs(c - 3.78) / 0.12;
};
const mouthOpen = (t, talking) => (talking ? Math.max(0, 0.45 + 0.4 * Math.sin(t * 19) + 0.25 * Math.sin(t * 31)) : 0);

/** Head with the origin between the eyes; the face is 40 units wide. `lw` thickens lines when small. */
function drawHeadBack(ctx, L, t, lw) {
  const hair = (c, w, o) => drawHair(ctx, c, w, t, L, { lw, ...o });
  shape(ctx, path('M-22,-24C-32,0 -32,36 -28,66C-12,76 12,74 22,62C28,40 31,0 22,-24Z'), L.hair.dark, [], INK, 0.6 * lw);
  hair([[-18, 0], [-38, 24], [-46, 44], [-96, 44]], 17, { sway: 7, phase: 0 });
  hair([[-20, 14], [-40, 42], [-50, 66], [-102, 72]], 14, { sway: 9, phase: 0.7 });
  hair([[-16, 26], [-32, 60], [-40, 88], [-84, 104]], 15, { sway: 7, phase: 1.3 });
  hair([[21, 4], [32, 36], [24, 66], [16, 104]], 13, { sway: 5, phase: 2 });
}

function drawHeadFront(ctx, L, { t, seed, talking, lw }) {
  const { skin, hair } = L;
  // Ribbons tied under the topknot trail behind it
  drawRibbon(ctx, [[-4, -50], [-26, -58], [-38, -36], [-74, -40]], 3.6, t, L.robe, { sway: 6, phase: 1, lw });
  drawRibbon(ctx, [[-4, -49], [-22, -48], [-32, -22], [-66, -16]], 3.2, t, L.robe, { sway: 7, phase: 2.1, lw });

  for (const s of [-1, 1]) {
    shape(ctx, path(`M${s * 18.5},-2C${s * 23},-6 ${s * 24.5},-1 ${s * 23},4C${s * 22},8 ${s * 20},11 ${s * 18},9Z`), skin.mid, [[path(`M${s * 20},0L${s * 23},-1L${s * 21.5},6L${s * 19},7Z`), skin.shade]], skin.line, 0.5 * lw);
  }
  const face = path('M-19.3,-20C-20.2,-6 -19.8,5 -17.6,13C-15.6,19.6 -9.6,26 -4.4,30Q0,32.2 4.4,30C9.6,26 15.6,19.6 17.6,13C19.8,5 20.2,-6 19.3,-20C15,-36 -15,-36 -19.3,-20Z');
  shape(ctx, face, vertical(ctx, -24, 28, [skin.mid, skin.light, skin.mid]), [
    // Shadow under the fringe, and down the far cheek
    [path('M-22,-36L22,-36L22,-8C19,-12 17,-18 12,-23C7,-27 3,-25 0,-26C-3,-25 -7,-26 -11,-21C-15,-16 -18,-12 -22,-6Z'), skin.shade, 0.75],
    [path('M22,-14C18,0 18.6,8 13,16C10,22 7,27 2,33L22,33Z'), skin.shade, 0.6],
  ], skin.line, 0.7 * lw);
  for (const s of [-1, 1]) {
    const g = ctx.createRadialGradient(s * 11, 9.5, 0, s * 11, 9.5, 6);
    g.addColorStop(0, `${skin.blush}24`);
    g.addColorStop(1, `${skin.blush}00`);
    ctx.fillStyle = g;
    ctx.fillRect(s * 11 - 6, 3.5, 12, 12);
  }

  const open = lidOpen(t, seed);
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 9.9, 0.6);
    ctx.scale(s, 1);
    if (open < 0.25) {
      stroke(ctx, path('M-5.6,2.2Q0.5,5.2 7.4,0.8'), hair.dark, 1.1 * lw);
      stroke(ctx, path('M5,2.6L7.4,3.2'), hair.dark, 0.6 * lw);
    } else {
      ctx.translate(0, (1 - open) * 2.4);
      ctx.scale(1, (0.35 + 0.65 * open) * 0.84);
      const white = path('M-5.6,2.4C-3.6,-3.4 2,-5.4 6.5,-2.2C7,1 5,4.6 0.9,4.9C-2.2,5 -4.4,4 -5.6,2.4Z');
      ctx.save();
      ctx.fillStyle = '#fbfdff';
      ctx.fill(white);
      ctx.clip(white);
      ctx.fillStyle = vertical(ctx, -4.6, 5, L.iris);
      ctx.beginPath();
      ctx.ellipse(0.7, 0.3, 3.7, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, path('M-3,0.3A3.7,4.8 0 1 0 4.4,0.3A3.7,4.8 0 1 0 -3,0.3'), '#0c2f3c', 0.5 * lw);
      ctx.fillStyle = '#071c28';
      ctx.beginPath();
      ctx.ellipse(0.7, 0.2, 1.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Lid shadow over the eyeball
      ctx.fillStyle = 'rgba(40,52,96,0.42)';
      ctx.fill(path('M-6,3C-4,-2 2,-3.6 7,-0.8L7,-6L-6,-6Z'));
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0.7 - s * 1.5, -1.5, 1.15, 1.35, 0, 0, Math.PI * 2);
      ctx.ellipse(0.7 + s * 1.4, 2.4, 0.6, 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = hair.dark;
      ctx.fill(path('M-6.3,3C-4.4,-4.2 2,-6.8 7,-3.6L8.4,-3.4C8.2,-2 7.6,-1 6.7,-0.5C6.2,-2.4 2,-4.4 -1.6,-2.8C-3.8,-1.7 -5,0.6 -6.3,3Z'));
      stroke(ctx, path('M1.6,5.3Q4.8,4.6 6.5,1.8'), skin.line, 0.5 * lw, 0.8);
      stroke(ctx, path('M-3,-6.2Q2.4,-8.8 7.6,-6'), skin.line, 0.45 * lw, 0.6);
    }
    ctx.restore();
    // Slim brows, raised a little at the outer end
    ctx.fillStyle = hair.dark;
    ctx.fill(path(`M${s * 4.4},-9.4C${s * 8},-11 ${s * 13},-12.6 ${s * 18.4},-10.6C${s * 13.6},-10.9 ${s * 9},-9.4 ${s * 4.8},-7.5Z`));
  }
  stroke(ctx, path('M2.6,10.6Q3.4,13 1.4,13.2M0.6,13.4L-1.4,13'), skin.line, 0.55 * lw, 0.9);
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.8;
  ctx.fill(path('M-0.7,3L0.3,3L0.8,11L-0.4,11Z'));
  ctx.globalAlpha = 1;
  const m = mouthOpen(t, talking);
  if (m > 0.12) {
    ctx.save();
    ctx.translate(0, 1.4);
    shape(ctx, path(`M-3.8,18.4Q0,17.4 3.8,18.4Q2.6,${f(19.6 + m * 4)} 0,${f(19.8 + m * 4)}Q-2.6,${f(19.6 + m * 4)} -3.8,18.4Z`), '#7c2f42', [[path('M-4,17L4,17L3,19L-3,19Z'), '#ffffff'], [path(`M-3,${f(19.6 + m * 2.6)}Q0,${f(18.6 + m * 2.6)} 3,${f(19.6 + m * 2.6)}L3,26L-3,26Z`), '#e58088']], skin.line, 0.5 * lw);
    ctx.restore();
  } else {
    stroke(ctx, path('M-5,20Q-2,20.5 0,20.1Q2,20.5 5,19.6'), '#9a4a56', 0.65 * lw);
    stroke(ctx, path('M-1.8,23Q0,23.5 1.8,23'), skin.shade, 0.6 * lw);
  }

  // Hair swept up from the forehead into a small bun
  shape(ctx, path('M-5.5,-44C-9,-49 -8,-57 -2,-60C5,-61.5 9,-55 7,-49L5.5,-44Z'), vertical(ctx, -60, -44, [hair.mid, hair.dark]), [[path('M-6,-50C-6,-56 -2,-59 2,-58.6C-1,-57 -3.4,-53 -3.4,-48Z'), hair.light, 0.7]], INK, 0.6 * lw);
  const cap = path('M-21.5,4C-27,-14 -25,-36 -11,-43Q0,-47.5 11,-43C25,-36 27,-14 21.5,4C20.6,-8 19.4,-18 15.6,-25C9,-31 3,-28 0,-30C-3,-28 -9,-31 -15.6,-25C-19.4,-18 -20.6,-7 -21.5,4Z');
  shape(ctx, cap, vertical(ctx, -46, 2, [hair.mid, hair.mid, hair.dark]), [], INK, 0.7 * lw);
  ctx.save();
  ctx.clip(cap);
  // A soft band of light across the crown, broken into strands
  for (let i = -7; i <= 7; i += 1) {
    const x = i * 3.1;
    const top = -37 + Math.abs(i) * 1.15;
    const len = 6.5 + (((i * 7) % 5) + 5) % 5;
    stroke(ctx, path(`M${f(x * 0.82)},${f(top)}Q${f(x * 0.95)},${f(top + len / 2)} ${f(x * 1.06)},${f(top + len)}`), hair.light, 1.15, i < 0 ? 0.75 : 0.42);
    stroke(ctx, path(`M${f(i * 0.7)},-46Q${f(x * 0.95)},-38 ${f(x * 1.15)},-18`), hair.dark, 0.4 * lw, 0.6);
  }
  ctx.restore();
  // Jade hairpin through a slim gold clasp
  shape(ctx, path('M-6.4,-43.4Q0,-46.4 6.4,-43.4L7,-47.6Q0,-50.6 -7,-47.6Z'), L.trim.mid, [[path('M-8,-50L8,-50L8,-48.4Q0,-50 -8,-46.8Z'), L.trim.light], [path('M2,-52L8,-52L8,-42L3,-42Z'), L.trim.dark, 0.6]], INK, 0.5 * lw);
  stroke(ctx, path('M-15,-50.5L14,-45.6'), INK, 2.3 * Math.min(lw, 1.5));
  stroke(ctx, path('M-15,-50.5L14,-45.6'), L.jade, 1.3 * Math.min(lw, 1.5));
  ctx.fillStyle = '#e9fff7';
  ctx.beginPath();
  ctx.arc(-15.4, -50.6, 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Soft curtain fringe, then long locks beside the face
  const h = (c, w, o) => drawHair(ctx, c, w, t, L, { lw, sway: 0.9, root: 0.35, shine: 0.6, ...o });
  h([[-2, -41], [-15, -40], [-23, -26], [-20.5, 3]], 7.6, { phase: 0.2, sway: 1.4 });
  h([[1, -41], [12, -40], [22, -28], [21, 1]], 7.2, { phase: 0.9, sway: 1.4 });
  h([[-1, -41], [-10, -37], [-17, -27], [-15.5, -13]], 4.6, { phase: 0.4, sway: 1.6 });
  h([[0, -41], [7, -38], [13, -30], [10, -13]], 4.2, { phase: 1.1, sway: 1.6 });
  h([[-2, -42], [-8, -38], [-11, -26], [-6, -9]], 5, { phase: 0.7, sway: 1.8 });
  h([[-1, -42], [-2, -36], [-4, -27], [0, -15]], 4.2, { phase: 0.9, sway: 1.8 });
  h([[0, -42], [5, -37], [8, -28], [5, -16]], 4, { phase: 0.6, sway: 2 });
  h([[-20, -20], [-28, 6], [-20, 34], [-38, 66]], 5, { sway: 5, phase: 0.5 });
  h([[20, -20], [27, 6], [23, 28], [14, 56]], 4.6, { sway: 5, phase: 1.5 });
  h([[-19, -14], [-24, 4], [-24, 18], [-19, 34]], 2, { sway: 3, phase: 1.1 });
}

/** Thin light along the edge facing the sun or moon, and a soft halo behind the figure. */
function composeWithRim(ctx, w, h, k, paint, { rim, glow }) {
  const make = () => {
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    return [c, c.getContext('2d')];
  };
  const [art, a] = make();
  a.scale(k, k);
  paint(a);
  const [edge, e] = make();
  e.drawImage(art, 0, 0);
  e.globalCompositeOperation = 'destination-out';
  e.drawImage(art, -1.5 * k * 0.5, 0.9 * k * 0.5);
  e.globalCompositeOperation = 'source-in';
  e.fillStyle = rim;
  e.fillRect(0, 0, w, h);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (glow) {
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 9 * k;
    ctx.drawImage(art, 0, 0);
    ctx.restore();
  }
  ctx.drawImage(art, 0, 0);
  ctx.globalAlpha = 0.85;
  ctx.drawImage(edge, 0, 0);
  ctx.restore();
}

/** Close-up from the chest up; (x, y) is the point between the eyes. `ctx` is `k` px per stage unit. */
export function drawTallBust(ctx, { x, y, k = 3, look = 'han_lap', t = 0, seed = 0, talking = false, tilt = -0.035, rim = '#fff2cf', glow = null }) {
  const L = TALL_LOOKS[look];
  const breath = Math.sin(t * 1.7 + seed) * 0.6;
  const nod = tilt + Math.sin(t * 0.9 + seed) * 0.012 + (talking ? Math.sin(t * 4.3) * 0.01 : 0);
  composeWithRim(ctx, ctx.canvas.width, ctx.canvas.height, k, (c) => {
    c.translate(x, y);
    const head = (fn) => {
      c.save();
      c.translate(0, 34);
      c.rotate(nod);
      c.translate(0, -34);
      fn();
      c.restore();
    };
    head(() => drawHeadBack(c, L, t, 1));
    c.save();
    c.translate(0, breath);
    shape(c, path('M-7.6,20C-7.4,34 -8,40 -20,47L0,76L20,47C8,40 7.4,34 7.6,20Z'), L.skin.mid, [
      [path('M-9,18L9,18L8,33C4,39 -3,38 -8,30Z'), L.skin.shade, 0.85],
      [path('M5,38C8,42 14,45 22,47L0,78C1,62 2,48 5,38Z'), L.skin.shade, 0.45],
    ], L.skin.line, 0.6);
    stroke(c, path('M-13,48Q-7,49 -3,53'), L.skin.line, 0.5, 0.6);
    // White inner collar
    shape(c, path('M-11,41C-15,45 -19,48 -21,50L-6,96L10,96L21,50C18,48 14,45 11,41C10,54 6,64 0.5,72C-5,64 -10,54 -11,41Z'), L.inner.mid, [
      [path('M11,41L22,50L10,96L2,96L0.5,72C6,64 10,54 11,41Z'), L.inner.dark, 0.75],
      [path('M-11,41L-13.4,43C-12,56 -7,68 -1,76L0.5,72C-5,64 -10,54 -11,41Z'), L.inner.light],
    ], INK, 0.6);
    // Robe with folds falling from the shoulders
    shape(c, path('M-19,47C-30,51 -42,58 -46,66L-46,200L46,200L46,66C42,58 30,51 19,47C16,64 10,80 2,92C-8,80 -16,64 -19,47Z'), vertical(c, 50, 170, [L.robe.mid, L.robe.dark]), [
      [path('M19,47L48,60L48,200L10,200C8,160 8,120 6,94C12,80 17,64 19,47Z'), L.robe.dark, 0.7],
      [path('M-34,58C-30,84 -22,120 -20,200L-27,200C-28,130 -34,90 -39,62Z'), L.robe.dark, 0.6],
      [path('M-26,56C-22,76 -14,96 -6,116C-16,100 -25,80 -29,58Z'), L.robe.light, 0.55],
    ], INK, 0.6);
    const band = (d, inside) => shape(c, path(d), L.trim.mid, inside, INK, 0.55);
    band('M18.6,46.6C22,48 24.4,49.4 26,50.6C22,70 12,88 4,99L-1,91C9,79 16,63 18.6,46.6Z', [[path('M26,50L27,52C22,72 12,90 4,100L2,96C12,84 21,68 24,49Z'), L.trim.dark, 0.8]]);
    band('M-18.6,46.6C-22,48 -24.4,49.4 -26,50.6C-21,72 -8,94 12,116L18,110C0,90 -14,68 -18.6,46.6Z', [[path('M-20,46C-16,68 -2,90 17,111L15.6,112.6C-4,92 -18,70 -22.4,47.6Z'), L.trim.light, 0.95]]);
    // Outer coat: soft shoulders, embroidered edge
    for (const s of [-1, 1]) {
      const X = (d) => path(d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${f(s * Number(a))},${b}`));
      shape(c, X('M25,50C40,53 56,58 63,69C71,84 75,120 80,200L34,200C35,150 34,100 25,50Z'), vertical(c, 50, 180, [L.outer.mid, L.outer.dark]), [
        [X(s > 0 ? 'M38,60C48,90 52,140 52,200L84,200L74,80C66,70 50,64 38,60Z' : 'M30,56C40,96 44,150 45,200L33,200C34,150 32,96 26,54Z'), L.outer.dark, 0.7],
        [X('M58,84C63,104 64,150 66,200L62,200C61,150 60,110 58,84Z'), INK, 0.55],
        [X('M28,51C42,54 55,59 62,69C66,76 68,86 70,96C65,80 60,70 50,63C42,58 34,55 28,53Z'), L.outer.light, s < 0 ? 0.95 : 0.5],
      ], INK, 0.7);
      stroke(c, X('M27.4,52C36,98 37.6,150 37,200'), L.trim.mid, 1.5);
      stroke(c, X('M30.4,54C38.6,98 40.4,150 40,200'), L.trim.mid, 0.5);
      for (let i = 0; i < 7; i += 1) stroke(c, X(`M${f(33 + i * 1.1)},${66 + i * 11}q3,-3 5,0q-2,4 -5,0`), L.trim.light, 0.45, 0.8);
    }
    c.restore();
    head(() => drawHeadFront(c, L, { t, seed, talking, lw: 1 }));
  }, { rim, glow });
}

/**
 * Full body standing at (x, y), y being the ground; about 146 units tall. `cast` (0..1) raises the
 * right arm into the sword sign.
 */
export function drawTallFigure(ctx, { x, y, k = 3, look = 'han_lap', t = 0, seed = 0, talking = false, cast = 1, rim = '#e8f7ff', glow = 'rgba(138,245,208,0.45)' }) {
  const L = TALL_LOOKS[look];
  const breath = Math.sin(t * 1.7 + seed) * 0.5;
  const W = (p, a = 2.4) => a * (Math.sin(t * 1.7 - p) + 0.35 * Math.sin(t * 3.1 - p * 1.7));
  const HEAD = 0.36;
  ctx.save();
  ctx.fillStyle = 'rgba(6,10,26,0.42)';
  ctx.beginPath();
  ctx.ellipse(x - 5, y, 36, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  composeWithRim(ctx, ctx.canvas.width, ctx.canvas.height, k, (c) => {
    c.translate(x, y + breath * 0.5);
    const head = (fn) => {
      c.save();
      c.translate(1.5, -128 + breath * 0.5);
      c.rotate(0.05 + Math.sin(t * 0.9) * 0.012);
      c.scale(HEAD, HEAD);
      fn();
      c.restore();
    };
    // Coat tails, streaming to the left
    shape(c, path(`M-12,-108C-19,-80 -24,-52 ${f(-34 + W(1))},-26C${f(-40 + W(1.4))},-14 ${f(-50 + W(1.8, 4))},-9 ${f(-58 + W(2.2, 5))},-9C${f(-44 + W(1.8, 4))},-3 ${f(-26 + W(1.6))},-1 -10,-3L22,-2C${f(27 + W(1.2) * 0.5)},-8 27,-20 24,-36C20,-60 17,-86 13,-108Z`), vertical(c, -108, 0, [L.outer.mid, L.outer.dark]), [
      [path(`M-4,-90L18,-90L28,0L-14,0C-10,-30 -8,-60 -4,-90Z`), L.outer.dark, 0.9],
      [path(`M-17,-74C-20,-50 -26,-30 ${f(-40 + W(1.8, 4))},-10L${f(-32 + W(1.8, 4))},-6C-22,-28 -17,-50 -14,-76Z`), INK, 0.45],
      [path(`M-20,-62C-25,-44 -31,-30 ${f(-46 + W(1.9, 4))},-13C-34,-28 -27,-46 -23,-64Z`), L.outer.light, 0.6],
    ], INK, 0.6);
    head(() => drawHeadBack(c, L, t, 1.9));
    // Boots
    shape(c, path('M-9,-8L-2,-8L-1.6,-1.4Q-6,0.4 -11.4,-1Q-11,-4 -9,-8Z'), L.outer.dark, [[path('M-12,-2.4L0,-2.4L0,1L-12,1Z'), L.inner.dark]], INK, 0.5);
    shape(c, path('M3,-8L9,-8Q12,-4 13.6,-1Q8,0.6 3,-1Z'), L.outer.dark, [[path('M2,-2.4L14,-2.4L14,1L2,1Z'), L.inner.dark]], INK, 0.5);
    // Front of the robe, with long folds
    const h = W(1.4, 1.8);
    shape(c, path(`M-8.6,-84C-11,-60 -14,-34 ${f(-19 + h)},-9C${f(-13 + h)},-5 ${f(-7 + h)},-8 ${f(-1 + h)},-5C${f(6 + h)},-8 ${f(11 + h)},-4 ${f(17 + h)},-8C15,-34 11,-60 8.6,-84Z`), vertical(c, -84, -4, [L.robe.dark, L.robe.mid, L.robe.mid]), [
      [path(`M2,-84L9,-84C12,-58 15,-30 ${f(18 + h)},-4L${f(8 + h)},-4C8,-34 5,-60 2,-84Z`), L.robe.dark, 0.75],
      [path(`M-5,-80C-6,-54 -8,-28 ${f(-10 + h)},-4L${f(-6.6 + h)},-4C-5,-28 -4,-54 -3.6,-80Z`), L.robe.dark, 0.75],
      [path(`M-1,-78C-1,-54 -1,-28 ${f(1 + h)},-6L${f(3 + h)},-6C2,-28 1,-54 0.4,-78Z`), L.robe.dark, 0.55],
      [path(`M-7.6,-74C-10,-50 -13,-28 ${f(-16.6 + h)},-8L${f(-14 + h)},-7C-10.6,-28 -8,-50 -6.4,-74Z`), L.robe.light, 0.8],
      [path(`M-2.6,-70C-3,-48 -4,-26 ${f(-4.4 + h)},-7L${f(-3 + h)},-7C-2.4,-26 -1.8,-48 -1.6,-70Z`), L.robe.light, 0.6],
    ], INK, 0.6);
    stroke(c, path(`M${f(-18 + h)},-12C${f(-12 + h)},-8 ${f(-7 + h)},-11 ${f(-1 + h)},-8C${f(6 + h)},-11 ${f(11 + h)},-7 ${f(16 + h)},-11`), L.trim.mid, 1);
    // Neck and chest
    shape(c, path('M-2.8,-120L2.8,-120C2.8,-115 4,-113 7,-112L0,-101L-7,-112C-4,-113 -2.8,-115 -2.8,-120Z'), L.skin.mid, [[path('M-4,-121L4,-121L3,-114.6Q0,-113 -3,-116Z'), L.skin.shade], [path('M2,-114L8,-112L0,-100Z'), L.skin.shade, 0.6]], L.skin.line, 0.4);
    shape(c, path('M-5,-114.6C-9,-112.6 -13,-111 -15,-108C-13.6,-98 -10.6,-90 -8.8,-82L8.8,-82C10.6,-90 13.6,-98 15,-108C13,-111 9,-112.6 5,-114.6L0,-100Z'), vertical(c, -114, -82, [L.robe.mid, L.robe.dark]), [
      [path('M5,-115L16,-108L9,-82L2,-82C2,-90 1,-96 0,-100Z'), L.robe.dark, 0.7],
      [path('M-12,-109C-11,-100 -8,-92 -6,-84L-7.6,-84C-10,-92 -13,-100 -13.6,-108Z'), L.robe.light, 0.7],
    ], INK, 0.5);
    shape(c, path('M-4,-115.6L-6,-114C-4.6,-108 -2.6,-103 0.2,-98.6C2.8,-103 4.8,-108 6,-114L4,-115.6C3.4,-111 2,-107.4 0,-104.4C-2,-107.4 -3.4,-111 -4,-115.6Z'), L.inner.mid, [[path('M4,-116L7,-114L0,-98L0,-104.4Z'), L.inner.dark, 0.8]], INK, 0.35);
    stroke(c, path('M6.6,-114C5.4,-108 3,-102.6 0.6,-99'), L.trim.dark, 1.5);
    stroke(c, path('M-6.6,-114C-4.6,-105 0,-97 6,-90'), L.trim.mid, 1.8);
    stroke(c, path('M-6,-114C-4,-105 0.6,-97.4 6.4,-90.6'), L.trim.light, 0.6);
    // Waist sash, jade buckle, hanging ribbon and pendant
    shape(c, path('M-9.6,-88Q0,-85.6 9.6,-88L10,-80Q0,-77.6 -10,-80Z'), L.outer.mid, [[path('M-10,-88Q0,-85.6 10,-88L10,-86.4Q0,-84 -10,-86.4Z'), L.trim.mid], [path('M-10,-81.4Q0,-79 10,-81.4L10,-80Q0,-77.4 -10,-80Z'), L.trim.mid], [path('M3,-90L11,-90L11,-76L4,-76Z'), INK, 0.35]], INK, 0.5);
    shape(c, path('M-2.4,-83A2.4,2.6 0 1 0 2.4,-83A2.4,2.6 0 1 0 -2.4,-83Z'), L.jade, [[path('M-2,-85L0,-85.6L-0.6,-83L-1.8,-83Z'), '#ffffff']], L.trim.dark, 0.6);
    drawRibbon(c, [[4.6, -79], [6, -62], [2, -48], [6, -30]], 3, t, L.trim, { sway: 3, phase: 0.6 });
    stroke(c, path(`M-6,-79Q-6.6,-72 ${f(-6.4 + W(1, 0.8))},-66`), L.jade, 0.6);
    shape(c, path(`M${f(-8.2 + W(1, 0.8))},-64a1.9,2.1 0 1 0 3.8,0a1.9,2.1 0 1 0 -3.8,0Z`), L.jade, [], INK, 0.4);
    stroke(c, path(`M${f(-6.3 + W(1, 0.8))},-62Q${f(-6 + W(1.4, 1))},-57 ${f(-6.8 + W(1.8, 1.6))},-52`), L.trim.mid, 1.1);

    // Left arm folded behind the back, its sleeve trailing
    shape(c, path(`M-11,-111.4C-18.6,-111 -21.8,-105 -23,-96C-24,-86 -27,-78 ${f(-31 + W(1.2, 1.4))},-68C${f(-34 + W(1.6, 2.4))},-61 ${f(-36 + W(1.8, 3))},-56 ${f(-41 + W(2, 3.6))},-52C${f(-30 + W(1.7, 2.6))},-50 -20,-56 -15,-68C-12,-78 -11,-92 -10.6,-100Z`), vertical(c, -110, -50, [L.outer.mid, L.outer.dark]), [
      [path('M-14,-98L-9,-98L-13,-64L-22,-54C-17,-70 -15,-84 -14,-98Z'), L.outer.dark, 0.9],
      [path(`M-20,-92C-21,-80 -24,-70 ${f(-32 + W(1.8, 3))},-55L${f(-29.6 + W(1.8, 3))},-55C-22,-68 -19,-80 -18.4,-92Z`), INK, 0.4],
      [path(`M-17,-109C-21,-104 -22,-94 -24.6,-84C-27,-76 -30,-68 ${f(-36 + W(1.8, 3))},-57C-28,-68 -25,-78 -22.4,-88C-20.6,-96 -19,-104 -15,-108Z`), L.outer.light, 0.8],
    ], INK, 0.6);

    // Right arm: rotates at the shoulder from resting low to the raised sword sign
    c.save();
    c.translate(13, -107);
    c.rotate((1 - cast) * 0.62);
    const s1 = W(1.2, 1.6);
    const s2 = W(1.8, 3);
    shape(c, path('M11.4,20.6C13,17 15,13.4 17.4,11L20.8,13.6C19,17 17,20.6 15,24Z'), L.skin.mid, [[path('M14,22L21,13L18,24Z'), L.skin.shade, 0.7]], L.skin.line, 0.45);
    shape(c, path(`M-2,-4C6,-3.4 10,3 11.4,12C11.6,16 13.4,17.4 15.8,20C${f(18 + s1)},30 ${f(20 + s2)},42 ${f(17 + s2)},56C${f(10 + s2)},55 ${f(5 + s1)},48 2,38C-2,28 -3,16 -3,7Z`), vertical(c, -3, 56, [L.outer.mid, L.outer.dark]), [
      [path(`M-3,12C2,22 8,26 15,24L${f(20 + s2)},56L${f(8 + s2)},56C4,44 -2,30 -3,12Z`), L.outer.dark, 0.85],
      [path(`M6,26C9,36 ${f(11 + s1)},46 ${f(13 + s2)},56L${f(10.6 + s2)},55C8,45 6,36 4.6,27Z`), INK, 0.45],
      [path('M0,-2.6C5,-1 7.6,5 9.8,12C11,16 13,18 15.4,20.4C11,19 9,16 7.8,12C6,6 4,1 0,-0.6Z'), L.outer.light, 0.8],
    ], INK, 0.6);
    stroke(c, path(`M15.4,20.4C${f(17.4 + s1)},30 ${f(19.2 + s2)},42 ${f(16.4 + s2)},55.4`), L.trim.mid, 1.3);
    // Hand: two long fingers up, the other two curled under the thumb
    shape(c, path('M17,11.6C16,8.4 16.6,5.6 17.8,3.6L18.6,-8Q19.6,-9.6 20.6,-8.2Q21.8,-8.6 22.2,-6.8L22,2.6C24.6,3 25.6,6 24.6,9.4C23.4,12 21.6,13.8 20,14.6Z'), L.skin.light, [
      [path('M23.4,3L26,4L24,13L19,15.6C22,12 23,8 21.6,4Z'), L.skin.shade, 0.7],
      [path('M20.7,-9L24,-9L23,3L20.4,3Z'), L.skin.shade, 0.35],
    ], L.skin.line, 0.45);
    stroke(c, path('M20.6,-7.8L20.3,3M20.8,3.4Q23,2.4 24.4,4.4M21.4,6.6Q23.4,6 24.8,7M17.4,7.4Q19.6,4.6 22.6,5.4'), L.skin.line, 0.4, 0.9);
    const p = 0.75 + 0.25 * Math.sin(t * 5);
    const g = c.createRadialGradient(21, -9, 0, 21, -9, 9);
    g.addColorStop(0, `rgba(240,255,250,${f(cast * p)})`);
    g.addColorStop(0.25, `rgba(138,245,208,${f(cast * p * 0.6)})`);
    g.addColorStop(1, 'rgba(138,245,208,0)');
    c.fillStyle = g;
    c.fillRect(12, -18, 18, 18);
    c.restore();
    head(() => drawHeadFront(c, L, { t, seed, talking, lw: 1.9 }));
  }, { rim, glow });
}
