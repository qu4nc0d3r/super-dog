/**
 * 16-bit diagram callout labels with 1px leader lines, pixel target dots,
 * 180x320 -> 360x640 coordinate conversion, and strict SAFE_ZONE_TEXT clamping.
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

import { clamp } from '../core/easing.mjs';
import { getPalette } from '../gfx/palettes.mjs';
import { SAFE_ZONE_TEXT, REEL_BUTTONS_TEXT } from './safe-zone.mjs';
import { WATERMARK_TEXT_RECT } from './watermark.mjs';

export const CALLOUT_FONT_PX = 12;

function defaultMeasureText(label) {
  return Array.from(String(label)).length * 6;
}

/**
 * Computes exact 360x640 coordinates and Safe-Zone-clamped label box for a callout item.
 * Converts 180x320 target/label coordinates by x2 (unless `space === 'text'`).
 *
 * @param {object} callout
 * @param {((text: string) => number)|null} [measureWidthFn=null]
 * @returns {{ label: string, targetX: number, targetY: number, box: { x: number, y: number, w: number, h: number }, anchorX: number, anchorY: number, color: string|null }|null}
 */
export function computeCalloutLayout(callout, measureWidthFn = null) {
  if (!callout || typeof callout !== 'object') {
    return null;
  }

  const label = String(callout.label ?? callout.text ?? '').trim();
  if (label.length === 0) {
    return null;
  }

  const rawTx = Number(callout.targetX ?? callout.x);
  const rawTy = Number(callout.targetY ?? callout.y);
  if (!Number.isFinite(rawTx) || !Number.isFinite(rawTy)) {
    return null;
  }

  const scale = callout.space === 'text' ? 1 : 2;
  const targetX = Math.round(rawTx * scale);
  const targetY = Math.round(rawTy * scale);

  const measured =
    typeof measureWidthFn === 'function' ? measureWidthFn(label) : defaultMeasureText(label);
  const textW = Math.max(8, Math.ceil(Number.isFinite(measured) ? measured : defaultMeasureText(label)));
  const padX = 5;
  const maxBoxW = SAFE_ZONE_TEXT.right - SAFE_ZONE_TEXT.left - 2;
  const boxW = Math.min(maxBoxW, textW + padX * 2);
  const boxH = 16;

  let bx;
  let by;

  const hasExplicitLabelPos =
    Number.isFinite(Number(callout.labelX)) &&
    callout.labelX !== undefined &&
    Number.isFinite(Number(callout.labelY)) &&
    callout.labelY !== undefined;

  if (hasExplicitLabelPos) {
    bx = Math.round(Number(callout.labelX) * scale);
    by = Math.round(Number(callout.labelY) * scale);
  } else if (callout.dx !== undefined || callout.dy !== undefined) {
    const dx = Number.isFinite(Number(callout.dx)) ? Number(callout.dx) : 0;
    const dy = Number.isFinite(Number(callout.dy)) ? Number(callout.dy) : 0;
    bx = Math.round(targetX + dx * scale);
    by = Math.round(targetY + dy * scale);
  } else {
    const align = callout.align || (targetX < 160 ? 'right' : 'left');
    if (align === 'right') {
      bx = targetX + 22;
      by = targetY - 20;
    } else if (align === 'top') {
      bx = Math.round(targetX - boxW / 2);
      by = targetY - boxH - 18;
    } else if (align === 'bottom') {
      bx = Math.round(targetX - boxW / 2);
      by = targetY + 18;
    } else {
      bx = targetX - boxW - 22;
      by = targetY - 20;
    }
  }

  // Clamp strictly inside SAFE_ZONE_TEXT leaving 1px inset for border + drop shadow
  const minX = SAFE_ZONE_TEXT.left + 1;
  const maxX = Math.max(minX, SAFE_ZONE_TEXT.right - boxW - 1);
  const minY = SAFE_ZONE_TEXT.top + 1;
  const maxY = Math.max(minY, SAFE_ZONE_TEXT.bottom - boxH - 1);

  bx = Math.round(clamp(bx, minX, maxX));
  by = Math.round(clamp(by, minY, maxY));

  // Keep labels left of the Reel buttons and below the copyright mark
  if (by + boxH > REEL_BUTTONS_TEXT.top) {
    bx = Math.max(minX, Math.min(bx, REEL_BUTTONS_TEXT.left - boxW - 1));
  }
  const watermarkBottom = WATERMARK_TEXT_RECT.y + WATERMARK_TEXT_RECT.h;
  if (bx + boxW >= WATERMARK_TEXT_RECT.x && by < watermarkBottom + 2) {
    by = watermarkBottom + 2;
  }

  const anchorX =
    targetX < bx ? bx : targetX > bx + boxW ? bx + boxW : Math.round(bx + boxW / 2);
  const anchorY = Math.round(by + boxH / 2);

  return {
    label,
    targetX,
    targetY,
    box: { x: bx, y: by, w: boxW, h: boxH },
    anchorX,
    anchorY,
    color: typeof callout.color === 'string' && callout.color.trim() ? callout.color : null,
  };
}

