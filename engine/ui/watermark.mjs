/**
 * Channel copyright mark, drawn on every frame of every episode (top-right, inside SAFE_ZONE_TEXT).
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

export const CHANNEL_NAME = 'Giải Mã Quanh Ta';
export const WATERMARK_TEXT = CHANNEL_NAME.toUpperCase().normalize('NFC');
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
 */
export function drawWatermark(textCtx) {
  if (!textCtx) return;
  const { x, y, w, h } = WATERMARK_TEXT_RECT;
  const padX = 4;

  if (typeof textCtx.save === 'function') textCtx.save();
  try {
    textCtx.font = `${WATERMARK_FONT_PX}px 'VT323', monospace`;
    textCtx.textBaseline = 'top';
    textCtx.textAlign = 'left';

    const measured =
      typeof textCtx.measureText === 'function' ? textCtx.measureText(WATERMARK_TEXT)?.width : NaN;
    const textW = Math.min(
      w - padX * 2 - SPRITE_ADVANCE,
      Math.ceil(Number.isFinite(measured) ? measured : WATERMARK_TEXT.length * 5),
    );
    const boxW = SPRITE_ADVANCE + textW + padX * 2;
    const boxX = x + w - boxW;

    textCtx.fillStyle = 'rgba(8, 14, 28, 0.62)';
    textCtx.fillRect(boxX, y, boxW, h);

    const textX = boxX + padX + SPRITE_ADVANCE;
    textCtx.fillStyle = '#070b14';
    textCtx.fillText(WATERMARK_TEXT, textX + 1, y + 2, textW);
    textCtx.fillStyle = '#f8fafc';
    textCtx.fillText(WATERMARK_TEXT, textX, y + 1, textW);
    drawCopyrightSign(textCtx, boxX + padX, y + 3, '#f8fafc');
  } finally {
    if (typeof textCtx.restore === 'function') textCtx.restore();
  }
}
