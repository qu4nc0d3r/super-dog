/**
 * Channel copyright mark, drawn on every frame of every episode (top-right, inside SAFE_ZONE_TEXT).
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

/** Channels an episode can be published on, chosen with `channel` in its meta.json. */
export const CHANNELS = Object.freeze({
  giai_ma_quanh_ta: 'Giải Mã Quanh Ta',
  donghua: 'Thế Giới Donghua',
});
export const DEFAULT_CHANNEL = 'giai_ma_quanh_ta';
export const CHANNEL_NAME = CHANNELS[DEFAULT_CHANNEL];
export const WATERMARK_TEXT = CHANNEL_NAME.toUpperCase().normalize('NFC');

/** Upper-case mark for a channel key; a missing key means the default channel. */
export function watermarkTextFor(channel) {
  const key = channel ?? DEFAULT_CHANNEL;
  if (!Object.hasOwn(CHANNELS, key)) {
    throw new Error(`Unknown channel "${key}". Valid channels: ${Object.keys(CHANNELS).join(', ')}`);
  }
  return CHANNELS[key].toUpperCase().normalize('NFC');
}

export const WATERMARK_FONT_PX = 12;

/** Area reserved for the mark in 360x640 text space. Callout labels are kept out of it. */
export const WATERMARK_TEXT_RECT = Object.freeze({ x: 200, y: 64, w: 104, h: 14 });

/** Hand-drawn © (the 12px VT323 glyph is too small to tell from "@"). */
const COPYRIGHT_SPRITE = Object.freeze([
  '..#####..',
  '.#.....#.',
  '#..###..#',
  '#.#...#.#',
  '#.#.....#',
  '#.#...#.#',
  '#..###..#',
  '.#.....#.',
  '..#####..',
]);
const SPRITE_ADVANCE = 12;

function drawCopyrightSign(textCtx, x, y, color) {
  textCtx.fillStyle = color;
  COPYRIGHT_SPRITE.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx += 1) {
      if (row[dx] === '#') textCtx.fillRect(x + dx, y + dy, 1, 1);
    }
  });
}

/**
 * @param {CanvasRenderingContext2D} textCtx
 * @param {string} [channel] key of CHANNELS
 */
export function drawWatermark(textCtx, channel) {
  if (!textCtx) return;
  const text = watermarkTextFor(channel);
  const { x, y, w, h } = WATERMARK_TEXT_RECT;
  const padX = 4;

  if (typeof textCtx.save === 'function') textCtx.save();
  try {
    textCtx.font = `${WATERMARK_FONT_PX}px 'VT323', monospace`;
    textCtx.textBaseline = 'top';
    textCtx.textAlign = 'left';

    const measured =
      typeof textCtx.measureText === 'function' ? textCtx.measureText(text)?.width : NaN;
    const textW = Math.min(
      w - padX * 2 - SPRITE_ADVANCE,
      Math.ceil(Number.isFinite(measured) ? measured : text.length * 5),
    );
    const boxW = SPRITE_ADVANCE + textW + padX * 2;
    const boxX = x + w - boxW;

    textCtx.fillStyle = 'rgba(8, 14, 28, 0.62)';
    textCtx.fillRect(boxX, y, boxW, h);

    const textX = boxX + padX + SPRITE_ADVANCE;
    textCtx.fillStyle = '#070b14';
    textCtx.fillText(text, textX + 1, y + 2, textW);
    textCtx.fillStyle = '#f8fafc';
    textCtx.fillText(text, textX, y + 1, textW);
    drawCopyrightSign(textCtx, boxX + padX, y + 3, '#f8fafc');
  } finally {
    if (typeof textCtx.restore === 'function') textCtx.restore();
  }
}
