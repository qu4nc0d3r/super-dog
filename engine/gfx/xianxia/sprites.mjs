/**
 * Small full-body game sprites on the 180x320 pixel-art grid, for action and story scenes.
 * Pure function of its options: no Math.random(), no cross-frame state.
 */

import { parseHexColor } from '../palettes.mjs';
import hanLap from './sprites/han-lap.mjs';
import tanTu from './sprites/tan-tu.mjs';
import { FRAME_SIZE, makeFrame, readLook } from './sprite-maker.mjs';
import { cycle, pick } from './tones.mjs';

/** Turns text frames into colour indices (0 = empty) and one palette per outfit. */
function compile({ label, anchor, colors, outfits, frames }) {
  const keys = Object.keys(colors);
  const indexOf = new Map(keys.map((key, i) => [key, i + 1]));
  const width = Object.values(frames)[0][0].length;
  const height = Object.values(frames)[0].length;
  const pixels = Object.fromEntries(Object.entries(frames).map(([id, rows]) => {
    const cells = [...rows.join('')].map((c) => (c === '.' ? 0 : indexOf.get(c)));
    if (cells.includes(undefined) || cells.length !== width * height) throw new Error(`xianxia sprite "${label}" frame ${id} is broken`);
    return [id, Uint8Array.from(cells)];
  }));
  const dressed = Object.fromEntries(Object.entries(outfits).map(([id, cloth]) => [id, keys.map((key) => parseHexColor(cloth[key] ?? colors[key]))]));
  return { label, anchor, width, height, outfits: dressed, frame: (id, outfit) => ({ cells: pixels[id], colors: dressed[outfit] }) };
}

/** A person drawn from a description (see sprite-maker.mjs). `outfits` holds changes of clothes per period. */
function describe({ label = 'Nhân vật mới', outfits = { default: {} }, ...person }) {
  const looks = Object.fromEntries(Object.entries(outfits).map(([id, cloth]) => [id, readLook({ ...person, ...cloth })]));
  const drawn = new Map(); // frames are drawn once, always the same for the same description
  return {
    label,
    ...FRAME_SIZE,
    outfits: looks,
    frame(id, outfit) {
      const key = `${outfit}/${id}`;
      if (!drawn.has(key)) {
        const colors = [];
        const indexOf = new Map();
        const cells = Uint8Array.from(makeFrame(looks[outfit], id), (hex) => {
          if (!hex) return 0;
          if (!indexOf.has(hex)) indexOf.set(hex, colors.push(parseHexColor(hex)));
          return indexOf.get(hex);
        });
        drawn.set(key, { cells, colors });
      }
      return drawn.get(key);
    },
  };
}

export const SPRITES = {
  han_lap: compile(hanLap),
  tan_tu: compile(tanTu),
  mac_dai_phu: describe({
    label: 'Mặc đại phu', build: 'gia', hairColor: 'xam', beard: 'de', color: 'than', inner: 'do', belt: 'do',
    trim: ['#e8b878', '#b87c48', '#84502c', '#54301f'],
  }),
};

const described = new Map();
function artOf(who) {
  if (who === null || typeof who !== 'object') return pick(SPRITES, who, 'sprite');
  const key = JSON.stringify(who);
  if (!described.has(key)) described.set(key, describe(who));
  return described.get(key);
}

const step = (prefix, k, count) => `${prefix}${Math.min(count - 1, Math.floor(k * count))}`;
const flutter = (prefix, t) => `${prefix}${1 + (Math.floor(t * 7) % 2)}`;

/** Which frame a pose shows. `p` runs a one-shot pose from start (0) to finish (1). */
export const SPRITE_POSES = {
  stand: (t) => (cycle(t / 2.3) > 0.94 ? 'blink' : `idle${Math.floor(cycle(t) * 4)}`),
  talk: (t) => ['idle0', 'rise2', 'idle2', 'rise2'][Math.floor(cycle(t * 0.6) * 4)],
  walk: (t) => `walk${Math.floor(cycle(t * 1.3) * 8)}`,
  charge: (t, p) => step('charge', p, 4),
  strike: (t, p) => (p < 0.06 ? 'strike0' : p < 0.8 ? flutter('strike', t) : p < 1 ? step('back', (p - 0.8) / 0.2, 3) : SPRITE_POSES.stand(t)),
  recoil: (t, p) => (p < 0.06 ? 'hit0' : p < 0.7 ? flutter('hit', t) : p < 1 ? step('rise', (p - 0.7) / 0.3, 3) : SPRITE_POSES.stand(t)),
};

/**
 * @param {import('../pixel-buffer.mjs').PixelBuffer} buf 180x320 buffer
 * @param {string|object} who an id from SPRITES, or a description of a new person (keys in sprite-maker.mjs)
 * @param {object} [options] `x`, `y` are the feet; `ground` keeps the shadow down when `y` lifts the
 *   person. `progress` 0..1 plays `charge`, `strike` and `recoil`; the default holds the pose.
 *   `glow` ({ color, strength 0..1 }) is a halo of light, `flash` 0..1 whitens the person when hit.
 */
export function drawSprite(
  buf,
  who,
  { x = 81, y = 211, ground = y, t = 0, pose = 'stand', progress = 0.5, outfit, flip = false, glow, flash = 0 } = {},
) {
  const art = artOf(who);
  if (![x, y, ground, progress].every(Number.isFinite)) throw new Error(`xianxia sprite "${art.label}" requires numeric x, y, ground and progress`);
  const clothes = outfit ?? Object.keys(art.outfits)[0];
  pick(art.outfits, clothes, 'outfit');
  const { cells, colors } = art.frame(pick(SPRITE_POSES, pose, 'sprite pose')(t, Math.min(1, Math.max(0, progress))), clothes);
  const { width, height, anchor } = art;
  const [px, py] = [Math.round(x), Math.round(y)];

  for (let row = -3; row <= 3; row += 1) {
    const half = Math.round(15 * Math.sqrt(1 - (row / 4) ** 2));
    buf.fillRect(px - half, Math.round(ground) + row, half * 2, 1, '#1c1440', 0.32);
  }

  const at = (col, row) => (col < 0 || row < 0 || col >= width || row >= height ? 0 : cells[row * width + col]);
  const put = (col, row, color, alpha) => buf.blendPixel(px + (flip ? anchor[0] - col : col - anchor[0]), py + row - anchor[1], color, alpha);
  const halo = glow?.strength > 0;
  for (let row = -2; row < height + 2; row += 1) {
    for (let col = -2; col < width + 2; col += 1) {
      const color = at(col, row);
      if (color) {
        put(col, row, colors[color - 1], 1);
        if (flash > 0) put(col, row, '#ffffff', flash);
      } else if (halo) {
        const near = at(col + 1, row) || at(col - 1, row) || at(col, row + 1) || at(col, row - 1);
        const far = near || at(col + 2, row) || at(col - 2, row) || at(col, row + 2) || at(col, row - 2)
          || at(col + 1, row + 1) || at(col - 1, row + 1) || at(col + 1, row - 1) || at(col - 1, row - 1);
        if (far) put(col, row, glow.color, glow.strength * (near ? 1 : 0.45));
      }
    }
  }
}
