/**
 * 16-bit JRPG dialogue box renderer with locked Vietnamese pixel typography,
 * NFC-aware line wrapping, overflow detection, and surrogate-safe typewriter slicing.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import { clamp } from '../core/easing.mjs';
import { getPalette } from '../gfx/palettes.mjs';

/** Locked font size in 360x640 text space (upscales exact 3x to 36px on 1080x1920). */
export const DIALOGUE_FONT_PX = 12;

/** Locked line height in 360x640 text space (gives stacked Vietnamese diacritics ample room). */
export const DIALOGUE_LINE_HEIGHT = 16;

/** Maximum Unicode code points allowed per wrapped dialogue line. */
export const MAX_DIALOGUE_CHARS_PER_LINE = 26;

/** Maximum lines allowed inside the JRPG dialogue box before flagging overflow. */
export const MAX_DIALOGUE_LINES = 3;

/**
 * Dialogue box rectangle in 360x640 text space.
 * Strictly inside SAFE_ZONE_TEXT ({ left: 16, top: 60, right: 306, bottom: 500 }):
 * x=18 (>=16), y=434 (>=60), y+h=498 (<=500). With its 2px shadow it ends at x=284,
 * left of the Reel button column (REEL_BUTTONS_TEXT).
 */
export const DIALOGUE_BOX_TEXT_RECT = Object.freeze({
  x: 18,
  y: 434,
  w: 264,
  h: 64,
});

function codePointLength(str) {
  return Array.from(str).length;
}

function splitOversizedWord(word, maxLen) {
  const chars = Array.from(word);
  const chunks = [];
  for (let i = 0; i < chars.length; i += maxLen) {
    chunks.push(chars.slice(i, i + maxLen).join(''));
  }
  return chunks;
}

/**
 * Word-wraps dialogue text into lines bounded by `maxCharsPerLine` Unicode code points
 * (normalized to NFC so Vietnamese diacritics count as 1 character per syllable glyph).
 *
 * @param {string} text
 * @param {number} [maxCharsPerLine=MAX_DIALOGUE_CHARS_PER_LINE]
 * @returns {{ lines: string[], overflows: boolean }}
 */
export function wrapDialogueText(text, maxCharsPerLine = MAX_DIALOGUE_CHARS_PER_LINE) {
  if (text == null) {
    return { lines: [], overflows: false };
  }

  const normalized = String(text).normalize('NFC');
  if (normalized.trim().length === 0) {
    return { lines: [], overflows: false };
  }

  const limit = Math.max(1, Math.floor(Number(maxCharsPerLine) || MAX_DIALOGUE_CHARS_PER_LINE));
  const paragraphs = normalized.split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (trimmed.length === 0) {
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const rawWord of words) {
      const chunks = codePointLength(rawWord) > limit ? splitOversizedWord(rawWord, limit) : [rawWord];

      for (const word of chunks) {
        if (currentLine.length === 0) {
          currentLine = word;
        } else if (codePointLength(currentLine) + 1 + codePointLength(word) <= limit) {
          currentLine = `${currentLine} ${word}`;
        } else {
          lines.push(currentLine);
          currentLine = word;
        }
      }
    }

    if (currentLine.length > 0) {
      lines.push(currentLine);
    }
  }

  return {
    lines,
    overflows: lines.length > MAX_DIALOGUE_LINES,
  };
}

/**
 * Slices text by Unicode code points for deterministic typewriter reveal without ever
 * splitting UTF-16 surrogate pairs. Marks `complete: true` when `progress >= 0.999`.
 *
 * @param {string} text
 * @param {number} progress - Normalized progress in [0, 1].
 * @returns {{ visibleText: string, complete: boolean }}
 */
export function sliceTypewriterText(text, progress) {
  const str = text == null ? '' : String(text);
  const chars = Array.from(str);
  if (chars.length === 0) {
    return { visibleText: '', complete: true };
  }

  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
  if (p >= 0.999) {
    return { visibleText: str, complete: true };
  }
  if (p <= 0) {
    return { visibleText: '', complete: false };
  }

  const count = Math.floor(p * chars.length);
  return {
    visibleText: chars.slice(0, count).join(''),
    complete: false,
  };
}

/**
 * Draws the 16-bit JRPG dialogue box on the 360x640 text canvas using locked
 * `12px 'Fusion Pixel'`, double pixel border (white outer + cyan inner), dark navy-teal
 * gradient fill, pixel drop shadow, and blinking golden `▼` completion indicator.
 *
 * @param {CanvasRenderingContext2D} textCtx
 * @param {{ text?: string, progress?: number, t?: number, palette?: string|object|null }} [options]
 */
