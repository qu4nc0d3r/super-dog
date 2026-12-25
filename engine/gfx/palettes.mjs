/**
 * 16-bit SNES/GBA color palettes with hue-shifted 3-tone ramps and dark tinted outlines.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

function freezeTone(shadow, mid, highlight) {
  return Object.freeze({ shadow, mid, highlight });
}

function freezePalette(spec) {
  return Object.freeze({
    name: spec.name,
    bg: spec.bg,
    bgDark: spec.bgDark,
    outline: spec.outline,
    accent: spec.accent,
    hudBg: spec.hudBg,
    hudBorder: spec.hudBorder,
    tones: Object.freeze({
      primary: freezeTone(spec.tones.primary.shadow, spec.tones.primary.mid, spec.tones.primary.highlight),
      secondary: freezeTone(spec.tones.secondary.shadow, spec.tones.secondary.mid, spec.tones.secondary.highlight),
      skin: freezeTone(spec.tones.skin.shadow, spec.tones.skin.mid, spec.tones.skin.highlight),
      highlight: freezeTone(spec.tones.highlight.shadow, spec.tones.highlight.mid, spec.tones.highlight.highlight),
      danger: freezeTone(spec.tones.danger.shadow, spec.tones.danger.mid, spec.tones.danger.highlight),
    }),
  });
}

export const PALETTES = Object.freeze({
  medical_anatomy: freezePalette({
    name: 'medical_anatomy',
    bg: '#26172e',
    bgDark: '#160d1c',
    outline: '#1d1024',
    accent: '#7ce0d3',
    hudBg: '#162238',
    hudBorder: '#8be9fd',
    tones: {
      primary: { shadow: '#6b2346', mid: '#b83b5e', highlight: '#eb6b82' },
      secondary: { shadow: '#2d3a6e', mid: '#4b65a8', highlight: '#7fa1e0' },
      skin: { shadow: '#b36b58', mid: '#e29e80', highlight: '#f7cfb5' },
      highlight: { shadow: '#3d8f87', mid: '#6cc7bc', highlight: '#b8f2e6' },
      danger: { shadow: '#8c1d35', mid: '#d63447', highlight: '#ff7a70' },
    },
  }),

  cosmic_space: freezePalette({
    name: 'cosmic_space',
    bg: '#101228',
    bgDark: '#080917',
    outline: '#0b0d1f',
    accent: '#f6c667',
    hudBg: '#121a33',
    hudBorder: '#7cc6fe',
    tones: {
      primary: { shadow: '#2d2b66', mid: '#5652a8', highlight: '#9395e6' },
      secondary: { shadow: '#1c5373', mid: '#348aa7', highlight: '#7cd4e8' },
      skin: { shadow: '#8f5a3c', mid: '#cf8e55', highlight: '#f7cf8b' },
      highlight: { shadow: '#c47b2b', mid: '#f0ad4e', highlight: '#fff1b8' },
      danger: { shadow: '#7d1e4a', mid: '#c93b6b', highlight: '#f77ea3' },
    },
  }),

  tech_circuit: freezePalette({
    name: 'tech_circuit',
    bg: '#122126',
    bgDark: '#0a1317',
    outline: '#0d181c',
    accent: '#5eead4',
    hudBg: '#11242b',
    hudBorder: '#6ee7b7',
    tones: {
      primary: { shadow: '#1d544f', mid: '#2f8a7c', highlight: '#68c9b4' },
      secondary: { shadow: '#36465c', mid: '#5b7290', highlight: '#98aec9' },
      skin: { shadow: '#87512f', mid: '#c47c47', highlight: '#ebb075' },
      highlight: { shadow: '#4f8f45', mid: '#86c96b', highlight: '#ccf2a7' },
      danger: { shadow: '#8f2c2c', mid: '#d9534f', highlight: '#ff9680' },
    },
  }),

  chemistry_heat: freezePalette({
    name: 'chemistry_heat',
    bg: '#1e1624',
    bgDark: '#110c16',
    outline: '#170f1d',
    accent: '#f6a84c',
    hudBg: '#1f1b30',
    hudBorder: '#f4b860',
    tones: {
      primary: { shadow: '#96381e', mid: '#d9622b', highlight: '#f79f4a' },
      secondary: { shadow: '#2b476e', mid: '#4b78ad', highlight: '#8ab7e8' },
      skin: { shadow: '#7d6352', mid: '#b0917a', highlight: '#dec3ab' },
      highlight: { shadow: '#2d7d6e', mid: '#4eb8a0', highlight: '#9eedd5' },
      danger: { shadow: '#87182b', mid: '#cf2b3e', highlight: '#ff7066' },
    },
  }),

  nature_earth: freezePalette({
    name: 'nature_earth',
    bg: '#19261f',
    bgDark: '#0f1813',
    outline: '#141f18',
    accent: '#e8c56b',
    hudBg: '#182a24',
    hudBorder: '#a3d9a5',
    tones: {
      primary: { shadow: '#2b593c', mid: '#4d8c57', highlight: '#8cc47c' },
      secondary: { shadow: '#29546e', mid: '#4583a3', highlight: '#85c2de' },
      skin: { shadow: '#6b4733', mid: '#a3714e', highlight: '#d6a57a' },
      highlight: { shadow: '#a67b2e', mid: '#d9b04c', highlight: '#f7e194' },
      danger: { shadow: '#7d2a2a', mid: '#bd483e', highlight: '#eb836e' },
    },
  }),

  xianxia_jade: freezePalette({
    name: 'xianxia_jade',
    bg: '#12283a',
    bgDark: '#0a1622',
    outline: '#0d1420',
    accent: '#f2cf7a',
    hudBg: '#122a34',
    hudBorder: '#8fe6c4',
    tones: {
      primary: { shadow: '#1f5a5c', mid: '#35908a', highlight: '#83d6bd' },
      secondary: { shadow: '#5f4a9c', mid: '#a088dc', highlight: '#ddd0ff' },
      skin: { shadow: '#d98a78', mid: '#f5bd9c', highlight: '#ffe0c2' },
      highlight: { shadow: '#a3621c', mid: '#f0ad3e', highlight: '#fff0a8' },
      danger: { shadow: '#6a1534', mid: '#b32a4a', highlight: '#f0687a' },
    },
  }),
});

export const PALETTE_NAMES = Object.freeze(Object.keys(PALETTES));

/**
 * Resolves a palette by preset name or returns a custom palette object.
 * @param {string|object|null|undefined} nameOrObj
 * @returns {object}
 */
