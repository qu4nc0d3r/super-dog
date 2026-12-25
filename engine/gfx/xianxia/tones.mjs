/** Shared color ramps and helpers for the xianxia asset kit. */

export const tone = (shadow, mid, highlight) => Object.freeze({ shadow, mid, highlight });

export const OUTLINE = '#0d1420';

export const T = Object.freeze({
  teal: tone('#1f5a5c', '#35908a', '#83d6bd'),
  white: tone('#8b9cc4', '#dfe8f4', '#ffffff'),
  leather: tone('#5a3a1e', '#a8713a', '#e8b96c'),
  crimson: tone('#4a1230', '#8e2146', '#d8506a'),
  lilac: tone('#5f4a9c', '#a088dc', '#ddd0ff'),
  jade: tone('#14643f', '#2fae6a', '#a4f5bc'),
  gold: tone('#a3621c', '#f0ad3e', '#fff0a8'),
  stone: tone('#3b4166', '#6d77a3', '#b3bddd'),
  bronze: tone('#5a3420', '#a8683a', '#eab270'),
  steel: tone('#4c6590', '#a6c2e4', '#ffffff'),
  moon: tone('#c9a860', '#f7e7b0', '#fffdf0'),
  fire: tone('#b02a1c', '#f7702c', '#ffd268'),
  water: tone('#1d5fa8', '#42a7ee', '#c0f0ff'),
  wood: tone('#4a2a24', '#86503a', '#c48a58'),
  leaf: tone('#1f6b34', '#4fbf4c', '#c4ff96'),
  paper: tone('#b98a3a', '#f0d070', '#fff6c0'),
  ink: tone('#17131f', '#33283f', '#6b5574'),
  cloud: tone('#8f9fcf', '#d5def5', '#ffffff'),
});

export const cycle = (v) => ((v % 1) + 1) % 1;

export function pick(table, id, what) {
  if (!Object.hasOwn(table, id)) {
    throw new Error(`Unknown xianxia ${what} "${id}" (use ${Object.keys(table).join(', ')})`);
  }
  return table[id];
}
