/**
 * Talking bust portraits, drawn on the fine 360x640 layer between the pixel art and the UI.
 * Eyes and mouth swap independently, so any eyes work with any mouth.
 * Pure function of its options: no Math.random(), no cross-frame state.
 */

import { parseHexColor } from '../palettes.mjs';
import hanLapRecoil from './figures/han-lap-recoil.mjs';
import hanLapStand from './figures/han-lap-stand.mjs';
import hanLapStrike from './figures/han-lap-strike.mjs';
import macDaiPhuRecoil from './figures/mac-dai-phu-recoil.mjs';
import macDaiPhuStand from './figures/mac-dai-phu-stand.mjs';
import macDaiPhuStrike from './figures/mac-dai-phu-strike.mjs';
import hanLap from './portraits/han-lap.mjs';
import macDaiPhu from './portraits/mac-dai-phu.mjs';
import tanTu from './portraits/tan-tu.mjs';
import { pick } from './tones.mjs';

/** Compiles the text art to colour indices (0 = transparent / unchanged). */
function compile({ label, width, height, neckY, chars, colors, outfits, base, parts }) {
  const indexOf = new Map([...chars].map((c, i) => [c, i + 1]));
  const colorOf = (c) => {
    const index = indexOf.get(c);
    if (!index || index > colors.length) throw new Error(`xianxia art "${label}": "${c}" has no colour, so it would vanish`);
    return index;
  };
  const cells = (rows, x0, y0) =>
    rows.flatMap((row, y) =>
      [...row].flatMap((c, x) => (c === '.' ? [] : [[(y0 + y) * width + x0 + x, colorOf(c)]])),
    );
  const pixels = new Uint8Array(width * height);
  for (const [at, color] of cells(base, 0, 0)) pixels[at] = color;
  const looks = ({ x, y, looks: table }) =>
    Object.fromEntries(Object.entries(table).map(([id, rows]) => [id, cells(rows, x, y)]));
  return {
    label,
    width,
    height,
    neckY,
    outfits: dress(colors.map(parseHexColor), outfits),
    pixels,
    eyes: looks(parts.eyes),
    mouth: looks(parts.mouth),
  };
}

/** One palette per outfit: the cloth entries, from index `from` on, are swapped. */
function dress(colors, { from, ...outfits } = {}) {
  const entries = Object.entries(outfits);
  if (!entries.length) return { default: colors };
  return Object.fromEntries(entries.map(([id, cloth]) => [id, [...colors.slice(0, from), ...cloth.map(parseHexColor)]]));
}

export const PORTRAITS = { tan_tu: compile(tanTu), han_lap: compile(hanLap), mac_dai_phu: compile(macDaiPhu) };

/**
 * Full figures for scenes with action, by person and pose. Every pose shares one canvas size, height
 * and ground line, so changing the pose never shifts the person.
 */
export const FIGURES = {
  han_lap: { stand: compile(hanLapStand), strike: compile(hanLapStrike), recoil: compile(hanLapRecoil) },
  mac_dai_phu: { stand: compile(macDaiPhuStand), strike: compile(macDaiPhuStrike), recoil: compile(macDaiPhuRecoil) },
};

const isBlinking = (t) => (((t + 0.9) % 2.7) + 2.7) % 2.7 < 0.12;

function mouthShape(t, rest) {
  const k = Math.sin(t * 23) + 0.7 * Math.sin(t * 37);
  if (k > 0.75) return 'open';
  return k > -0.35 || rest === 'shock' ? 'talk' : rest;
}

/**
 * @param {import('../pixel-buffer.mjs').PixelBuffer} fine 360x640 buffer
 * @param {string} id
 * @param {object} [options] `x`, `y` are the bottom centre in 180x320 pixel-art units, like every
 *   other kit call. `expression` sets both eyes and mouth; `eyes` / `mouth` override one of them.
 *   `outfit` picks the clothes for the period of the story (see the skill); the first one is the default.
 *   `flip` mirrors the bust so two people can face each other. `glow` ({ color, strength 0..1 })
 *   lights the bust from the side it faces.
 */
export function drawPortrait(
  fine,
  id,
  options,
) {
  drawTalkingArt(fine, pick(PORTRAITS, id, 'portrait'), id, options);
}

/** Same options as `drawPortrait`, plus `pose`. */
export function drawFigure(fine, id, { pose = 'stand', y = 213, ...options } = {}) {
  drawTalkingArt(fine, pick(pick(FIGURES, id, 'figure'), pose, 'figure pose'), id, { y, ...options });
}

function drawTalkingArt(
  fine,
  art,
  id,
  { x = 81.5, y = 217, t = 0, beatTime = Infinity, expression = 'neutral', eyes = expression, mouth = expression, talking = false, flip = false, glow, outfit = Object.keys(art.outfits)[0] } = {},
) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error(`xianxia portrait "${id}" requires numeric x and y`);
  }
  pick(art.eyes, eyes, 'portrait eyes');
  pick(art.mouth, mouth, 'portrait mouth');

  const { width, height, neckY } = art;
  const colors = pick(art.outfits, outfit, 'outfit');
  const light = glow && parseHexColor(glow.color);
  const pixels = art.pixels.slice();
  for (const [at, color] of art.eyes[eyes !== 'shock' && isBlinking(t) ? 'closed' : eyes]) pixels[at] = color;
  for (const [at, color] of art.mouth[talking ? mouthShape(t, mouth) : mouth]) pixels[at] = color;

  // A startled hop opens a shocked beat; breathing dips the head by one pixel
  const hop = eyes === 'shock' && beatTime < 0.24 ? Math.round(Math.sin((beatTime / 0.24) * Math.PI) * 5) : 0;
  const left = Math.round(x * 2 - width / 2);
  const top = Math.round(y * 2) - height - hop;
  const breath = Math.sin(t * 2.4) > 0 ? 1 : 0;

  const paintRows = (from, to, dy) => {
    for (let row = from; row < to; row += 1) {
      const py = top + row + dy;
      if (py < 0 || py >= fine.height) continue;
      for (let col = 0; col < width; col += 1) {
        const color = pixels[row * width + col];
        const px = left + (flip ? width - 1 - col : col);
        if (!color || px < 0 || px >= fine.width) continue;
        const at = (py * fine.width + px) * 4;
        fine.data.set(colors[color - 1], at);
        if (light) {
          const k = glow.strength * Math.min(1, (col / width) ** 2 * 1.6);
          for (let c = 0; c < 3; c += 1) fine.data[at + c] += (light[c] - fine.data[at + c]) * k;
        }
      }
    }
  };
  paintRows(neckY, height, 0);
  paintRows(0, neckY, breath);
}
