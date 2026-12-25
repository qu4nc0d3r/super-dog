/**
 * Tall xianxia figures: about seven heads high, cel-shaded with hard-edged folds, long hair and
 * wind-blown cloth. `drawTallFigure` is the full body, `drawTallBust` the close-up for dialogue.
 * Pure functions of `t` and `seed`; wind only moves cloth and hair, never the face.
 */

import { PixelBuffer } from '../pixel-buffer.mjs';
import { drawGroundShadow, smoothClosedPath } from '../shading.mjs';
import { tone } from './tones.mjs';

const INK = '#0b0f1c';

/** Tapered cubic curve as a polygon; widest at `peak` (0..1), pointed at the end. */
function strand(p0, p1, p2, p3, width, { start = 0.6, peak = 0.35, steps = 16 } = {}) {
  const left = [];
  const right = [];
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const v = 1 - u;
    const at = (k) => v ** 3 * p0[k] + 3 * v * v * u * p1[k] + 3 * v * u * u * p2[k] + u ** 3 * p3[k];
    const d = (k) => 3 * v * v * (p1[k] - p0[k]) + 6 * v * u * (p2[k] - p1[k]) + 3 * u * u * (p3[k] - p2[k]);
    const len = Math.hypot(d(0), d(1)) || 1;
    const w = (width / 2) * (u < peak ? start + (1 - start) * (u / peak) : ((1 - u) / (1 - peak)) ** 0.75);
    left.push([at(0) - (d(1) / len) * w, at(1) + (d(0) / len) * w]);
    right.push([at(0) + (d(1) / len) * w, at(1) - (d(0) / len) * w]);
  }
  return [...left, ...right.reverse()];
}

/** Flat shape with hard-edged shade and light areas clipped to it, then a dark outline. */
function cel(buf, shapes, colors, { deep = [], shade = [], light = [], outline = INK } = {}) {
  const { width: w, height: h } = buf;
  const layer = new PixelBuffer(w, h);
  for (const s of shapes) layer.fillPolygon(s, colors.mid);
  const mask = layer.snapshot();
  const paint = (polys, color) => {
    if (!polys.length) return;
    const l = new PixelBuffer(w, h);
    for (const p of polys) l.fillPolygon(p, color);
    for (let i = 3; i < mask.length; i += 4) if (!mask[i]) l.data[i] = 0;
    layer.compositeFrom(l);
  };
  paint(shade, colors.shadow);
  paint(light, colors.highlight);
  paint(deep, colors.deep ?? colors.shadow);
  if (outline) layer.applyAutoOutline(outline);
  buf.compositeFrom(layer);
}

const withDeep = (shadow, mid, highlight, deep) => Object.freeze({ shadow, mid, highlight, deep });

export const TALL_LOOKS = Object.freeze({
  han_lap: {
    label: 'Hàn Lập',
    skin: withDeep('#c98f86', '#f3cdb8', '#ffe9da', '#8f5866'),
    hair: withDeep('#131629', '#232a47', '#51659a', '#0c0e1c'),
    robe: withDeep('#174a50', '#27757a', '#5fb8ac', '#0e2e38'),
    outer: withDeep('#131f33', '#22344f', '#456586', '#0b1322'),
    inner: withDeep('#8b9dc0', '#e3ebf5', '#ffffff', '#5b6a92'),
    trim: tone('#8f5f24', '#d9a441', '#ffe9a0'),
    eye: '#2f8f7c',
  },
});

const isBlinking = (t, seed) => {
  const c = (((t + seed * 0.83) % 3.7) + 3.7) % 3.7;
  return c > 3.45 && c < 3.6;
};
const mouthOpen = (t, talking) => (talking ? Math.max(0, Math.round(1.5 + 1.3 * Math.sin(t * 21) + 0.8 * Math.sin(t * 34))) : 0);

