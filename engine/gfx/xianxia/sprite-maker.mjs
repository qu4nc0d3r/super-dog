/**
 * Draws a new small game sprite from a short description, in the style of Hàn Lập and Tán tu.
 * No source art: body and clothes are shapes shrunk onto the pixel grid, the head is placed pixel by pixel.
 * Units are sprite pixels; (0, 0) is the ground between the feet, x points where the person looks.
 */

import { pick } from './tones.mjs';

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Cloth, hair and other ramps: light, mid, shade, dark. */
export const TONES = {
  lam: ['#8fd4ff', '#4a9cf2', '#2a6cd8', '#1c469e'], ngoc: ['#7ce4cc', '#34b4ac', '#1c8088', '#165868'],
  luc: ['#b8e878', '#6cbc54', '#3c8c4c', '#265c44'], do: ['#ff9c84', '#e05050', '#ac2c44', '#701c3c'],
  tim: ['#d4b4ff', '#9c74e4', '#6c48b4', '#442c7c'], hong: ['#ffdce8', '#f8a4c0', '#d4709c', '#94446c'],
  vang: ['#fff2b0', '#f4d470', '#d4a644', '#a0762e'], nau: ['#ecc08a', '#c8945c', '#9c6a40', '#6c4630'],
  cam: ['#ffcc68', '#f88c28', '#c8581c', '#8c3420'], trang: ['#ffffff', '#e4ecf8', '#b4c4e0', '#7c8cb4'],
  xam: ['#dcdce8', '#acb0c4', '#7c809c', '#525470'], den: ['#8088ac', '#525878', '#363a58', '#22243e'],
  than: ['#a89ca4', '#746872', '#4e4450', '#322a38'], vang_kim: ['#fff4b4', '#ffd050', '#d8902c', '#945420'],
};
const SKINS = { sang: ['#fff2de', '#ffd8b6', '#eaa488', '#b86c64'], ram: ['#ffdcb0', '#eab484', '#c47c5c', '#8c5048'] };
const HAIRS = {
  den: ['#8cb0f0', '#5070b8', '#2c3468', '#20234f'], muc: ['#646894', '#46486c', '#30304c', '#20203a'],
  bac: ['#ffffff', '#dce4f0', '#a8b4d0', '#707ca0'], xam: ['#d8dce8', '#a4a8bc', '#70748c', '#484a64'],
  nau: ['#d49c64', '#a46c40', '#70442c', '#482a24'], do: ['#ff9468', '#d0503c', '#902c34', '#5c1c30'],
};
const LINE = '#17183a';

