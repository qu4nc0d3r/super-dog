/**
 * Top-left 16-bit RPG HUD renderer (time progression badge + segmented status meters).
 * Anchored strictly inside SAFE_ZONE_TEXT top-left (x=18, y=64) using 16px 'VT323'.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import { clamp } from '../core/easing.mjs';
import { getPalette } from '../gfx/palettes.mjs';
import { SAFE_ZONE_TEXT } from './safe-zone.mjs';
import { DIALOGUE_BOX_TEXT_RECT } from './dialogue.mjs';

export const HUD_ORIGIN_TEXT = Object.freeze({ x: 18, y: 64 });
export const HUD_FONT_PX = 16;

function measureTextWidth(textCtx, text, fallbackCharWidth = 7) {
  if (typeof textCtx.measureText === 'function') {
    const measured = textCtx.measureText(text)?.width;
    if (typeof measured === 'number' && Number.isFinite(measured) && measured > 0) {
      return measured;
    }
  }
  return Array.from(String(text)).length * fallbackCharWidth;
}

function drawRightTriangle(textCtx, x, y, color) {
  textCtx.fillStyle = color;
  textCtx.fillRect(x, y, 1, 7);
  textCtx.fillRect(x + 1, y + 1, 1, 5);
  textCtx.fillRect(x + 2, y + 2, 1, 3);
  textCtx.fillRect(x + 3, y + 3, 1, 1);
}

function drawLeftTriangle(textCtx, x, y, color) {
  textCtx.fillStyle = color;
  textCtx.fillRect(x + 3, y, 1, 7);
  textCtx.fillRect(x + 2, y + 1, 1, 5);
  textCtx.fillRect(x + 1, y + 2, 1, 3);
  textCtx.fillRect(x, y + 3, 1, 1);
}

function drawHudIcon(textCtx, icon, x, y, accentColor) {
  const shadowColor = '#070b14';
  if (icon === 'ff') {
    drawRightTriangle(textCtx, x + 1, y + 1, shadowColor);
    drawRightTriangle(textCtx, x + 6, y + 1, shadowColor);
    drawRightTriangle(textCtx, x, y, accentColor);
    drawRightTriangle(textCtx, x + 5, y, accentColor);
    return 11;
  }
  if (icon === 'rewind') {
    drawLeftTriangle(textCtx, x + 1, y + 1, shadowColor);
    drawLeftTriangle(textCtx, x + 6, y + 1, shadowColor);
    drawLeftTriangle(textCtx, x, y, accentColor);
    drawLeftTriangle(textCtx, x + 5, y, accentColor);
    return 11;
  }
  if (icon === 'pause') {
    textCtx.fillStyle = shadowColor;
    textCtx.fillRect(x + 1, y + 1, 2, 7);
    textCtx.fillRect(x + 5, y + 1, 2, 7);
    textCtx.fillStyle = accentColor;
    textCtx.fillRect(x, y, 2, 7);
    textCtx.fillRect(x + 4, y, 2, 7);
    return 8;
  }
  if (icon === 'clock') {
    textCtx.fillStyle = shadowColor;
    textCtx.fillRect(x + 1, y + 1, 7, 7);
    textCtx.fillStyle = accentColor;
    textCtx.fillRect(x + 1, y, 5, 1);
    textCtx.fillRect(x + 1, y + 6, 5, 1);
    textCtx.fillRect(x, y + 1, 1, 5);
    textCtx.fillRect(x + 6, y + 1, 1, 5);
    textCtx.fillRect(x + 3, y + 2, 1, 2);
    textCtx.fillRect(x + 3, y + 3, 2, 1);
    return 9;
  }
  // Default: 'play'
  drawRightTriangle(textCtx, x + 1, y + 1, shadowColor);
  drawRightTriangle(textCtx, x, y, accentColor);
  return 6;
}

/**
 * Draws the top-left 16-bit RPG HUD (time progression pill + animated segmented meters)
 * onto the 360x640 text canvas. A meter with `stages` names the current stage instead of a
 * percentage and is divided at the stage boundaries.
 *
 * @param {CanvasRenderingContext2D} textCtx
 * @param {{ hudTime?: { icon?: string, label?: string }|null, meters?: Array<{ label?: string, value?: number, from?: number, color?: string, stages?: string[] }>, palette?: string|object|null }} [options]
 */
