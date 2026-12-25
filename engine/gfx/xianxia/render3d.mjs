/**
 * Pre-rendered-3D look in pixels: figures are painted with soft light on a smooth canvas, then
 * reduced to a 270x480 grid and a fixed palette with ordered dithering. Hand-authored shapes only.
 * Pure functions of `t`.
 */

import { seededValue } from '../../core/random.mjs';

export const PIXEL3D_WIDTH = 270;
export const PIXEL3D_HEIGHT = 480;

const PALETTE = [
  // skin
  '#3a1d1e', '#5c3230', '#7d4a42', '#9c6455', '#b87e6b', '#cf9983', '#e2b39c', '#f0cbb5', '#fae2d0',
  '#8c3f3f', '#ad5852', '#c9756b',
  // eye whites
  '#6f6363', '#9d9292', '#cbc1bd', '#efe6e0',
  // hair
  '#07070b', '#110e12', '#1d1617', '#2d201d', '#432e26', '#5e4233', '#7f5c45', '#a37d5f',
  // deep blue and teal cloth
  '#050c1f', '#081737', '#0b2453', '#0f3672', '#154c93', '#2167b0', '#3a86c8',
  '#052f40', '#08495a', '#0c6476', '#128291', '#26a0a8', '#52bfc0',
  // pale blue silk
  '#33587a', '#4d7a9c', '#6d9cba', '#93bdd3', '#bcdbe8', '#e4f3f8',
  // gold
  '#33240f', '#5a421d', '#846532', '#ad8b50', '#cfb079', '#e8d3a5', '#fbf1d3',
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

/** Reduce a painted canvas to the pixel grid and palette; returns a canvas of 270x480. */
export function pixelize3d(source, { dither = 15, sharpen = 0.55 } = {}) {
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

/**
 * Strands between two guide curves (four points each). The light hits `shineAt` along the length;
 * the tips sway with `sway`.
 */
function strands(ctx, a, b, n, seed, t, { sway = 0, width = 11, shine = 0.35, shineAt = 0.3, warm = 0.5, base = '#0d0b10' } = {}) {
  const pts = (u, j) => {
    const wave = sway * (Math.sin(t * 1.5 + u * 1.3 + seed.length) + 0.4 * Math.sin(t * 2.7 + u * 3));
    return [0, 1, 2, 3].map((i) => {
      const amp = [0, 0.12, 0.5, 1][i];
      return [lerp(a[i][0], b[i][0], u) + wave * amp + j * i * (i === 3 ? 0.5 : 1.6), lerp(a[i][1], b[i][1], u)];
    });
  };
  const curve = (p) => `M${f(p[0][0])},${f(p[0][1])}C${p.slice(1).map((q) => `${f(q[0])},${f(q[1])}`).join(' ')}`;
  const left = pts(0, 0);
  const right = pts(1, 0).reverse();
  ctx.save();
  ctx.fillStyle = base;
  ctx.fill(path(`${curve(left)}L${f(right[0][0])},${f(right[0][1])}C${right.slice(1).map((q) => `${f(q[0])},${f(q[1])}`).join(' ')}Z`));
  ctx.restore();
  for (let i = 0; i < n; i += 1) {
    const u = (i + seededValue(`${seed}:u${i}`)) / n;
    const v = seededValue(`${seed}:v${i}`);
    const p = pts(u, (v - 0.5) * 9);
    const lit = Math.max(0, u * 0.75 + v * 0.45 - 0.35);
    line(ctx, curve(p), v < 0.35 ? '#050509' : lit > warm ? '#4a3226' : '#1f1817', width * (0.5 + v * 0.7), 0.8);
    if (lit > 0.3) {
      // Specular dash: a short piece of the same curve
      ctx.save();
      const len = 900;
      ctx.setLineDash([len * (0.1 + v * 0.13), 5000]);
      ctx.lineDashOffset = -len * (shineAt + (v - 0.5) * 0.12);
      line(ctx, curve(p), lit > 0.55 ? '#a37d5f' : '#6b4b39', width * 0.55, shine + lit * 0.45);
      ctx.restore();
    }
  }
}

/** Raised gold thread: dark edge, metal body, thin highlight. */
function filigree(ctx, d, w) {
  line(ctx, d, '#33240f', w + 9, 0.85);
  line(ctx, d, '#ad8b50', w);
  ctx.save();
  ctx.translate(w * 0.16, -w * 0.22);
  line(ctx, d, '#fbf1d3', w * 0.36, 0.95);
  ctx.restore();
}

const lidOpen = (t) => {
  const c = ((t % 4.1) + 4.1) % 4.1;
  return c < 3.84 ? 1 : Math.abs(c - 3.97) / 0.13;
};

function paintFace(ctx, t, talking) {
  const face = 'M-215,-300C-262,-190 -270,-60 -264,60C-260,150 -242,232 -208,304C-178,368 -120,434 -62,482C-30,504 30,506 66,480C128,436 188,372 218,298C252,216 274,120 280,20C284,-120 262,-230 220,-310C120,-370 -120,-370 -215,-300Z';
  const F = path(face);
  ctx.fillStyle = '#e8bda8';
  ctx.fill(F);
  const jaw = talking ? Math.max(0, 0.5 + 0.45 * Math.sin(t * 18) + 0.25 * Math.sin(t * 29)) : 0;
  airbrush(ctx, F, [
    // Key light from the right and above: forehead, cheekbone, chin
    ['M-120,-330L240,-330L250,-110L60,-70L-60,-80Z', '#f0cbb5', 42, 0.95],
    ['M40,-260C120,-280 190,-240 200,-160C150,-120 70,-130 40,-170Z', '#fae2d0', 34, 0.7],
    ['M70,70C150,50 240,60 250,120C220,200 130,220 70,190Z', '#f3d2bd', 34, 0.95],
    ['M-20,410C20,395 80,400 90,430C80,470 0,480 -20,450Z', '#f0cbb5', 20, 0.8],
    // Turned-away side falls into shade
    ['M-300,-330L-190,-330C-215,-120 -205,60 -170,190C-150,290 -110,390 -50,520L-300,520Z', '#a06a5b', 38, 0.75],
    ['M-300,-300L-236,-300C-246,-60 -240,140 -200,300L-120,460L-300,520Z', '#6e403a', 26, 0.6],
    // Under cheekbones, jaw edge, temples
    ['M120,250C190,230 240,170 290,60L290,420L90,520C130,440 150,340 120,250Z', '#c48d7a', 38, 0.7],
    ['M-110,470C-20,500 70,500 130,440L160,560L-160,560Z', '#8f594b', 18, 0.75],
    ['M205,-320L300,-300L300,60C262,-30 248,-180 205,-320Z', '#a86f5d', 24, 0.7],
    ['M-240,-330L240,-330L236,-262C120,-296 -90,-296 -214,-236Z', '#7d4a42', 20, 0.85],
    // Eye sockets
    ['M-236,-52C-170,-80 -80,-60 -44,-20L-50,46C-120,54 -200,50 -236,20Z', '#8f594b', 18, 0.75],
    ['M40,-34C90,-72 190,-74 238,-40L226,28C170,50 90,48 50,34Z', '#a86f5d', 18, 0.8],
    ['M-70,40C-120,72 -190,70 -220,44L-214,72C-160,96 -100,90 -60,70Z', '#a86f5d', 16, 0.5],
    // Nose: lit bridge, shaded left plane
    ['M-74,-46C-50,0 -52,90 -96,168C-90,204 -50,210 -22,196C-34,130 -30,30 -30,-40Z', '#965f52', 12, 0.8],
    ['M-22,-60L12,-60C10,40 16,110 24,160L-18,170C-24,100 -26,20 -22,-60Z', '#fae2d0', 9, 0.85],
    ['M18,-30C30,60 40,120 66,166C70,196 44,206 28,200C22,130 14,60 18,-30Z', '#cf9983', 12, 0.7],
    ['M-40,160C-24,142 16,142 26,162C24,184 -28,186 -40,160Z', '#fbe6d6', 9, 0.85],
    ['M-92,186C-60,204 30,206 62,186C50,222 -76,226 -92,186Z', '#7d4a42', 8, 0.75],
    // Philtrum, mouth corners, under the lip
    ['M-24,214L0,214L-4,268L-22,268Z', '#b87e6b', 7, 0.6],
    [`M-86,${f(366 + jaw * 26)}C-40,${f(384 + jaw * 26)} 20,${f(384 + jaw * 26)} 60,${f(366 + jaw * 26)}C30,${f(408 + jaw * 26)} -56,${f(408 + jaw * 26)} -86,${f(366 + jaw * 26)}Z`, '#8f594b', 10, 0.75],
    ['M-140,298L-104,302L-108,334L-140,330Z', '#8f594b', 10, 0.5],
    ['M86,300L120,292L124,330L92,334Z', '#a86f5d', 10, 0.6],
    // Faint frown between the brows
    ['M-34,-80L-28,-82L-24,-40L-30,-38Z', '#a86f5d', 5, 0.6],
    ['M8,-84L16,-84L14,-36L6,-36Z', '#a86f5d', 5, 0.55],
  ]);
  // Nostrils
  airbrush(ctx, F, [
    ['M-72,190C-58,178 -40,182 -36,194C-46,202 -64,202 -72,190Z', '#3a1d1e', 3],
    ['M8,194C16,182 34,180 44,190C36,202 18,202 8,194Z', '#4a2624', 3],
    ['M-98,176C-104,150 -92,132 -78,130C-90,150 -90,176 -80,192Z', '#7d4a42', 5, 0.8],
  ]);
  // Mouth
  const o = jaw * 30;
  if (o > 4) {
    airbrush(ctx, F, [[`M-104,314C-50,304 30,304 76,312C50,${f(326 + o)} -60,${f(328 + o)} -104,314Z`, '#3a1218', 2]]);
    airbrush(ctx, path(`M-104,314C-50,304 30,304 76,312C50,${f(326 + o)} -60,${f(328 + o)} -104,314Z`), [['M-70,300L50,300L44,322L-60,322Z', '#e4f3f8', 3, 0.85]]);
  }
  airbrush(ctx, F, [
    ['M-106,318C-76,294 -42,276 -24,279C-14,286 -6,286 2,279C26,277 58,297 82,314C36,311 -46,312 -106,318Z', '#a3524c', 3],
    [`M-104,${f(318 + o)}C-50,${f(314 + o)} 30,${f(314 + o)} 78,${f(316 + o)}C52,${f(356 + o)} 10,${f(364 + o)} -14,${f(364 + o)}C-46,${f(362 + o)} -78,${f(350 + o)} -104,${f(318 + o)}Z`, '#c06c62', 3],
    [`M-30,${f(330 + o)}C0,${f(326 + o)} 34,${f(328 + o)} 46,${f(332 + o)}C34,${f(346 + o)} -10,${f(348 + o)} -30,${f(330 + o)}Z`, '#e2a294', 6, 0.9],
    ['M20,284C40,284 60,296 74,306L20,302Z', '#c9756b', 5, 0.8],
  ]);
  if (o <= 4) line(ctx, 'M-108,319C-74,313 -42,320 -14,318C18,318 46,313 84,315', '#4a1c20', 6, 0.95, 1);

  // Eyes: narrow, level, dark brown, under a heavy lid
  const open = lidOpen(t);
  for (const [cx, cy, w, side] of [[-142, 2, 58, -1], [138, 2, 66, 1]]) {
    ctx.save();
    ctx.translate(cx, cy);
    if (open < 0.3) {
      airbrush(ctx, null, [[`M${-w - 6},-18C-20,-34 20,-34 ${w + 6},-18L${w},14C20,22 -20,22 ${-w},14Z`, side < 0 ? '#9c6455' : '#cf9983', 6]]);
      line(ctx, `M${-w},10C-20,22 20,22 ${w + 4},8`, '#1a0d10', 9);
    } else {
      const top = -25 * open;
      const inner = side < 0 ? w : -w;
      const eye = path(`M${-w},${inner < 0 ? 10 : 2}C${-w * 0.5},${f(top)} ${w * 0.4},${f(top - 3)} ${w},${inner < 0 ? 0 : 8}C${w * 0.5},22 ${-w * 0.5},24 ${-w},${inner < 0 ? 10 : 2}Z`);
      ctx.fillStyle = side < 0 ? '#a89c9a' : '#dcd2cc';
      ctx.fill(eye);
      airbrush(ctx, eye, [
        ['M-90,-40L90,-40L90,-8L-90,-6Z', '#4a3434', 7, 0.8],
        ['M-30,-1A29,29 0 1 0 28,-1A29,29 0 1 0 -30,-1Z', '#1d1210', 2],
        ['M-20,8A19,14 0 1 0 18,8A19,14 0 1 0 -20,8Z', '#6b4030', 5, 0.9],
        ['M-12,-3A11,11 0 1 0 10,-3A11,11 0 1 0 -12,-3Z', '#050304', 1],
        ['M4,-13A8,7 0 1 0 20,-13A8,7 0 1 0 4,-13Z', '#ffffff', 1],
      ]);
      airbrush(ctx, null, [
        [`M${-w - 8},${inner < 0 ? 12 : 0}C${-w * 0.5},${f(top - 12)} ${w * 0.4},${f(top - 14)} ${w + 8},${inner < 0 ? -4 : 12}C${w * 0.4},${f(top + 3)} ${-w * 0.5},${f(top + 5)} ${-w - 8},${inner < 0 ? 12 : 0}Z`, '#150a0d', 1.5],
      ]);
      line(ctx, `M${-w * 0.8},19C${-w * 0.3},28 ${w * 0.4},27 ${w * 0.9},14`, '#5c3230', 4, 0.7, 1.5);
      line(ctx, `M${-w * 0.95},${f(top - 8)}C${-w * 0.4},${f(top - 24)} ${w * 0.4},${f(top - 25)} ${w},${f(top - 8)}`, '#7d4a42', 5, 0.8, 2);
    }
    ctx.restore();
  }
  // Thick straight brows, low at the inner end
  for (const [d, x0, y0, x1, y1] of [
    ['M-44,-42C-60,-62 -120,-92 -176,-100C-206,-100 -232,-84 -246,-66C-206,-76 -150,-66 -104,-46C-76,-34 -54,-30 -44,-42Z', -60, -44, -238, -78],
    ['M30,-42C44,-64 100,-96 160,-104C200,-106 236,-88 252,-62C212,-76 156,-70 100,-48C70,-34 40,-28 30,-42Z', 44, -44, 244, -76],
  ]) {
    airbrush(ctx, null, [[d, '#1d1214', 5, 0.95]]);
    ctx.save();
    ctx.clip(path(d));
    for (let i = 0; i < 30; i += 1) {
      const u = i / 30;
      const x = lerp(x0, x1, u);
      const y = lerp(y0, y1, u) - Math.sin(u * Math.PI) * 18;
      line(ctx, `M${f(x)},${f(y + 20)}L${f(x + (x1 > x0 ? 24 : -24))},${f(y - 16)}`, i % 3 ? '#0d080b' : '#3b2622', 4, 0.8);
    }
    ctx.restore();
  }
}

function paintEar(ctx) {
  const ear = path('M286,20C300,-10 350,-16 378,14C402,50 396,120 372,170C354,212 318,240 292,222Z');
  ctx.fillStyle = '#cf9983';
  ctx.fill(ear);
  airbrush(ctx, ear, [
    ['M280,0L318,0C306,70 306,150 312,240L280,240Z', '#7d4a42', 14, 0.9],
    ['M322,40C346,30 366,50 362,90C352,130 334,150 328,130C340,100 336,70 322,40Z', '#8c4f45', 8, 0.9],
    ['M350,0C392,10 404,80 376,160C388,90 380,40 350,0Z', '#f0cbb5', 6],
    ['M300,186C320,180 340,190 334,214L300,226Z', '#e2b39c', 8, 0.9],
  ]);
}

function paintNeck(ctx) {
  const neck = path('M-184,330C-170,470 -176,560 -232,640L-130,960L180,640C214,560 214,450 222,320Z');
  ctx.fillStyle = '#c48a76';
  ctx.fill(neck);
  airbrush(ctx, neck, [
    ['M-260,300L260,300L230,470C140,560 -20,590 -120,530L-190,440Z', '#6e3f39', 26, 0.95],
    ['M-240,360L-120,420C-110,560 -130,700 -120,960L-300,700Z', '#5c3230', 30, 0.8],
    ['M80,540C120,560 150,600 110,680C60,760 -20,850 -80,900C-40,760 40,650 80,540Z', '#e2b39c', 26, 0.7],
    ['M-40,560C-20,600 -30,660 -60,700C-70,650 -62,600 -40,560Z', '#8f594b', 12, 0.7],
    ['M-20,700C-60,730 -120,700 -170,660L-160,690C-120,730 -70,760 -30,740Z', '#7d4a42', 9, 0.6],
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
    ctx.fillStyle = '#6d9cba';
    ctx.fill(p);
    airbrush(ctx, p, layers);
    return p;
  };
  silk('M-230,540C-300,570 -360,590 -400,610C-560,1200 -640,1900 -640,2700L40,2700L-250,1660C-330,1300 -330,900 -230,540Z', [
    ['M-420,600L-330,600C-430,1100 -500,1700 -520,2700L-680,2700Z', '#33587a', 40, 0.9],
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
    ['M-196,470L-246,520C-240,690 -200,840 -140,990L-104,900C-150,780 -190,640 -196,470Z', '#5a5a70', 3],
    ['M216,450L250,520C190,700 40,860 -160,1080L-200,1000C-30,850 150,680 216,450Z', '#6b6a7c', 3],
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
    ctx.fillStyle = '#a5854c';
    ctx.fill(p);
    airbrush(ctx, p, [[d, '#cfb079', 26, 0.8], ['M-420,560L-300,560L-560,1800L-700,1800Z M340,540L396,560L150,1860L60,1860Z', '#5a421d', 15, 0.75]]);
    line(ctx, edge, '#fbf1d3', 13, 0.95);
    curls.forEach(([x, y], i) => {
      const s = i % 2 ? -1 : 1;
      line(ctx, `M${x - 26 * s},${y - 60}C${x + 40 * s},${y - 40} ${x + 34 * s},${y + 24} ${x - 4 * s},${y + 20}C${x - 26 * s},${y + 8} ${x - 8 * s},${y - 18} ${x + 8 * s},${y - 6}`, '#5a421d', 13);
      line(ctx, `M${x - 20 * s},${y - 64}C${x + 46 * s},${y - 44} ${x + 40 * s},${y + 20} ${x + 2 * s},${y + 16}`, '#e8d3a5', 7);
    });
    line(ctx, d, '#33240f', 8, 0.9);
  }
  // Flowing gold work on the shoulders: cloud curls fanning from the tip
  const G = (list, s, dx, dy) => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(s, 1);
    const plate = path('M0,0C-60,10 -130,10 -170,-10C-150,60 -170,110 -200,150C-170,260 -190,400 -250,520C-170,420 -120,300 -90,200C-60,330 -90,520 -160,700C-60,540 -20,300 6,20Z');
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#846532';
    ctx.fill(plate);
    ctx.restore();
    airbrush(ctx, plate, [['M0,0L-120,10L-150,120L-60,200L10,60Z', '#e8d3a5', 22, 0.85], ['M-120,180L-60,200L-130,520L-230,520Z', '#cfb079', 20, 0.6]]);
    list.forEach(([d, w]) => filigree(ctx, d, w));
    ctx.restore();
  };
  const curl = [
    ['M0,0C-90,40 -180,30 -250,-30C-300,-70 -360,-60 -370,-10C-376,40 -320,60 -290,30', 22],
    ['M-10,20C-100,90 -200,110 -290,90C-350,80 -380,130 -340,170C-300,196 -262,160 -284,130', 20],
    ['M0,10C-70,120 -130,200 -190,300C-240,390 -230,470 -290,560', 26],
    ['M-20,40C-60,170 -100,270 -130,380C-160,490 -170,560 -230,680', 20],
    ['M6,20C-10,150 -50,280 -70,400C-90,520 -110,640 -170,790', 16],
    ['M-60,90C-150,170 -220,240 -250,340C-270,410 -330,420 -340,370', 16],
    ['M-190,300C-250,330 -290,400 -270,450C-250,490 -210,470 -220,440', 14],
  ];
  G(curl, 1, 1010, 770);
  G(curl.map(([d, w]) => [d, w * 0.9]), -0.82, -905, 680);
}

function paintPin(ctx) {
  line(ctx, 'M-420,-228L-330,-206', '#33587a', 20);
  line(ctx, 'M-424,-232L-330,-210', '#e4f3f8', 12);
  line(ctx, 'M370,-46L496,-12', '#33587a', 18);
  line(ctx, 'M370,-50L496,-16', '#ffffff', 10);
  airbrush(ctx, null, [['M-450,-234a22,18 0 1 0 44,0a22,18 0 1 0 -44,0Z', '#e4f3f8', 2]]);
}

/** Close-up of Hàn Lập; (x, y) in 180x320 stage units is the point between the eyes. */
export function paintHanLap3d(ctx, { x, y, t = 0, talking = false, scale = 1 }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale / 12, scale / 12);
  const breath = Math.sin(t * 1.6) * 7;
  const nod = Math.sin(t * 0.8) * 0.008 + (talking ? Math.sin(t * 4.1) * 0.007 : 0);
  const head = (fn) => {
    ctx.save();
    ctx.translate(0, 520);
    ctx.rotate(nod);
    ctx.translate(0, -520);
    fn();
    ctx.restore();
  };
  // Hair behind the neck and shoulders
  head(() => {
    strands(ctx, [[-300, -150], [-400, 200], [-440, 480], [-690, 900]], [[60, -100], [-60, 300], [-140, 560], [-330, 940]], 46, 'backL', t, { sway: 16, shine: 0.1, warm: 0.7 });
    strands(ctx, [[60, -100], [160, 260], [240, 560], [330, 860]], [[330, -150], [440, 200], [470, 500], [690, 800]], 46, 'backR', t, { sway: 16, shine: 0.3, shineAt: 0.5 });
  });
  ctx.save();
  ctx.translate(0, breath);
  paintNeck(ctx);
  paintRobes(ctx);
  ctx.restore();
  head(() => {
    paintPin(ctx);
    paintEar(ctx);
    paintFace(ctx, t, talking);
    // Hair combed back from a soft widow's peak
    const cap = path('M-262,40C-326,-60 -350,-240 -296,-376C-236,-500 -110,-560 -10,-566C30,-592 60,-572 84,-586C120,-566 160,-576 190,-548C270,-520 350,-450 386,-280C404,-170 396,-60 350,10C326,30 300,10 288,-20C288,-120 270,-196 226,-250C176,-302 92,-300 20,-250C-46,-300 -124,-296 -184,-238C-230,-180 -252,-80 -262,40Z');
    ctx.fillStyle = '#0f0c10';
    ctx.fill(cap);
    ctx.save();
    ctx.clip(cap);
    for (let i = 0; i < 150; i += 1) {
      const u = i / 149;
      const v = seededValue(`cap:${i}`);
      // Root along the hairline, sweeping up and back over the skull
      const hx = lerp(-262, 300, u);
      const hy = -262 + Math.abs(u - 0.5) ** 2.4 * 1250 + v * 26;
      const tx = lerp(-250, 330, u) + (v - 0.5) * 60;
      const topY = -575 + Math.abs(u - 0.52) ** 2 * 760;
      const side = (u - 0.5) * 260;
      const d = `M${f(hx)},${f(hy)}C${f(hx + side * 0.7)},${f(hy - 130)} ${f(tx + side * 0.5)},${f(topY + 110)} ${f(lerp(tx, 60, 0.45))},${f(topY - 20)}`;
      const lit = u > 0.52 ? 1 : u < 0.3 ? 0.55 : 0.2;
      line(ctx, d, v < 0.4 ? '#07070b' : lit > 0.8 && v > 0.72 ? '#432e26' : '#1d1617', 9 + v * 7, 0.85);
      if (v > 0.42) {
        ctx.save();
        ctx.setLineDash([50 + v * 70, 4000]);
        ctx.lineDashOffset = -(110 + ((v * 977) % 1) * 90);
        line(ctx, d, u > 0.5 ? (v > 0.8 ? '#a37d5f' : '#7f5c45') : '#5b5a6b', 7, Math.min(1, lit * 1.1));
        ctx.restore();
      }
    }
    ctx.restore();
    // Shadow the hair throws on the forehead, and fine baby hairs
    airbrush(ctx, path('M-250,-250C-120,-296 -50,-290 24,-262C90,-284 150,-292 236,-250L280,20L-260,20Z'), [['M-262,-300C-120,-306 -50,-300 24,-272C90,-294 150,-302 250,-270L250,-246C150,-272 90,-262 24,-238C-50,-266 -120,-262 -200,-226L-252,-60L-280,-60Z', '#3a1d1e', 9, 0.75]]);
    for (let i = 0; i < 60; i += 1) {
      const u = i / 59;
      const v = seededValue(`bh:${i}`);
      const w = seededValue(`bw:${i}`);
      const bx = lerp(-226, 246, u);
      const by = -266 + Math.abs(u - 0.5) ** 2.2 * 420 + 16 * Math.cos((u - 0.5) * 11);
      line(ctx, `M${f(bx + (u - 0.5) * 40)},${f(by - 34)}Q${f(bx + (u - 0.5) * 16)},${f(by - 10)} ${f(bx + (w - 0.5) * 16)},${f(by + 4 + v * 16)}`, '#1d1214', 5, 0.35 + w * 0.3, 1.5);
    }
    // Side hair in front of the ear
    strands(ctx, [[250, -230], [300, -120], [300, 0], [286, 170]], [[330, -260], [376, -140], [360, -40], [318, 60]], 16, 'temple', t, { shine: 0.25, shineAt: 0.1 });
    strands(ctx, [[-290, -300], [-330, -100], [-330, 60], [-300, 330]], [[-190, -270], [-250, -120], [-268, 40], [-262, 240]], 18, 'templeL', t, { shine: 0.05 });
  });
  // Two long locks falling over the chest
  ctx.save();
  ctx.translate(0, breath);
  strands(ctx, [[266, 180], [150, 560], [150, 1000], [6, 1960]], [[330, 170], [276, 600], [236, 1080], [24, 1990]], 24, 'lockR', t, { sway: 22, shine: 0.3, shineAt: 0.35, warm: 0.62 });
  strands(ctx, [[-326, 120], [-380, 640], [-640, 980], [-800, 1840]], [[-262, 180], [-262, 680], [-540, 1100], [-780, 1870]], 24, 'lockL', t, { sway: 22, shine: 0.12, shineAt: 0.4, warm: 0.75 });
  ctx.restore();
  ctx.restore();
}

/** Misty ravine: waterfall, old trees with hanging vines, drifting spores. Stage units. */
export function paintRavine3d(ctx, { t = 0 } = {}) {
  const g = ctx.createLinearGradient(0, 0, 0, 320);
  ['#0d312e', '#1d4a55', '#2f6672', '#1d4a55', '#081737'].forEach((c, i) => g.addColorStop(i / 4, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 180, 320);
  airbrush(ctx, null, [
    ['M18,0L58,0L64,200L8,200Z', '#79aeb6', 9, 0.9],
    ['M30,0L46,0L50,190L24,190Z', '#dceff0', 5, 0.8],
    ['M-20,180C30,150 90,170 120,200L120,260L-20,260Z', '#79aeb6', 16, 0.8],
    ['M80,40L180,20L180,240L90,220Z', '#0d312e', 16, 0.85],
  ]);
  for (let i = 0; i < 34; i += 1) {
    const v = seededValue(`fall:${i}`);
    const len = 26 + v * 40;
    const y = ((v * 733 + t * (52 + v * 30)) % 250) - 50;
    line(ctx, `M${f(20 + ((v * 97) % 1) * 38)},${f(y)}l0.4,${f(len)}`, v > 0.5 ? '#ffffff' : '#4d8894', 0.9, 0.5);
  }
  for (const [d, w] of [['M150,330C142,240 156,180 146,110C140,70 152,30 160,-10', 25], ['M150,150C166,110 176,90 196,76', 11], ['M146,110C128,86 116,70 92,64', 7], ['M2,330C-6,240 6,150 -4,-10', 16]]) {
    line(ctx, d, '#04100f', w, 1, 1);
    line(ctx, d.replace(/M(-?\d+)/, (_, a) => `M${Number(a) - 3}`), '#15463f', w * 0.35, 0.8, 1.6);
  }
  for (let i = 0; i < 46; i += 1) {
    const v = seededValue(`vine:${i}`);
    const x = v < 0.25 ? v * 60 : 84 + ((v * 53) % 1) * 100;
    const len = 30 + ((v * 191) % 1) * 90;
    const sway = Math.sin(t * 0.9 + i) * 1.6;
    line(ctx, `M${f(x)},-4Q${f(x + sway)},${f(len / 2)} ${f(x + sway * 1.6)},${f(len)}`, ['#081f1d', '#15463f', '#22604f', '#3b7f62'][i % 4], 0.7 + v * 0.9, 0.9, 0.3);
    for (let j = 0; j < len / 3; j += 1) {
      const q = seededValue(`leaf:${i}:${j}`);
      const ly = j * 3 + q * 3;
      ctx.save();
      ctx.globalAlpha = 0.45 + q * 0.5;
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