export function getPalette(nameOrObj) {
  if (nameOrObj == null) {
    return PALETTES.medical_anatomy;
  }
  if (typeof nameOrObj === 'string') {
    const pal = PALETTES[nameOrObj];
    if (!pal) {
      throw new Error(`Unknown palette "${nameOrObj}". Valid palettes: ${PALETTE_NAMES.join(', ')}`);
    }
    return pal;
  }
  if (typeof nameOrObj === 'object') {
    return nameOrObj;
  }
  throw new Error(`Invalid palette argument: ${typeof nameOrObj}`);
}

const TRANSPARENT_RGBA = Object.freeze([0, 0, 0, 0]);
const HEX_CACHE = new Map();

function clampByte(n) {
  const v = Math.round(Number(n) || 0);
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v;
}

/**
 * Parses a hex color string (#rgb, #rgba, #rrggbb, #rrggbbaa), RGBA tuple, or object
 * into a 4-element [r, g, b, a] tuple with values in 0..255.
 * @param {string|number[]|Uint8ClampedArray|object|null|undefined} color
 * @returns {readonly [number, number, number, number]}
 */
export function parseHexColor(color) {
  if (color == null || color === '' || color === 'transparent') {
    return TRANSPARENT_RGBA;
  }
  if (Array.isArray(color) || ArrayBuffer.isView(color)) {
    return [
      clampByte(color[0]),
      clampByte(color[1]),
      clampByte(color[2]),
      color.length > 3 ? clampByte(color[3]) : 255,
    ];
  }
  if (typeof color === 'object') {
    return [
      clampByte(color.r),
      clampByte(color.g),
      clampByte(color.b),
      color.a !== undefined ? clampByte(color.a) : 255,
    ];
  }
  if (typeof color !== 'string') {
    throw new Error(`Unsupported color value: ${String(color)}`);
  }

  const cached = HEX_CACHE.get(color);
  if (cached) return cached;

  const trimmed = color.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'transparent') {
    return TRANSPARENT_RGBA;
  }

  const raw = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  let r;
  let g;
  let b;
  let a = 255;

  if (raw.length === 3 || raw.length === 4) {
    if (!/^[0-9a-fA-F]{3,4}$/.test(raw)) {
      throw new Error(`Invalid hex color: "${color}"`);
    }
    r = parseInt(raw[0] + raw[0], 16);
    g = parseInt(raw[1] + raw[1], 16);
    b = parseInt(raw[2] + raw[2], 16);
    if (raw.length === 4) {
      a = parseInt(raw[3] + raw[3], 16);
    }
  } else if (raw.length === 6 || raw.length === 8) {
    if (!/^[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?$/.test(raw)) {
      throw new Error(`Invalid hex color: "${color}"`);
    }
    r = parseInt(raw.slice(0, 2), 16);
    g = parseInt(raw.slice(2, 4), 16);
    b = parseInt(raw.slice(4, 6), 16);
    if (raw.length === 8) {
      a = parseInt(raw.slice(6, 8), 16);
    }
  } else {
    throw new Error(`Invalid hex color: "${color}"`);
  }

  const tuple = Object.freeze([r, g, b, a]);
  if (HEX_CACHE.size < 2048) {
    HEX_CACHE.set(color, tuple);
  }
  return tuple;
}

/**
 * Formats an RGB triplet as a lowercase #rrggbb hex string.
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {string}
 */
export function rgbaToHex(r, g, b) {
  const toHex = (n) => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
