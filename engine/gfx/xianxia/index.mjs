/**
 * Xianxia asset kit for "Phàm Nhân Tu Tiên" commentary episodes.
 *
 *   const kit = createXianxiaKit(state);      // inside draw(buf, state)
 *   kit.backdrop('dong_phu');
 *   kit.prop('binh_nho', { x: 118, y: 160 });
 *   kit.person('han_lap', { x: 48, y: 213, pose: 'cast', talking: state.isSpeaking });
 *   kit.portrait('tan_tu', { expression: 'smile', talking: state.isSpeaking }); // close-up narrator
 *   kit.portrait('han_lap', { x: 126, flip: true }); // second bust, facing the first
 *   kit.soulStream({ x: 52, y: 150, x2: 104, y2: 140, reach: 1 }); // drawn over the busts
 *   kit.vignette();
 *
 * `t` and `seed` come from `state`; pass either to override it.
 */

import { BACKDROPS, drawVignette } from './backdrops.mjs';
import { CAST, drawFlyingPerson, drawPerson } from './cast.mjs';
import { EFFECTS, drawSoulStream } from './effects.mjs';
import { PORTRAITS, drawPortrait } from './portraits.mjs';
import { PROPS, drawPropWithOpacity } from './props.mjs';
import { pick } from './tones.mjs';

export { BACKDROPS, CAST, EFFECTS, PORTRAITS, PROPS };
export { REALMS, realmMeter, realmValue } from './realms.mjs';
export { T as XIANXIA_TONES } from './tones.mjs';

function requirePosition(what, id, { x, y }) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error(`xianxia ${what} "${id}" requires numeric x and y`);
  }
}

export function createXianxiaKit({ buf, fineLayer, t = 0, beatTime, seed = 'xianxia' }) {
  if (!buf) throw new Error('createXianxiaKit requires a state with a PixelBuffer');
  const portraitLayer = (what) => {
    if (typeof fineLayer !== 'function') throw new Error(`kit.${what} requires a state with fineLayer()`);
    return fineLayer();
  };
  return {
    backdrop(id, options = {}) {
      pick(BACKDROPS, id, 'backdrop').draw(buf, { t, seed, ...options });
    },
    person(id, options) {
      drawPerson(buf, id, { t, ...options });
    },
    flying(id, options) {
      drawFlyingPerson(buf, id, { t, ...options });
    },
    portrait(id, options) {
      drawPortrait(portraitLayer('portrait'), id, { t, beatTime, ...options });
    },
    soulStream(options) {
      drawSoulStream(portraitLayer('soulStream'), { t, seed, ...options });
    },
    prop(id, options) {
      const { draw } = pick(PROPS, id, 'prop');
      requirePosition('prop', id, options ?? {});
      drawPropWithOpacity(buf, draw, { t, ...options });
    },
    effect(id, options) {
      const { draw } = pick(EFFECTS, id, 'effect');
      requirePosition('effect', id, options ?? {});
      draw(buf, { t, seed, ...options });
    },
    vignette() {
      drawVignette(buf);
    },
  };
}