/** Close-up from the chest up; (x, y) is the point between the eyes. About 100 px to the shoulders. */
export function drawTallBust(buf, { x, y, look = 'han_lap', t = 0, seed = 0, talking = false }) {
  const L = TALL_LOOKS[look];
  const layer = new PixelBuffer(buf.width, buf.height);
  const breath = Math.round(Math.sin(t * 1.8 + seed) * 0.8);
  const P = (px, py) => [x + px, y + py];
  const B = (px, py) => [x + px, y + py + breath];
  const wind = (k) => Math.sin(t * 1.5 + k) * 3 + Math.sin(t * 2.7 + k * 1.9) * 1.4;
  const poly = (pts, f = P) => pts.map(([a, b]) => f(a, b));
  const curve = (pts, f = P, n = 5) => smoothClosedPath(poly(pts, f), n);

  // Hair behind the body, blown to the left
  cel(layer, [
    curve([[-24, -26], [0, -46], [25, -26], [31, 10], [34, 52], [28, 92], [-34, 96], [-36, 50], [-29, 10]]),
    strand(P(-22, 10), P(-40, 34), P(-46 + wind(0), 60), P(-74 + wind(0.4), 74 + wind(1)), 20),
    strand(P(-24, 30), P(-42, 58), P(-58 + wind(1), 82), P(-84 + wind(1.4), 104 + wind(2)), 17),
    strand(P(26, 20), P(38, 44), P(34 + wind(2), 70), P(46 + wind(2.4), 98), 15),
  ], L.hair, {
    shade: [curve([[-20, 0], [20, 0], [26, 40], [24, 96], [-26, 96], [-28, 40]])],
    light: [
      strand(P(-26, 24), P(-38, 40), P(-48 + wind(0), 62), P(-68 + wind(0.4), 73 + wind(1)), 3),
      strand(P(-30, 46), P(-44, 66), P(-58 + wind(1), 84), P(-76 + wind(1.4), 98 + wind(2)), 3),
      strand(P(31, 36), P(36, 52), P(34 + wind(2), 72), P(42 + wind(2.4), 90), 2.5),
    ],
  });

  // Neck, with the jaw's shadow
  cel(layer, [poly([[-9, 24], [9, 24], [10, 46], [18, 56], [0, 74], [-18, 56], [-10, 46]])], L.skin, {
    shade: [poly([[-12, 22], [12, 22], [11, 42], [3, 47], [-10, 40]]), poly([[2, 44], [18, 55], [0, 74]])],
  });

  // Inner collars, robe, and the dark outer coat with broad shoulders
  cel(layer, [poly([[-14, 47], [-20, 54], [-6, 92], [8, 92], [22, 54], [14, 47], [1, 74]], B)], L.inner, {
    shade: [poly([[14, 47], [22, 54], [8, 92], [1, 74]], B)],
  });
  cel(layer, [poly([[-18, 51], [-46, 66], [-46, 210], [46, 210], [46, 66], [20, 51], [3, 88]], B)], L.robe, {
    shade: [poly([[20, 51], [46, 66], [46, 210], [9, 210], [5, 92]], B), poly([[-46, 90], [-34, 76], [-24, 210], [-46, 210]], B)],
    light: [strand(B(-24, 58), B(-20, 74), B(-14, 88), B(-4, 104), 3)],
  });
  // Gold-edged lapels, left over right
  cel(layer, [poly([[20, 49], [26, 53], [4, 97], [-1, 89]], B)], L.trim, { shade: [poly([[23, 51], [26, 53], [4, 97], [2, 92]], B)] });
  cel(layer, [poly([[-20, 49], [-26, 53], [6, 112], [13, 107]], B)], L.trim, { light: [poly([[-20, 49], [-22, 50], [10, 109], [13, 107]], B)] });
  for (const s of [-1, 1]) {
    cel(layer, [poly([[s * 27, 53], [s * 52, 60], [s * 67, 72], [s * 76, 98], [s * 82, 140], [s * 86, 210], [s * 34, 210], [s * 33, 98]], B)], L.outer, {
      shade: s > 0
        ? [poly([[40, 74], [66, 72], [80, 140], [86, 210], [46, 210]], B)]
        : [poly([[-34, 74], [-46, 96], [-52, 210], [-34, 210], [-33, 98]], B), strand(B(-66, 82), B(-62, 98), B(-64, 116), B(-60, 140), 6)],
      light: [strand(B(s * 29, 55), B(s * 46, 60), B(s * 60, 66), B(s * 70, 84), 3)],
      deep: [strand(B(s * 56, 84), B(s * 60, 100), B(s * 56, 120), B(s * 62, 140), 3)],
    });
    // Embroidered shoulder edge
    for (let i = 0; i < 17; i += 1) {
      const [ex, ey] = B(s * (30 + Math.min(i, 4) * 0.6), 60 + i * 9);
      layer.fillRect(Math.round(ex), Math.round(ey), 2, 4, L.trim.mid);
    }
  }

  // Ears, then a narrow face with a sharp jaw
  for (const s of [-1, 1]) {
    cel(layer, [curve([[s * 20, -3], [s * 25, -5], [s * 26, 4], [s * 22, 12], [s * 19, 8]])], L.skin, { shade: [curve([[s * 21, 0], [s * 24, -1], [s * 23, 6], [s * 21, 8]])] });
  }
  cel(layer, [curve([[-21, -24], [0, -34], [21, -24], [22, -4], [20, 10], [15, 23], [6, 33], [0, 35], [-6, 33], [-15, 23], [-20, 10], [-22, -4]])], L.skin, {
    shade: [
      curve([[14, -30], [24, -20], [24, 8], [16, 26], [4, 37], [9, 27], [14, 14], [16, 0]]),
      poly([[-22, -26], [22, -26], [22, -12], [12, -17], [4, -11], [-6, -17], [-16, -10], [-22, -14]]),
    ],
    light: [poly([[-1, 0], [1, 0], [1, 13], [-1, 13]])],
  });

  // Eyes: long and slightly upturned, with a heavy upper lash line
  const blink = isBlinking(t, seed);
  const ink = L.hair.deep;
  for (const s of [-1, 1]) {
    const ex = (d) => Math.round(x + s * (11 + d));
    const px = (d, dy, color, alpha) => layer.fillRect(ex(d), Math.round(y) + dy, 1, 1, color, alpha);
    // `d` runs from the inner corner (-6) to the outer corner (7)
    const lid = (d) => (d < -4 ? 2 : d < -2 ? 0 : d < 2 ? -1 : d < 5 ? -1 : d < 7 ? -2 : -3);
    if (blink) {
      for (let d = -6; d <= 7; d += 1) px(d, 3 - (d > 4 ? 1 : 0), ink);
      for (let d = -4; d <= 5; d += 1) px(d, 4 - (d > 4 ? 1 : 0), L.skin.deep);
    } else {
      for (let d = -5; d <= 6; d += 1) {
        const bottom = d < -3 ? 3 : d < 4 ? 5 : 3;
        for (let dy = lid(d) + 1; dy < bottom; dy += 1) px(d, dy, dy === lid(d) + 1 ? '#aebbd2' : '#f2f6fb');
      }
      for (let d = -2; d <= 3; d += 1) for (let dy = 0; dy <= 5; dy += 1) if (!((d === -2 || d === 3) && dy > 4)) px(d, dy, dy > 3 ? '#8fe0c4' : dy > 1 ? L.eye : '#123c40');
      for (let d = 0; d <= 1; d += 1) for (let dy = 1; dy <= 3; dy += 1) px(d, dy, '#06151c');
      layer.fillRect(ex(0) - 2, Math.round(y) + 1, 2, 2, '#ffffff');
      for (let d = -6; d <= 7; d += 1) {
        px(d, lid(d), ink);
        if (d > -4) px(d, lid(d) - 1, ink);
      }
      px(8, -4, ink);
      px(8, -5, ink);
      px(7, 0, ink);
      px(6, 1, ink);
      for (let d = 0; d <= 4; d += 1) px(d, 6, L.skin.shadow, 0.6);
    }
    for (let d = 1; d <= 6; d += 1) px(d, lid(d) - 3, L.skin.shadow);
    // Straight sword brows
    for (let d = -6; d <= 11; d += 1) {
      const by = -8 - Math.round((d + 6) * 0.3);
      px(d, by, L.hair.shadow);
      if (d > -5 && d < 8) px(d, by + 1, L.hair.shadow);
      if (d > -3 && d < 4) px(d, by + 2, L.hair.mid);
    }
  }
  // Nose and mouth
  const line = (a, b, color, alpha = 1) => layer.drawLine(...P(...a), ...P(...b), color, 1, alpha);
  line([3, 3], [4, 11], L.skin.shadow);
  line([4, 11], [5, 14], L.skin.shadow);
  line([-2, 16], [2, 16], L.skin.deep);
  line([3, 15], [4, 14], L.skin.deep);
  const open = mouthOpen(t, talking);
  if (open > 0) {
    layer.fillRect(...P(-4, 23), 9, open + 1, '#5a2036');
    layer.fillRect(...P(-3, 23), 7, 1, '#ffffff');
    line([-3, 24 + open], [3, 24 + open], '#c8707a');
  } else {
    line([-6, 23], [-2, 24], '#7a3a4a');
    line([-2, 24], [2, 24], '#7a3a4a');
    line([2, 24], [6, 23], '#7a3a4a');
    line([-1, 26], [2, 26], '#e0a095');
  }

  // Crown of the head: swept up into a bound topknot
  cel(layer, [
    curve([[-24, -10], [-26, -28], [-16, -45], [0, -51], [16, -45], [26, -28], [24, -10], [20, -24], [10, -33], [1, -35], [-9, -33], [-20, -24]]),
  ], L.hair, {
    shade: [curve([[6, -50], [18, -44], [27, -28], [24, -10], [20, -24], [12, -34]])],
    light: [
      strand(P(-19, -28), P(-16, -38), P(-10, -45), P(-3, -49), 3.4),
      strand(P(-12, -33), P(-10, -40), P(-6, -45), P(-1, -48), 2),
      strand(P(13, -33), P(12, -40), P(8, -45), P(3, -49), 2),
    ],
  });
  cel(layer, [curve([[-8, -52], [-12, -62], [-7, -72], [2, -75], [10, -69], [11, -60], [7, -52]])], L.hair, {
    shade: [curve([[4, -75], [12, -68], [11, -56], [5, -52], [6, -62]])],
    light: [strand(P(-7, -58), P(-8, -64), P(-5, -70), P(1, -72), 2.6)],
  });
  cel(layer, [poly([[-26, -59], [-22, -61], [20, -57], [26, -60], [28, -56], [21, -54], [-22, -57]])], L.trim, { light: [poly([[-24, -60], [20, -57], [20, -56], [-24, -59]])] });
  cel(layer, [poly([[-10, -49], [-12, -57], [-6, -55], [0, -63], [6, -55], [12, -57], [10, -49]])], L.trim, {
    shade: [poly([[2, -62], [6, -55], [12, -57], [10, -49], [3, -49]])],
    light: [poly([[-9, -51], [-10, -55], [-6, -53], [-5, -51]])],
  });
  layer.fillRect(...P(-1, -56), 3, 4, '#7ff0cc');

  // Fringe parted off-center, and two long locks framing the face
  cel(layer, [
    strand(P(-3, -36), P(-12, -34), P(-20, -24), P(-20 + wind(3) * 0.3, -3), 10, { start: 0.5 }),
    strand(P(-4, -36), P(-9, -30), P(-12, -22), P(-11 + wind(3.3) * 0.3, -10), 7),
    strand(P(1, -36), P(9, -34), P(17, -24), P(19 + wind(3.6) * 0.3, -5), 9, { start: 0.5 }),
    strand(P(-1, -36), P(3, -30), P(5, -22), P(2 + wind(4) * 0.3, -9), 5),
    strand(P(-21, -24), P(-28, -4), P(-25 + wind(4.4) * 0.5, 26), P(-34 + wind(4.6), 62), 9),
    strand(P(21, -24), P(28, -4), P(26 + wind(5) * 0.5, 24), P(22 + wind(5.2), 58), 8),
  ], L.hair, {
    shade: [strand(P(22, -20), P(29, 0), P(27 + wind(5) * 0.5, 24), P(23 + wind(5.2), 56), 4)],
    light: [
      strand(P(-9, -34), P(-16, -28), P(-20, -20), P(-20 + wind(3) * 0.3, -9), 2.6),
      strand(P(6, -34), P(12, -29), P(16, -21), P(18 + wind(3.6) * 0.3, -11), 2.2),
      strand(P(-24, -8), P(-27, 6), P(-26 + wind(4.4) * 0.5, 26), P(-31 + wind(4.6), 48), 2.4),
    ],
  });
  return buf.compositeFrom(layer);
}