export function drawDialogueBox(
  textCtx,
  { text = '', progress = 1, t = 0, palette = null } = {},
) {
  if (!textCtx) return;

  const wrapped = wrapDialogueText(text, MAX_DIALOGUE_CHARS_PER_LINE);
  if (wrapped.lines.length === 0) {
    return;
  }

  const pal = getPalette(palette);
  const displayLines = wrapped.lines.slice(0, MAX_DIALOGUE_LINES);
  const joinedText = displayLines.join(' ');
  const { visibleText, complete } = sliceTypewriterText(joinedText, progress);

  const { x, y, w, h } = DIALOGUE_BOX_TEXT_RECT;
  const outerBorder = '#f8fafc';
  const grooveColor = pal.outline || '#0b1020';
  const innerBorder = pal.hudBorder || '#7ce0ff';

  if (typeof textCtx.save === 'function') textCtx.save();
  try {
    // 1. Crisp 2px pixel drop shadow (x+w+2 = 284, y+h+2 = 500 <= SAFE_ZONE_TEXT.bottom)
    textCtx.fillStyle = 'rgba(5, 8, 18, 0.76)';
    textCtx.fillRect(x + 2, y + 2, w, h);

    // 2. Dark navy-teal gradient interior fill
    let fillStyle = pal.hudBg || '#122138';
    if (typeof textCtx.createLinearGradient === 'function') {
      const grad = textCtx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, pal.hudBg || '#172a46');
      grad.addColorStop(0.55, '#0e1b30');
      grad.addColorStop(1, '#081120');
      fillStyle = grad;
    }
    textCtx.fillStyle = fillStyle;
    textCtx.fillRect(x + 2, y + 2, w - 4, h - 4);

    // Subtle 1px inner top highlight sheen for 16-bit panel depth
    textCtx.fillStyle = 'rgba(139, 233, 253, 0.16)';
    textCtx.fillRect(x + 5, y + 5, w - 10, 1);

    // 3. Outer 2px crisp white pixel border with beveled 1px SNES corners
    textCtx.fillStyle = outerBorder;
    textCtx.fillRect(x + 1, y, w - 2, 2); // top
    textCtx.fillRect(x + 1, y + h - 2, w - 2, 2); // bottom
    textCtx.fillRect(x, y + 1, 2, h - 2); // left
    textCtx.fillRect(x + w - 2, y + 1, 2, h - 2); // right

    // 4. 1px dark separator groove between outer and inner borders
    textCtx.fillStyle = grooveColor;
    textCtx.fillRect(x + 2, y + 2, w - 4, 1);
    textCtx.fillRect(x + 2, y + h - 3, w - 4, 1);
    textCtx.fillRect(x + 2, y + 2, 1, h - 4);
    textCtx.fillRect(x + w - 3, y + 2, 1, h - 4);

    // 5. Inner 1px cyan pixel border
    textCtx.fillStyle = innerBorder;
    textCtx.fillRect(x + 3, y + 3, w - 6, 1);
    textCtx.fillRect(x + 3, y + h - 4, w - 6, 1);
    textCtx.fillRect(x + 3, y + 3, 1, h - 6);
    textCtx.fillRect(x + w - 4, y + 3, 1, h - 6);

    // Classic JRPG inner corner rivets
    textCtx.fillStyle = outerBorder;
    textCtx.fillRect(x + 4, y + 4, 1, 1);
    textCtx.fillRect(x + w - 5, y + 4, 1, 1);
    textCtx.fillRect(x + 4, y + h - 5, 1, 1);
    textCtx.fillRect(x + w - 5, y + h - 5, 1, 1);

    // 6. Locked 12px 'Fusion Pixel' typewriter text (pre-wrapped so words never jump mid-typing)
    textCtx.font = `${DIALOGUE_FONT_PX}px 'Fusion Pixel', monospace`;
    textCtx.textBaseline = 'top';
    textCtx.textAlign = 'left';

    let remaining = Array.from(visibleText).length;
    const textX = x + 12;
    const textStartY = y + 9;

    for (let i = 0; i < displayLines.length; i += 1) {
      if (remaining <= 0) break;
      const lineChars = Array.from(displayLines[i]);
      const take = Math.min(remaining, lineChars.length);
      const renderedLine = lineChars.slice(0, take).join('');
      const ly = textStartY + i * DIALOGUE_LINE_HEIGHT;

      textCtx.fillStyle = '#070b14';
      textCtx.fillText(renderedLine, textX + 1, ly + 1);
      textCtx.fillStyle = '#f8fafc';
      textCtx.fillText(renderedLine, textX, ly);

      remaining -= lineChars.length + 1;
    }

    // 7. Blinking golden ▼ prompt when typewriter completes
    const safeT = Number.isFinite(t) ? t : 0;
    const blinkOn = Math.floor(safeT * 2.5) % 2 === 0;
    if (complete && blinkOn) {
      const bounceY = Math.floor(safeT * 5) % 2;
      const ix = x + w - 16;
      const iy = y + h - 17 + bounceY;

      textCtx.fillStyle = '#1a1204';
      textCtx.fillText('▼', ix + 1, iy + 1);
      textCtx.fillStyle = '#ffd166';
      textCtx.fillText('▼', ix, iy);
    }
  } finally {
    if (typeof textCtx.restore === 'function') textCtx.restore();
  }
}