export function drawHud(
  textCtx,
  { hudTime = null, meters = [], palette = null } = {},
) {
  if (!textCtx) return;

  const hasTime = Boolean(hudTime && (hudTime.label || hudTime.icon));
  const meterList = Array.isArray(meters) ? meters.filter((m) => m && typeof m === 'object') : [];
  if (!hasTime && meterList.length === 0) {
    return;
  }

  const pal = getPalette(palette);
  const startX = HUD_ORIGIN_TEXT.x;
  let curY = HUD_ORIGIN_TEXT.y;
  const maxWidth = SAFE_ZONE_TEXT.right - startX - 2; // leaves 2px room for pixel shadow inside SAFE_ZONE_TEXT
  const maxBottom = Math.min(SAFE_ZONE_TEXT.bottom - 2, DIALOGUE_BOX_TEXT_RECT.y - 8);

  if (typeof textCtx.save === 'function') textCtx.save();
  try {
    textCtx.font = `${HUD_FONT_PX}px 'VT323', monospace`;
    textCtx.textBaseline = 'top';
    textCtx.textAlign = 'left';

    if (hasTime) {
      const icon = hudTime.icon || 'play';
      const label = String(hudTime.label ?? '').trim().toUpperCase();
      const iconSpan = icon === 'ff' || icon === 'rewind' ? 14 : icon === 'clock' ? 12 : 10;
      const textW = label.length > 0 ? Math.ceil(measureTextWidth(textCtx, label)) : 0;
      const boxW = Math.min(maxWidth, Math.max(58, iconSpan + textW + 16));
      const boxH = 22;

      const isRewind = icon === 'rewind';
      const accentColor = isRewind
        ? pal.tones?.danger?.highlight || '#ff7a70'
        : pal.accent || '#7ce0d3';
      const borderColor = isRewind
        ? pal.tones?.danger?.highlight || '#ff7a70'
        : pal.hudBorder || '#8be9fd';

      // Pixel drop shadow
      textCtx.fillStyle = 'rgba(5, 8, 18, 0.74)';
      textCtx.fillRect(startX + 2, curY + 2, boxW, boxH);

      // Panel base + double crisp border
      textCtx.fillStyle = pal.outline || '#0b1020';
      textCtx.fillRect(startX, curY, boxW, boxH);

      textCtx.fillStyle = borderColor;
      textCtx.fillRect(startX + 1, curY + 1, boxW - 2, boxH - 2);

      textCtx.fillStyle = pal.hudBg || '#14223a';
      textCtx.fillRect(startX + 2, curY + 2, boxW - 4, boxH - 4);

      // Top inner gloss line
      textCtx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      textCtx.fillRect(startX + 3, curY + 3, boxW - 6, 1);

      // Pixel icon
      drawHudIcon(textCtx, icon, startX + 6, curY + 7, accentColor);

      // Crisp shadowed label text
      if (label.length > 0) {
        const tx = startX + 6 + iconSpan + 2;
        const ty = curY + 3;
        textCtx.fillStyle = '#070b14';
        textCtx.fillText(label, tx + 1, ty + 1);
        textCtx.fillStyle = '#f8fafc';
        textCtx.fillText(label, tx, ty);
      }

      curY += boxH + 6;
    }

    // Status meters (segmented SNES RPG bars with translucent dark backing plates)
    const padX = 4;
    const padTop = 3;
    const padBottom = 5;
    const labelRowH = 16;
    const barH = 10;
    const plateH = padTop + labelRowH + barH + padBottom;
    const meterGap = 4;
    const maxBarW = Math.max(16, maxWidth - padX * 2);

    for (let i = 0; i < meterList.length; i += 1) {
      if (curY + plateH > maxBottom) {
        break;
      }

      const meter = meterList[i];
      const label = String(meter.label ?? '').trim().toUpperCase();
      const rawVal = Number.isFinite(meter.value) ? meter.value : Number(meter.from) || 0;
      const value = clamp(rawVal, 0, 1);
      const stages =
        Array.isArray(meter.stages) && meter.stages.length > 0
          ? meter.stages.map((s) => String(s).toUpperCase())
          : null;
      const pctText = stages
        ? stages[Math.min(stages.length - 1, Math.floor(value * stages.length + 1e-9))]
        : `${Math.round(value * 100)}%`;
      const barColor = meter.color || pal.tones?.danger?.mid || pal.accent || '#e63946';

      const labelW = Math.ceil(measureTextWidth(textCtx, label));
      const pctW = Math.ceil(measureTextWidth(textCtx, pctText));
      // Sized for the longest stage name, so the bar keeps its width as the stage changes
      const readoutW = stages
        ? Math.max(...stages.map((s) => Math.ceil(measureTextWidth(textCtx, s))))
        : pctW;
      const barW = Math.min(maxBarW, Math.max(118, labelW + readoutW + 18));
      const plateW = Math.min(maxWidth, barW + padX * 2);
      const plateX = startX;
      const plateY = curY;

      // Translucent dark RPG backing plate + crisp 1px outline border
      textCtx.fillStyle = 'rgba(8, 14, 28, 0.80)';
      textCtx.fillRect(plateX + 1, plateY + 1, plateW - 2, plateH - 2);

      textCtx.fillStyle = pal.outline || '#0b1020';
      textCtx.fillRect(plateX, plateY, plateW, 1);
      textCtx.fillRect(plateX, plateY + plateH - 1, plateW, 1);
      textCtx.fillRect(plateX, plateY + 1, 1, plateH - 2);
      textCtx.fillRect(plateX + plateW - 1, plateY + 1, 1, plateH - 2);

      const innerX = plateX + padX;
      const labelY = plateY + padTop;

      // Label + percentage readout row (16px VT323)
      if (label.length > 0) {
        textCtx.fillStyle = '#070b14';
        textCtx.fillText(label, innerX + 1, labelY + 1);
        textCtx.fillStyle = '#f8fafc';
        textCtx.fillText(label, innerX, labelY);
      }

      const pctX = Math.max(innerX, innerX + barW - pctW);
      textCtx.fillStyle = '#070b14';
      textCtx.fillText(pctText, pctX + 1, labelY + 1);
      textCtx.fillStyle = pal.hudBorder || '#8be9fd';
      textCtx.fillText(pctText, pctX, labelY);

      // Segmented meter track
      const barY = labelY + labelRowH;

      // Pixel drop shadow
      textCtx.fillStyle = 'rgba(5, 8, 18, 0.74)';
      textCtx.fillRect(innerX + 1, barY + 1, barW, barH);

      // Outer border + dark trough
      textCtx.fillStyle = '#f8fafc';
      textCtx.fillRect(innerX, barY, barW, barH);
      textCtx.fillStyle = pal.outline || '#0b1020';
      textCtx.fillRect(innerX + 1, barY + 1, barW - 2, barH - 2);
      textCtx.fillStyle = '#0a1120';
      textCtx.fillRect(innerX + 2, barY + 2, barW - 4, barH - 4);

      // Filled bar + 1px highlight + vertical RPG segment ticks
      const innerW = barW - 4;
      const fillW = Math.round(innerW * value);
      if (fillW > 0) {
        textCtx.fillStyle = barColor;
        textCtx.fillRect(innerX + 2, barY + 2, fillW, barH - 4);

        // Top 1px specular sheen
        textCtx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        textCtx.fillRect(innerX + 2, barY + 2, fillW, 1);

        // Bottom 1px subtle shade
        textCtx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        textCtx.fillRect(innerX + 2, barY + barH - 3, fillW, 1);
      }

      // Segment tick dividers, at stage boundaries or every 10px
      const tick = stages ? innerW / stages.length : 10;
      textCtx.fillStyle = 'rgba(7, 11, 20, 0.55)';
      for (let sx = tick; sx < innerW - 0.5; sx += tick) {
        textCtx.fillRect(innerX + 2 + Math.round(sx), barY + 2, 1, barH - 4);
      }

      curY += plateH + meterGap;
    }
  } finally {
    if (typeof textCtx.restore === 'function') textCtx.restore();
  }
}