/**
 * Draws queued diagram callouts onto the 360x640 text canvas:
 * converts 180x320 targets x2, clamps label boxes strictly inside SAFE_ZONE_TEXT,
 * and draws 1px leader lines + pixel target dots + outlined 12px 'VT323' labels.
 *
 * @param {CanvasRenderingContext2D} textCtx
 * @param {Array<object>} callouts
 * @param {string|object|null} [palette=null]
 * @returns {Array<object>} Rendered layouts
 */
export function drawCallouts(textCtx, callouts, palette = null) {
  if (!textCtx || !Array.isArray(callouts) || callouts.length === 0) {
    return [];
  }

  const pal = getPalette(palette);
  const layouts = [];

  if (typeof textCtx.save === 'function') textCtx.save();
  try {
    textCtx.font = `${CALLOUT_FONT_PX}px 'VT323', monospace`;
    textCtx.textBaseline = 'top';
    textCtx.textAlign = 'left';

    const measureFn =
      typeof textCtx.measureText === 'function'
        ? (txt) => textCtx.measureText(txt)?.width
        : null;

    for (const item of callouts) {
      const layout = computeCalloutLayout(item, measureFn);
      if (!layout) continue;
      layouts.push(layout);

      const { label, targetX, targetY, box, anchorX, anchorY } = layout;
      const accent = layout.color || pal.hudBorder || pal.accent || '#7ce0ff';
      const outline = pal.outline || '#0b1020';
      const elbowX =
        anchorX === box.x
          ? Math.max(targetX, anchorX - 6)
          : anchorX === box.x + box.w
            ? Math.min(targetX, anchorX + 6)
            : anchorX;

      // 1. 1px dark-shadowed leader line from target dot to label box
      textCtx.lineWidth = 1;
      textCtx.strokeStyle = '#070b14';
      textCtx.beginPath();
      textCtx.moveTo(targetX + 1.5, targetY + 1.5);
      textCtx.lineTo(elbowX + 1.5, anchorY + 1.5);
      textCtx.lineTo(anchorX + 1.5, anchorY + 1.5);
      textCtx.stroke();

      textCtx.strokeStyle = '#f8fafc';
      textCtx.beginPath();
      textCtx.moveTo(targetX + 0.5, targetY + 0.5);
      textCtx.lineTo(elbowX + 0.5, anchorY + 0.5);
      textCtx.lineTo(anchorX + 0.5, anchorY + 0.5);
      textCtx.stroke();

      // 2. Crisp pixel reticle dot at target point
      textCtx.fillStyle = outline;
      textCtx.fillRect(targetX - 2, targetY - 2, 5, 5);
      textCtx.fillStyle = accent;
      textCtx.fillRect(targetX - 1, targetY - 1, 3, 3);
      textCtx.fillStyle = '#ffffff';
      textCtx.fillRect(targetX, targetY, 1, 1);

      // 3. Label box with 1px drop shadow and crisp pixel border
      textCtx.fillStyle = 'rgba(5, 8, 18, 0.74)';
      textCtx.fillRect(box.x + 1, box.y + 1, box.w, box.h);

      textCtx.fillStyle = accent;
      textCtx.fillRect(box.x, box.y, box.w, box.h);

      textCtx.fillStyle = pal.hudBg || '#14223a';
      textCtx.fillRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2);

      // 4. Outlined 12px 'VT323' text
      const tx = box.x + 5;
      const ty = box.y + 2;
      textCtx.fillStyle = '#070b14';
      textCtx.fillText(label, tx - 1, ty);
      textCtx.fillText(label, tx + 1, ty);
      textCtx.fillText(label, tx, ty - 1);
      textCtx.fillText(label, tx, ty + 1);
      textCtx.fillStyle = '#f8fafc';
      textCtx.fillText(label, tx, ty);
    }
  } finally {
    if (typeof textCtx.restore === 'function') textCtx.restore();
  }

  return layouts;
}