// ---- Head: 13 columns, face rows 10..14; K H h l = hair dark to light, G g = ornament ------------------------
const FACE = {
  calm: ['..sSKKWSKKS..', '..sWESWSESs..', '..sSeSSSeSs..', '...sSSSSSS...', '....ssSSs....'],
  stern: ['..sKSWWSWKK..', '..sSKKWKKSs..', '..sSeSSSeSs..', '...sSSSSSS...', '....ssSSs....'],
  shut: ['..sSKKWSKKS..', '..sWWSWSWSs..', '..sEESSSEEs..', '...sSSSSSS...', '....ssSSs....'],
};
const CAP = ['....HHHHKK...', '..KHhllhHHKK.', '.KHhllhhhHHHK', 'KHhhhhhhHHHHK', 'KHhHHhHWHHHHK', 'KHHHWHWSWHHHK'];
const SIDES = ['KHsH......HK.', 'KH........K..', '.KH.......K..', '.KH..........', '..K..........'];
const none = '.............';
const HEADS = {
  bui: { top: ['....HHHK.....', '...HhhHK.....', '...HhHHK.....', '....GGg......', '...HHHHHK....', '.KHhllhHHHK..', '.HhllhhhHHHK.', 'KHhhhhhHHHHK.', 'KHhHHhHWHHHK.', 'KHHHWHWSWHHK.'], sides: SIDES, tail: 'mong' },
  quan: { top: ['.....G.......', '...GGWGg.....', '...gGGGg.....', '....HHHK.....', '...HHHHHK....', '.KHhllhHHHK..', '.HhllhhhHHHK.', 'KHhhhhhHHHHK.', 'KHhHHhHWHHHK.', 'KHHWSWSSSWHK.'], sides: SIDES, tail: 'mong' },
  xoa: { top: [none, none, none, none, ...CAP], sides: ['KHHH......HHK', 'KHH.......HK.', 'KHH.......HK.', 'KHHH......HK.', 'KHHK......K..'], tail: 'dai' },
  duoi_ngua: { top: [none, '..KHK........', '.KHhGG.......', '.KHGgHHHK....', '..HHHHHHHK...', '.KHhllhHHHK..', '.HhllhhhHHHK.', 'KHhhhhhHHHHK.', 'KHhHHhHWHHHK.', 'KHHHWHWSWHHK.'], sides: SIDES, tail: 'cao' },
  ngan: { top: [none, none, '.....H..K....', '..H.HHhHH.K..', '..KHHhhHHHKH.', '.KHhllhHHHHK.', 'KHhllhhhHHHHK', '.HhhhhhHHHHK.', 'KHhHHhHWHHHK.', '.HHHWHWSWHHK.'], sides: ['KHsH......HK.', 'KH........K..', '.K...........', none, none] },
  bui_nu: { top: ['...HhH..HhK..', '..HhKHHHhKHK.', '..KHHGGgHHK..', '...KHHGHHK...', '...HHHHHHK...', '.KHhllhHHHK..', '.HhllhhhHHHK.', 'KHhhhhhHHHHK.', 'KHhHHhHWHHHKG', 'KHHHWHWSWHHKg'], sides: ['KHsH......HK.', 'KH........HK.', 'KHH.......HK.', 'KH........K..', 'KK........K..'], tail: 'dai' },
  hai_bui: { top: [none, '.HhK....HhK..', 'HhhHK..HhhHK.', 'KHHGK.KHHGK..', '..KHHHHHHKK..', '.KHhllhHHHK..', '.HhllhhhHHHK.', 'KHhhhhhHHHHK.', 'KHhHHhHWHHHK.', 'KHHHWHWSWHHK.'], sides: ['KHsH......HK.', 'KH........K..', '.K........K..', none, none] },
  troc: { top: [none, none, none, none, none, '...SSSSSSs...', '..SWWSSSSSs..', '.sSWWSSSSSSs.', '.sSSSSSSSSSs.', '.sSSSSSSSSSs.'], sides: ['.sS..........', '.ss..........', none, none, none] },
  non: { top: [none, none, none, none, none, none, none, none, none, none], sides: ['KHHK.......KK', 'HhK.......K..', 'KHK.......K..', '.KK..........', none], hat: ['..........abc..........', '........abbabcc........', '......abbcbabbccd......', '....abbbcbbabbbcbcd....', '..abbbbcbbbabbbbcbccd..', 'abbbbbcbbbbabbbbbcbbccd', 'ddbbbcbbbbbabbbbbbcbcdd', '..dddddddddddddddddd...'] },
  mu_trum: { top: [none, none, none, '....QQQR.....', '..QPPQQQRR...', '.QPPPQQQQRR..', '.QPPQQQQQQRR.', 'QPPQQRRRRQRR.', 'QPQRHHHHHHRR.', 'QPQRHWHSWHRR.'], sides: ['QPQR......RR.', 'QQQR......R..', 'QQR.......R..', '.QQR.....R...', '..QQR...RR...'] },
};
const BEARDS = {
  de: [none, none, '....b...b....', '.....bbbB....', '.....bbB.....', '......bB.....', '......bB.....', '......b......'],
  dai: [none, none, '....bbbbbb...', '....BbbbbB...', '.....bbbbB...', '.....bbbB....', '......bbB....', '......bB.....', '......b......'],
};