/** Full body standing at (x, y), y being the ground. About 142 px tall. */
export function drawTallFigure(buf, { x, y, look = 'han_lap', t = 0, seed = 0, talking = false, shadow = true }) {
  const L = TALL_LOOKS[look];
  const layer = new PixelBuffer(buf.width, buf.height);
  const breath = Math.sin(t * 1.8 + seed) * 0.7;
  const P = (px, py) => [x + px, y + py];
  const B = (px, py) => [x + px, y + py + breath];
  const wind = (k) => Math.sin(t * 1.6 + k) * 2.6 + Math.sin(t * 2.9 + k * 1.7) * 1.2;
  const poly = (pts, f = P) => pts.map(([a, b]) => f(a, b));
  const curve = (pts, f = P, n = 5) => smoothClosedPath(poly(pts, f), n);
  if (shadow) drawGroundShadow(buf, x - 2, y - 1, 30, 5);

  // Long hair and coat tails streaming to the left
  cel(layer, [
    strand(B(-4, -128), B(-18, -112), B(-20 + wind(0), -92), B(-40 + wind(0.5), -74 + wind(1)), 12),
    strand(B(-3, -124), B(-13, -104), B(-13 + wind(1), -82), B(-28 + wind(1.5), -60 + wind(2)), 12),
    strand(B(1, -124), B(-3, -104), B(-4 + wind(2), -84), B(-13 + wind(2.4), -58), 12),
  ], L.hair, {
    light: [strand(B(-9, -120), B(-18, -108), B(-21 + wind(0), -92), B(-36 + wind(0.5), -76 + wind(1)), 1.8)],
  });
  cel(layer, [
    curve([[-13, -112], [12, -112], [17, -70], [24, -30], [27 + wind(3), -4], [8, -2], [-16, -3], [-38 + wind(3.4), -7], [-29 + wind(3.2) * 0.5, -36], [-17, -74]], B),
  ], L.outer, {
    shade: [poly([[-12, -80], [14, -80], [24, 0], [-22, 0]], B), strand(B(-20, -62), B(-24, -42), B(-28 + wind(3.2), -24), B(-32 + wind(3.4), -6), 5)],
    light: [strand(B(-17, -70), B(-24, -48), B(-31 + wind(3.2), -28), B(-37 + wind(3.4), -9), 2)],
  });

  // Boots and the front panel of the robe
  for (const s of [-1, 1]) cel(layer, [poly([[s * 3, -9], [s * 10, -9], [s * 12, -1], [s * 2, -1]])], L.outer, { light: [poly([[s * 4, -3], [s * 11, -3], [s * 12, -1], [s * 2, -1]])] });
  const hem = wind(4) * 0.7;
  cel(layer, [poly([[-9, -84], [9, -84], [12, -56], [17 + hem, -9], [8 + hem, -5], [0 + hem, -8], [-9 + hem, -4], [-18 + hem, -9], [-12, -56]], B)], L.robe, {
    shade: [
      poly([[3, -84], [9, -84], [12, -56], [17 + hem, -5], [8 + hem, -5], [5, -50]], B),
      strand(B(-6, -78), B(-8, -56), B(-9 + hem, -30), B(-11 + hem, -6), 3.5),
    ],
    light: [strand(B(-2, -76), B(-3, -54), B(-2 + hem, -32), B(-3 + hem, -9), 2), strand(B(-9, -70), B(-12, -48), B(-14 + hem, -28), B(-16 + hem, -10), 1.6)],
    deep: [strand(B(2, -78), B(3, -54), B(4 + hem, -32), B(3 + hem, -8), 2)],
  });
  layer.drawLine(...B(-17 + hem, -11), ...B(-9 + hem, -7), L.trim.mid, 1);
  layer.drawLine(...B(-9 + hem, -7), ...B(0 + hem, -11), L.trim.mid, 1);
  layer.drawLine(...B(0 + hem, -11), ...B(8 + hem, -8), L.trim.mid, 1);
  layer.drawLine(...B(8 + hem, -8), ...B(16 + hem, -11), L.trim.mid, 1);

  // Chest, crossed collars, waist sash
  cel(layer, [poly([[-3.5, -122], [3.5, -122], [4, -113], [0, -106], [-4, -113]], B)], L.skin, { shade: [poly([[-4, -122], [4, -122], [4, -116], [-2, -117]], B)] });
  cel(layer, [poly([[-5, -115], [-15, -111], [-13, -96], [-9, -83], [9, -83], [13, -96], [15, -111], [5, -115], [0, -104]], B)], L.robe, {
    shade: [poly([[4, -113], [15, -111], [13, -96], [9, -83], [2, -83], [3, -97]], B)],
    light: [strand(B(-12, -108), B(-11, -100), B(-9, -92), B(-7, -86), 2)],
  });
  cel(layer, [poly([[-4, -116], [-6, -114], [0, -101], [6, -114], [4, -116], [0, -107]], B)], L.inner, { outline: null, shade: [poly([[4, -116], [6, -114], [0, -101], [0, -107]], B)] });
  layer.drawLine(...B(6, -114), ...B(0, -102), L.trim.shadow, 1);
  layer.drawLine(...B(-6, -114), ...B(5, -93), L.trim.mid, 1);
  layer.drawLine(...B(-7, -114), ...B(4, -93), L.trim.highlight, 1);
  cel(layer, [poly([[-9.5, -89], [9.5, -89], [10, -81], [-10, -81]], B)], L.outer, { light: [poly([[-9, -88], [4, -88], [4, -87], [-9, -87]], B)] });
  layer.fillRect(Math.round(x) - 2, Math.round(y - 87 + breath), 5, 5, L.trim.mid);
  layer.fillRect(Math.round(x) - 1, Math.round(y - 86 + breath), 3, 3, '#7ff0cc');
  // Sash ends and jade pendant
  cel(layer, [
    strand(B(4, -81), B(6, -66), B(5 + wind(5), -52), B(3 + wind(5.4), -36), 4, { start: 1 }),
  ], L.trim, {});
  layer.drawLine(...B(-6, -81), ...B(-6 + wind(6) * 0.4, -68), '#7ff0cc', 1);
  layer.fillRect(Math.round(x - 7 + wind(6) * 0.4), Math.round(y - 68 + breath), 3, 4, '#7ff0cc');

  // Left arm behind the back: only the sleeve shows
  cel(layer, [curve([[-14, -112], [-19, -106], [-22, -90], [-27 + wind(7) * 0.4, -66], [-17, -62], [-12, -76], [-11, -98]], B)], L.outer, {
    shade: [poly([[-15, -100], [-11, -98], [-12, -76], [-17, -62], [-21, -64], [-17, -82]], B)],
    light: [strand(B(-17, -108), B(-21, -96), B(-23, -82), B(-26 + wind(7) * 0.4, -68), 2)],
  });
  // Right forearm raised in a two-finger sword sign, with a deep hanging sleeve
  cel(layer, [curve([[13, -112], [19, -105], [24, -92], [27, -86], [29 + wind(8) * 0.3, -78], [30 + wind(8), -52], [21 + wind(8) * 0.8, -50], [16, -68], [12, -84], [10, -100]], B)], L.outer, {
    shade: [poly([[12, -88], [24, -80], [28 + wind(8), -50], [21 + wind(8), -50], [15, -68]], B)],
    light: [strand(B(16, -109), B(21, -100), B(24, -92), B(28, -84), 2), strand(B(27, -78), B(29, -70), B(29 + wind(8), -62), B(29 + wind(8), -54), 1.6)],
    deep: [strand(B(16, -84), B(20, -74), B(22 + wind(8) * 0.6, -64), B(24 + wind(8), -53), 2)],
  });
  layer.drawLine(...B(29 + wind(8) * 0.3, -78), ...B(30 + wind(8), -53), L.trim.mid, 1);
  cel(layer, [
    poly([[21, -87], [25, -92], [29, -90], [28, -84], [24, -82]], B),
    poly([[25, -97], [32, -97], [33, -91], [30, -88], [25, -90]], B),
    poly([[25, -110], [28.6, -110], [29, -96], [25, -96]], B),
  ], L.skin, { shade: [poly([[30, -97], [34, -97], [33, -91], [28, -84], [24, -82], [27, -88]], B)] });
  // The two fingers, the curled ones beside them, the thumb folded across
  layer.drawLine(...B(27, -108), ...B(27, -98), L.skin.shadow, 1);
  layer.drawLine(...B(30, -96), ...B(30, -92), L.skin.deep, 1);
  layer.drawLine(...B(26, -94), ...B(29, -93), L.skin.deep, 1);
  const spark = 0.6 + 0.4 * Math.sin(t * 5);
  for (const [r, a] of [[6, 0.1], [4, 0.16], [2, 0.5]]) layer.fillCircle(x + 27.5, y - 114 + breath, r, '#7ff0cc', a * spark);
  layer.fillRect(Math.round(x) + 27, Math.round(y - 115 + breath), 2, 2, '#ffffff');

  // Head
  const hy = Math.round(-131 + breath * 0.8);
  const H = (px, py) => [x + px, y + hy + py];
  cel(layer, [poly([[-6, -7], [6, -7], [7, 1], [6, 5], [3, 9], [1, 11], [-1, 11], [-4, 8], [-6, 4], [-7, 0]], H)], L.skin, {
    shade: [poly([[4, -7], [7, -7], [7, 3], [4, 9], [1, 12], [3, 6]], H), poly([[-7, -7], [7, -7], [7, -4], [-7, -4]], H)],
  });
  const dot = (px, py, w, h, color) => layer.fillRect(Math.round(x + px), Math.round(y + hy + py), w, h, color);
  if (isBlinking(t, seed)) {
    dot(-5, 2, 4, 1, L.hair.deep);
    dot(2, 2, 4, 1, L.hair.deep);
  } else {
    for (const [ex, out] of [[-5, -5], [2, 5]]) {
      dot(ex, 0, 4, 1, L.hair.deep);
      dot(ex, 1, 4, 2, '#eef3fa');
      dot(ex + 1, 1, 2, 2, L.eye);
      dot(ex + (out < 0 ? 2 : 1), 1, 1, 1, '#06151c');
      dot(out < 0 ? -6 : 6, -1, 1, 1, L.hair.deep);
    }
  }
  dot(-5, -3, 2, 1, L.hair.shadow);
  dot(-4, -2, 3, 1, L.hair.shadow);
  dot(2, -2, 3, 1, L.hair.shadow);
  dot(4, -3, 2, 1, L.hair.shadow);
  dot(1, 4, 1, 1, L.skin.shadow);
  dot(-1, 7, 3, 1 + Math.min(1, mouthOpen(t, talking)), '#8a4452');

  cel(layer, [
    curve([[-7, 0], [-9, -7], [-6, -14], [0, -17], [6, -14], [9, -7], [7, 0], [6, -6], [1, -9], [-5, -7]], H),
    curve([[-3, -16], [-4, -21], [0, -25], [4, -22], [3, -16]], H),
    strand(H(-6, -9), H(-9, -1), H(-7 + wind(9) * 0.3, 9), H(-11 + wind(9.4) * 0.6, 22), 4),
    strand(H(6, -9), H(9, -1), H(8 + wind(9.8) * 0.3, 8), H(6 + wind(10) * 0.6, 20), 3.6),
    strand(H(0, -10), H(-3, -8), H(-5, -4), H(-4, 0), 3),
  ], L.hair, {
    light: [strand(H(-6, -8), H(-5, -13), H(-2, -15), H(1, -16), 1.8), strand(H(-8, -3), H(-8.5, 3), H(-8, 9), H(-10 + wind(9.4) * 0.6, 17), 1.2)],
  });
  dot(-4, -18, 8, 3, L.trim.mid);
  dot(-4, -18, 8, 1, L.trim.highlight);
  dot(-8, -17, 16, 1, L.trim.mid);
  dot(-1, -20, 2, 2, '#7ff0cc');
  return buf.compositeFrom(layer);
}
