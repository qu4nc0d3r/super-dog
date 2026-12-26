/**
 * The cast for "Phàm Nhân Tu Tiên" commentary. Original costume designs on the shared character
 * rig, not copied from the animated, live-action, or cover art versions.
 */

import { drawCharacter } from '../characters.mjs';
import { drawFlyingSword } from './props.mjs';
import { OUTLINE, T, pick, tone } from './tones.mjs';

const WHITE_HAIR = tone('#7f8bb0', '#ccd5ea', '#ffffff');
const GREY_HAIR = tone('#3a3a50', '#6c6c86', '#a9abc0');
const PALE = tone('#9a7a94', '#dcc0cc', '#fbe9ee');

export const CAST = Object.freeze({
  han_lap: {
    label: 'Hàn Lập',
    look: { hairStyle: 'topknot', hair: 'black', top: tone('#1c3a72', '#2f62a8', '#7ab0e0'), bottom: tone('#4a7a98', '#8fc0da', '#dff2fb'), sash: T.gold, accent: T.gold, iris: '#2f8a6a' },
  },
  nam_cung_uyen: {
    label: 'Nam Cung Uyển',
    look: { hairStyle: 'long', hair: 'black', top: tone('#8a7cc0', '#d9d2f6', '#ffffff'), bottom: T.lilac, sash: T.lilac, accent: T.steel, ornament: 'moon', mark: '#d8506a', iris: '#6a5cd0' },
  },
  mac_dai_phu: {
    label: 'Mặc đại phu',
    look: { hairStyle: 'topknot', hair: GREY_HAIR, skin: 'tan', top: tone('#4d3a26', '#86683e', '#c4a468'), bottom: T.paper, sash: T.ink, accent: T.bronze, beard: 'goatee', iris: '#8a5a20' },
  },
  truong_lao: {
    label: 'Trưởng lão',
    look: { hairStyle: 'topknot', hair: WHITE_HAIR, top: tone('#26346e', '#4560ae', '#8fb0ee'), sash: T.gold, beard: 'long', iris: '#3a62b8' },
  },
  de_tu: {
    label: 'Đệ tử tông môn',
    look: { hairStyle: 'topknot', hair: 'brown', top: tone('#7f94b8', '#ccdcec', '#ffffff'), bottom: T.water, sash: T.water, accent: T.water, iris: '#2f6cb8' },
  },
  ma_tu: {
    label: 'Ma tu',
    look: { hairStyle: 'long', hair: 'red', skin: PALE, top: tone('#1d1026', '#472048', '#94406c'), bottom: T.crimson, sash: T.crimson, accent: T.crimson, ornament: 'horns', mark: '#ff3a5a', iris: '#ff3a4a' },
  },
});

export function drawPerson(buf, id, options = {}) {
  const { look } = pick(CAST, id, 'person');
  return drawCharacter(buf, { outfit: 'robe', outlineHex: OUTLINE, ...look, ...options });
}

/** A person riding a flying sword at (x, y); y is the blade under the feet. */
export function drawFlyingPerson(buf, id, { x, y, t = 0, seed = 0, view = 'right', swordTone, ...options }) {
  const bob = Math.round(Math.sin(t * 3 + seed) * 2);
  const dir = view === 'left' ? -1 : 1;
  for (let i = 0; i < 9; i += 1) {
    const back = 34 + i * 7 + ((t * 60 + i * 5) % 7);
    buf.fillRect(Math.round(x - dir * back), y + bob + (i % 3) - 1, 6, 1, '#d8fff0', 0.8 - i * 0.08);
  }
  drawFlyingSword(buf, { x, y: y + bob, t, angle: dir > 0 ? 0 : Math.PI, tone: swordTone });
  return drawPerson(buf, id, { pose: 'seal', ...options, x, y: y + bob - 1, t, seed, view, shadow: false });
}