// ---- Poses -----------------------------------------------------------------------------------------------------
const REST = { lean: 0, dx: 0, dy: 0, b1: [0, 0], b2: [0, 0], sway: 0, wave: 0, ph: 0, blow: 0.5, open: 0, ne: [-6.4, -25.6], nh: [-4.2, -20.4], fe: [6, -25.4], fh: [7.4, -21.6], palm: 0, arm: 0.95, look: 0 };
const CHARGE = { ...REST, dy: 0.9, b1: [-1.4, 0], b2: [1.4, 0], blow: 3.4, open: 1.4, wave: 0.4, ph: 1, ne: [-7.4, -26], nh: [-6, -21], fe: [7.4, -26], fh: [9.4, -30.4], palm: 1, arm: -1.25, look: 1 };
const STRIKE = { ...REST, lean: 0.16, dx: 0.8, dy: 2, b1: [-5, 0], b2: [3.8, 0], blow: 9.5, sway: -1.8, open: 2.2, wave: 0.9, ph: 2, ne: [-8.4, -27], nh: [-10.6, -23.4], fe: [8, -28], fh: [13, -29.6], palm: 1, arm: -0.05, look: 1 };
const HIT = { ...REST, lean: -0.2, dx: -0.4, dy: 0.6, b1: [-0.8, 0], b2: [1.8, 0], blow: -3.4, sway: 2.2, wave: 0.7, ph: 0.5, ne: [-6.6, -26], nh: [-4, -22], fe: [7.8, -26], fh: [9.2, -31.4], arm: 0.5, look: 2 };
const mix = (a, b, k) => Object.fromEntries(Object.keys(REST).map((n) => [n, Array.isArray(a[n]) ? a[n].map((v, i) => v + (b[n][i] - v) * k) : n === 'look' ? (k > 0.4 ? b.look : a.look) : a[n] + (b[n] - a[n]) * k]));
function poseOf(frame) {
  const [, name, digit] = /^([a-z]+)(\d?)$/.exec(frame);
  const i = Number(digit);
  if (name === 'idle' || name === 'blink') { const q = (TAU * i) / 4; return { ...REST, dy: 0.25 * (1 - Math.cos(q)), wave: 0.3, ph: q, blow: 0.6 + 0.4 * Math.sin(q), look: name === 'blink' ? 2 : 0 }; }
  if (name === 'walk') {
    const q = (TAU * i) / 8; const [s, c] = [Math.sin(q), Math.cos(q)];
    return { ...REST, b1: [3.9 * c + 3, -2.2 * Math.max(0, -s)], b2: [-3.9 * c - 3, -2.2 * Math.max(0, s)], dy: -0.5 * Math.abs(s), blow: 2.6 + 0.4 * s, wave: 0.7, ph: q, lean: 0.035, sway: -0.6, nh: [-4.2 + 1.8 * c, -20.6], fe: [5.8 - c, -25.4], fh: [6.6 - 2.4 * c, -21.4] };
  }
  if (name === 'charge') return mix(REST, CHARGE, (i + 1) / 4);
  if (name === 'strike') return { ...mix(CHARGE, STRIKE, [0.45, 1, 1][i]), ph: i * 1.3 };
  if (name === 'back') return mix(STRIKE, REST, (i + 1) / 4);
  if (name === 'hit') return { ...mix(REST, HIT, [0.55, 1, 1][i]), ph: i * 1.3 };
  return mix(HIT, REST, (i + 1) / 4);
}

// ---- Shapes: each returns null or [material, tone 0..3] for a point ---------------------------------------------
const inPoly = (pts, x, y) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [ax, ay] = pts[i]; const [bx, by] = pts[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};
const ball = (q) => (q < -0.42 ? 0 : q < 0.3 ? 1 : q < 0.72 ? 2 : 3);
const limb = (a, b, r0, r1, mat, tones = ball) => (x, y) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const k = clamp01(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy + 1e-6));
  const r = r0 + (r1 - r0) * k; const [u, w] = [x - a[0] - dx * k, y - a[1] - dy * k];
  return u * u + w * w < r * r ? [mat, tones((u * 0.55 + w * 0.83) / r)] : null;
};
const flat = (pts, mat, tone) => (x, y) => (inPoly(pts, x, y) ? [mat, typeof tone === 'function' ? tone(x, y) : tone] : null);
/** Cloth hanging from y0 to y1: widening, swaying, with folds that fan out from the top. */
const drape = ({ y0, y1, w0, w1, cx = () => 0, folds = 7, phase = 0, bias = 0, hem = 0, torn = 0 }, paint) => (x, y) => {
  const v = (y - y0) / (y1 - y0); if (v < 0 || v > 1.12) return null;
  const w = w0 + (w1 - w0) * v ** 0.85; const u = (x - cx(v)) / w; if (u < -1 || u > 1) return null;
  const edge = 1 + hem * Math.sin(u * 5 + phase) - torn * Math.abs(Math.sin(u * 7.3 + 1));
  if (v > edge) return null;
  const f = Math.sin(u * folds + phase * 0.5 + 0.6) * (0.45 + 0.75 * v);
  return paint(u, v, Math.min(3, Math.max(0, Math.round(1.25 + bias + u * 0.75 + f))), v > edge - 0.075);
};

const BUILDS = {
  nam: { w: 1, h: 1, hem: 1 }, nu: { w: 0.84, h: 0.97, hem: 1.08 }, gia: { w: 0.96, h: 0.95, hem: 0.98 },
  to: { w: 1.22, h: 1.05, hem: 1.08 }, tre: { w: 0.8, h: 0.8, hem: 0.9 },
};

function layersOf(look, p) {
  const b = BUILDS[look.build]; const long = look.robe !== 'ngan';
  const [W, Hh] = [b.w, b.h];
  const HIP = -22.5 * Hh; const SH = -31.4 * Hh; const NECK = -33.2 * Hh;
  const [c, s] = [Math.cos(p.lean), Math.sin(p.lean)];
  const up = ([x, y]) => [c * x - s * (y - HIP) + p.dx, s * x + c * (y - HIP) + HIP + p.dy];
  const lean = (shape) => (x, y) => { const [u, w] = [x - p.dx, y - p.dy - HIP]; return shape(c * u + s * w, -s * u + c * w + HIP); };
  const staff = look.item === 'gay' ? 1.8 : 0;
  const J = ([x, y]) => up([x * W, y * Hh]);
  const list = []; const add = (shape, seam = 0) => list.push({ shape, seam });
  const wind = (k) => (v) => -p.blow * k * v ** 1.35 + p.wave * v * Math.sin(v * 5 - p.ph);
  const [nx, ny] = up([0.9, NECK]);

  // Front to back: the first shape that covers a point wins
  const hand = (h, el, palm) => {
    const k = Math.hypot(h[0] - el[0], h[1] - el[1]) + 1e-6; const [ux, uy] = [(h[0] - el[0]) / k, (h[1] - el[1]) / k];
    return palm > 0.5 ? limb([h[0] + ux, h[1] + uy + 0.9], [h[0] + ux * 1.2, h[1] + uy - 2.3], 1.4, 1.3, 'da', (q) => (q < 0.3 ? 1 : 2)) : limb(h, [h[0] + ux * 0.8, h[1] + uy * 0.8], 1.6, 1.5, 'da', (q) => (q < 0.35 ? 1 : 2));
  };
  const item = look.item;
  const [NS, NE, NH, FS, FE, FH] = [J([-4, SH / Hh + 1.2]), J(p.ne), J(p.nh), J([4, SH / Hh + 1.4]), J(p.fe), J([p.fh[0] + staff, p.fh[1]])];
  const armed = ['kiem', 'dao', 'gay', 'quat'].includes(item);
  const sleeve = (S, E, H, side) => {
    const wide = look.sleeve === 'rong';
    if (!wide) { add(hand(H, E, side > 0 && !armed ? p.palm : 0), 0.5); add(limb([E[0] + (H[0] - E[0]) * 0.45, E[1] + (H[1] - E[1]) * 0.45], [E[0] + (H[0] - E[0]) * 0.8, E[1] + (H[1] - E[1]) * 0.8], 1.75, 1.6, 'giap'), 0.4); add(limb(E, H, 1.95, 1.6, 'ao'), 0.5); add(limb(S, E, 2.3, 2, 'ao'), 0.5); return; }
    add(hand(H, E, side > 0 && !armed ? p.palm : 0), 0.4);
    const drop = 8.2 * Hh * (side > 0 ? 0.8 : 1); const back = side > 0 ? -p.blow * 0.24 - 0.6 : -Math.abs(p.blow) * 0.36 - 2.1;
    const tip = [H[0] + back, H[1] + drop - Math.abs(p.blow) * (side > 0 ? 0.06 : 0.16)]; const tip2 = side > 0 ? [E[0] + back * 0.5, E[1] + drop * 0.9] : [E[0] - 2.5 + Math.abs(p.blow) * 0.46, E[1] + drop * 0.92 + Math.abs(p.blow) * 0.12];
    const cuff = [[H[0] + 0.4, H[1] - 1.5], [H[0] + 0.8, H[1] + 1.2], tip, [tip[0] - 1.3, tip[1] - 0.5], [H[0] - 1, H[1] + 0.8], [H[0] - 0.9, H[1] - 1.4]];
    add(flat(cuff, 'vien', 1), 0.3);
    const body = [[E[0] - 1.6, E[1] - 1.5], [H[0], H[1] - 1.7], [H[0] + 0.6, H[1] + 1], tip, tip2, [E[0] - 2, E[1] + 1]];
    add(flat(body, 'ao', (x, y) => { const d = (x - E[0]) * 0.32 + (y - E[1]) * 0.12 + Math.sin(x * 1.5 - y * 0.55) * 0.75; return Math.min(3, Math.max(0, Math.round((side > 0 ? 1.7 : 1) + d * 0.5))); }), 0.6);
    add(limb(S, E, 2.4, 2.2, 'ao'), 0.5);
  };

  if (look.scarf) add(lean(limb([-2.6 * W, NECK + 1.4], [3.6 * W, NECK + 1.7], 1.7, 1.5, 'khan')), 0.4);
  if (look.cloak) {
    add(lean(limb([-3.4 * W, NECK + 2.1], [3.6 * W, NECK + 2.2], 2.1, 1.6, 'choang')), 0.5);
    add(lean(drape({ y0: SH - 0.6, y1: -7.5, w0: 3, w1: 3.6 * W, cx: (v) => -4.6 * W - 2.6 * v + wind(1)(v), folds: 5, phase: p.ph, torn: 0.12 }, (u, v, tone) => ['choang', tone])), 0.6);
  }
  if (armed) {
    const a = p.arm + p.lean; const [ux, uy] = [Math.cos(a), Math.sin(a)]; const at = (d, o = 0) => [FH[0] + ux * d - uy * o, FH[1] + uy * d + ux * o];
    add(hand(FH, FE, 0), 0);
    if (item === 'gay') { const q = 1.52 + (p.arm - 0.95) * 0.3; const [gx, gy] = [Math.cos(q), Math.sin(q)]; const G = (d) => [FH[0] - gx * d, FH[1] - gy * d]; add(limb(G(15.5), G(14), 1.9, 1.6, 'vat')); add(limb(G(14), G(-17), 0.75, 0.75, 'go')); }
    else if (item === 'quat') add((x, y) => { const [dx, dy] = [x - FH[0], y - FH[1]]; const r = Math.hypot(dx, dy); const g = Math.atan2(dy, dx); const off = Math.abs(Math.atan2(Math.sin(g - a + 1.6), Math.cos(g - a + 1.6))); return r < 7 && r > 0.8 && off < 0.95 ? (r > 5.9 ? ['vien', 1] : ['vat', Math.floor(off * 6) % 2 ? 1 : 0]) : null; });
    else {
      const fat = item === 'dao' ? 1.75 : 1.05;
      add(limb(at(1.2, -2.1), at(1.2, 2.1), 0.75, 0.75, 'vien'));
      add(limb(at(-2.6), at(0.8), 0.75, 0.75, 'go'));
      add((x, y) => { const [dx, dy] = [x - FH[0], y - FH[1]]; const [d, o] = [dx * ux + dy * uy, -dx * uy + dy * ux]; const w = fat * (d > 12.5 ? Math.max(0, (15.5 - d) / 3) : 1); return d > 1.5 && d < 15.5 && Math.abs(o) < w ? ['thep', o < 0 ? 0 : 2] : null; });
    }
  }
  if (look.sash) add(lean(flat([[-0.6, HIP + 0.6], [1.6, HIP + 0.6], [2.4 - p.blow * 0.12, HIP + 9], [0.4 - p.blow * 0.15, HIP + 9.4]], 'dai', (x) => (x < 1 ? 1 : 2))), 0.3);
  sleeve(NS, NE, NH, -1);
  if (item === 'ho_lo') { add(lean(limb([-2.6, HIP + 0.4], [-2.9, HIP + 0.6], 1.5, 1.6, 'bau')), 0.4); add(lean(limb([-3.4, HIP + 3.6], [-3.5, HIP + 3.7], 2.5, 2.5, 'bau')), 0.5); }
  if (item === 'tui') add(lean(limb([-3, HIP + 2.4], [-3, HIP + 3.2], 1.9, 2.3, 'go')), 0.5);
  sleeve(FS, FE, FH, 1);

  // Chest: crossed collar, inner cloth and belt
  const waist = look.build === 'nu' ? 3.5 : 4.3 * W; const beltY = HIP - (look.build === 'nu' ? 2.6 : 0.8);
  add(lean((x, y) => {
    if (y < SH - 1.2 || y > HIP + 1.4) return null;
    const v = (y - SH) / (HIP - SH); const w = (5 * W) + (waist - 5 * W) * clamp01(v * 1.2); const cut = y < SH ? (SH - y) * 1.6 : 0;
    if (Math.abs(x) > w - cut) return null;
    if (y > beltY && y < beltY + 2.3) return Math.abs(x - 1.5) < 1.15 && look.trim ? ['vien', 1] : ['dai', y < beltY + 1.2 ? 1 : 2];
    if (y < beltY) {
      const open = 2.9 * (1 - (y - SH + 1.2) / (beltY - SH + 1.2)); const m = x - 1.5;
      if (Math.abs(m) < open - 0.55) return m < 0 ? ['lot', 0] : ['lot', 2];
      if (Math.abs(m) < open + 0.65) return look.trim ? ['vien', m < 0 ? 1 : 2] : ['co', m < 0 ? 1 : 2];
      if (look.vest && Math.abs(m) < open + 2.4) return ['ta', m < 0 ? 1 : 2];
    }
    return ['ao', Math.min(3, Math.max(0, Math.round(1.1 + x * 0.24 + Math.sin(x * 1.3 + y * 0.5) * 0.5)))];
  }), 0);

  // Skirt
  const y1 = long ? -2.6 : -10.5 * Hh; const cx = (v) => p.dx * (1 - v * 0.5) + p.sway * v ** 1.3 + p.wave * 0.8 * v * Math.sin(v * 4 - p.ph);
  const w1 = (long ? 8.1 : 6.8) * W * b.hem + p.open * (long ? 1 : 0.8);
  add(drape({ y0: HIP + p.dy, y1, w0: waist + 0.3, w1, cx, folds: long ? 8.5 : 6, phase: p.ph, hem: 0.045 }, (u, v, tone, hem) => {
    if (hem && look.trim) return ['vien', u < 0.2 ? 1 : 2];
    const m = u - 0.2;
    if (look.panel && Math.abs(m) < 0.24) return ['ta', m < -0.05 ? (tone > 1 ? 1 : 0) : 2];
    if (look.panel && look.trim && !long && Math.abs(m) < 0.4) return ['vien', 1];
    if (!look.panel && Math.abs(m + 0.1 * v) < 0.075) return ['ao', 3];
    return ['ao', tone];
  }));

  // Legs: near foot (b1) in front
  for (const [x0, off] of [[-3.3 * W, p.b1], [3.1 * W, p.b2]]) {
    const [fx, fy] = [x0 + off[0], off[1]];
    add(limb([fx - 0.2, fy - 1.5], [fx + 2, fy - 1.2], 1.6, 1.25, 'giay', (q) => (q < -0.1 ? 1 : q < 0.5 ? 2 : 3)));
    add(limb([fx, fy - 5.6], [fx, fy - 1.8], 1.75, 1.6, long ? 'giay' : look.boots ? 'giay' : 'quan'));
    add(limb([x0 * 0.6 + p.dx, HIP + 4], [fx, fy - 6], 2.6 * W, 2.2 * W, 'quan'));
  }
  if (item === 'gui') { add(lean(limb([-6.4, SH + 2.4], [-7, SH + 8.4], 3.2, 3.9, 'go', (q) => (Math.floor(q * 4 + 9) % 2 ? 1 : 2)))); add(lean((x, y) => limb([-7.8, SH - 0.6], [-4.6, SH - 0.4], 2.3, 2.1, 'la', (q) => (Math.sin(x * 3 + y * 2) > 0 ? 0 : 2))(x, y))); }
  if (item === 'kiem_lung') { add(lean(limb([-8.4, SH - 5.4], [-6, SH - 1.6], 0.95, 0.95, 'vat'))); add(lean(limb([-6, SH - 1.6], [4.5, SH + 14], 1.2, 1, 'go'))); }
  if (look.scarf) add(lean(drape({ y0: NECK + 1, y1: NECK + 17, w0: 1.6, w1: 2.2, cx: (v) => -5 + wind(1.25)(v) - 1.6 * v, folds: 4, phase: p.ph }, (u, v, tone) => ['khan', tone])));
  if (look.cloak) add(lean(drape({ y0: SH - 1, y1: -5, w0: 5 * W, w1: 9 * W, cx: wind(1.1), folds: 9, phase: p.ph, bias: 0.9, torn: 0.1 }, (u, v, tone) => ['choang', tone])));
  // Loose hair behind the back
  const tail = HEADS[look.hair].tail;
  if (tail) {
    const [len, r, ox, oy] = { mong: [13, 1.5, -4, -5], dai: [21, 2.9, -3, -8], cao: [17, 2, -6, -11] }[tail];
    add((x, y) => {
      const v = (y - ny - oy + Math.abs(p.blow) * 0.35 * clamp01((y - ny - oy) / len)) / len; if (v < 0 || v > 1) return null;
      const u = (x - nx - ox - wind(0.95)(v) + (tail === 'cao' ? 2.4 * Math.sin(v * Math.PI) : 1.1 * v)) / (r * (tail === 'dai' ? 1 - v * v * 0.55 : Math.sin(0.5 + v * 2.5)));
      return Math.abs(u) < 1 ? ['toc', u < -0.35 ? 1 : u < 0.3 ? 2 : 3] : null;
    });
  }
  return { list, neck: [nx, ny] };
}

const GW = 72; const GH = 64; const AX = 34; const AY = 58; const N = 4;
const WEIGHT = { vien: 1.7, da: 1.6, thep: 1.9, bau: 1.4, dai: 1.25, co: 1.5, khan: 1.2, go: 1.4, vat: 1.5 };
const towardLine = (hex, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(LINE.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

/** What a description may say; anything left out takes the value in DEFAULTS. */
export const LOOKS = {
  build: { nam: 'đàn ông', nu: 'phụ nữ', gia: 'người già', to: 'to khỏe', tre: 'trẻ con' },
  hair: { bui: 'búi tóc có dây', quan: 'búi tóc đội kim quan', xoa: 'xõa dài', duoi_ngua: 'đuôi ngựa', ngan: 'ngắn rối', bui_nu: 'búi nữ cài trâm', hai_bui: 'hai búi trẻ con', troc: 'trọc', non: 'nón lá', mu_trum: 'mũ trùm (màu theo cloak)' },
  beard: { de: 'râu dê', dai: 'râu dài' },
  robe: { dai: 'áo dài tới giày', ngan: 'áo ngắn, lộ quần' },
  sleeve: { rong: 'tay rộng', gon: 'tay bó' },
  item: { kiem: 'cầm kiếm', dao: 'cầm đao', gay: 'chống gậy', quat: 'cầm quạt', kiem_lung: 'đeo kiếm sau lưng', gui: 'gùi thuốc', ho_lo: 'bầu hồ lô', tui: 'túi bên hông' },
};
const CLOTH = ['color', 'panel', 'inner', 'trim', 'belt', 'pants', 'shoes', 'cloak', 'scarf', 'hat', 'itemColor'];

export const DEFAULTS = { build: 'nam', hair: 'bui', hairColor: 'den', skin: 'sang', beard: null, eyes: null, robe: 'dai', sleeve: 'rong', color: 'lam', panel: null, vest: false, inner: 'trang', trim: null, belt: 'den', pants: 'xam', shoes: 'den', boots: false, cloak: null, scarf: null, sash: false, hat: 'vang', item: null, itemColor: 'vang_kim' };

/** Fills in the defaults and names the valid choices when a description has a typo. */
export function readLook(spec) {
  const look = { ...DEFAULTS };
  for (const [key, value] of Object.entries(spec)) {
    pick(DEFAULTS, key, 'sprite description key');
    if (value === undefined) continue;
    const optional = DEFAULTS[key] === null && value === null;
    if (LOOKS[key] && !optional) pick(LOOKS[key], value, `sprite ${key}`);
    if (CLOTH.includes(key) && !(value === null && ['panel', 'trim', 'cloak', 'scarf'].includes(key))) checkRamp(value, TONES, key);
    if (key === 'hairColor') checkRamp(value, HAIRS, key);
    if (key === 'skin') pick(SKINS, value, 'sprite skin');
    look[key] = value;
  }
  return look;
}

function checkRamp(value, table, key) {
  if (!Array.isArray(value)) pick(table, value, `sprite ${key}`);
  else if (value.length !== 4 || !value.every((c) => /^#[0-9a-f]{6}$/i.test(c))) throw new Error(`xianxia sprite ${key} needs 4 #rrggbb colours, light to dark`);
}

/** 72x64 hex colours (null = empty) for one frame of a look from `readLook`; feet at FRAME_SIZE.anchor. */
export function makeFrame(look, frame) {
  const p = poseOf(frame); const { list, neck } = layersOf(look, p);
  const ramp = (v) => (Array.isArray(v) ? v : TONES[v]);
  const mats = { ao: ramp(look.color), ta: ramp(look.panel ?? look.color), lot: ramp(look.inner), co: ramp(look.inner), vien: ramp(look.trim ?? look.color), dai: ramp(look.belt), quan: ramp(look.pants), giay: ramp(look.shoes), giap: ramp(look.belt), choang: ramp(look.cloak ?? 'nau'), khan: ramp(look.scarf ?? 'do'), da: SKINS[look.skin], toc: Array.isArray(look.hairColor) ? look.hairColor : HAIRS[look.hairColor], thep: ['#ffffff', '#d4e4f8', '#8ca4cc', '#50608c'], go: TONES.nau, la: TONES.luc, bau: TONES.cam, vat: ramp(look.itemColor) };
  const names = Object.keys(mats); const px = new Array(GW * GH).fill(null); const mat = new Array(GW * GH).fill(null);
  for (let gy = 0; gy < GH; gy += 1) for (let gx = 0; gx < GW; gx += 1) {
    const votes = {}; let covered = 0;
    for (let k = 0; k < N * N; k += 1) {
      const x = gx - AX + ((k % N) + 0.5) / N; const y = gy - AY + (Math.floor(k / N) + 0.5) / N;
      let seam = false; let hit = null;
      for (const layer of list) {
        hit = layer.shape(x, y); if (hit) break;
        // A thin shadow around arms and drapes keeps them apart from cloth of the same colour
        if (layer.seam && !seam && (layer.shape(x - layer.seam, y - layer.seam) || layer.shape(x + layer.seam, y - layer.seam * 0.5))) seam = true;
      }
      if (!hit) continue; covered += 1;
      const v = (votes[hit[0]] ??= [0, 0]); v[0] += 1; v[1] += seam && hit[0] !== 'da' ? 3 : hit[1];
    }
    if (covered < N * N * 0.45) continue;
    const best = names.filter((n) => votes[n]).sort((a, b) => votes[b][0] * (WEIGHT[b] ?? 1) - votes[a][0] * (WEIGHT[a] ?? 1))[0];
    const at = gy * GW + gx; mat[at] = best; px[at] = mats[best][Math.min(3, Math.round(votes[best][1] / votes[best][0]))];
  }
  // Head
  const H = HEADS[look.hair]; const [hx, hy] = [Math.round(neck[0] + AX) - 6, Math.round(neck[1] + AY) - 14];
  const [hr, sk, orn, hood, hat] = [mats.toc, mats.da, ramp(look.trim ?? 'vang_kim'), mats.choang, ramp(look.hat)];
  const beard = look.beard && (Array.isArray(look.hairColor) ? look.hairColor : HAIRS[look.hairColor]);
  const ink = { l: hr[0], h: hr[1], H: hr[2], K: hr[3], W: sk[0], S: sk[1], s: sk[2], E: '#1a1a3a', e: look.eyes ?? '#1a1a3a', G: orn[1], g: orn[2], P: hood[1], Q: hood[2], R: hood[3], a: hat[0], b: hat[1], c: hat[2], d: hat[3], };
  if (look.hair === 'troc') ink.K = '#4a3040';
  const put = (rows, x0, y0, map = ink) => rows.forEach((r, j) => [...r].forEach((k, i) => { if (k === '.') return; const at = (y0 + j) * GW + x0 + i; px[at] = map[k]; mat[at] = 'KHhl'.includes(k) ? 'toc' : 'QPR'.includes(k) ? 'choang' : 'abcd'.includes(k) && rows === H.hat ? 'mu' : 'da'; }));
  put(H.top, hx, hy); put(FACE[['calm', 'stern', 'shut'][p.look]], hx, hy + 10); put(H.sides, hx, hy + 10);
  if (look.beard) put(BEARDS[look.beard], hx, hy + 11, beard[1] > '#9' ? { B: beard[1], b: beard[0] } : { B: beard[3], b: beard[2] });
  if (H.hat) put(H.hat, hx - 5, hy + 2);
  // Outline: coloured on the lit side, dark on the other
  const line = new Array(GW * GH).fill(null); const dark = { ...Object.fromEntries(names.map((n) => [n, mats[n][3]])), mu: hat[3] };
  for (let y = 1; y < GH - 1; y += 1) for (let x = 1; x < GW - 1; x += 1) {
    const at = y * GW + x; if (px[at]) continue;
    const [r, d, l, u] = [at + 1, at + GW, at - 1, at - GW].map((q) => (px[q] ? mat[q] : null));
    if (r || d || l || u) line[at] = (r || d) && !l && !u ? towardLine(dark[r || d], 0.45) : LINE;
  }
  return px.map((v, i) => v ?? line[i]);
}
export const SPRITE_FRAMES = ['idle0', 'idle1', 'idle2', 'idle3', ...Array.from({ length: 8 }, (_, i) => `walk${i}`), 'charge0', 'charge1', 'charge2', 'charge3', 'strike0', 'strike1', 'strike2', 'back0', 'back1', 'back2', 'hit0', 'hit1', 'hit2', 'rise0', 'rise1', 'rise2', 'blink'];
export const FRAME_SIZE = { width: GW, height: GH, anchor: [AX, AY] };
export { HAIRS, SKINS };
