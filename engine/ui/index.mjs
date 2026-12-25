/**
 * Public entry point for the 16-bit RPG UI layer (`engine/ui/`).
 * Pure browser- and Node-compatible ESM (zero node:* imports).
 */

export {
  OUTPUT_WIDTH,
  OUTPUT_HEIGHT,
  PIXEL_WIDTH,
  PIXEL_HEIGHT,
  TEXT_WIDTH,
  TEXT_HEIGHT,
  SAFE_ZONE,
  SAFE_ZONE_TEXT,
  SAFE_ZONE_PIXEL,
  REEL_BUTTONS_TEXT,
  isRectInsideSafeZone,
  drawSafeZoneOverlay,
} from './safe-zone.mjs';

export {
  DIALOGUE_FONT_PX,
  DIALOGUE_LINE_HEIGHT,
  MAX_DIALOGUE_CHARS_PER_LINE,
  MAX_DIALOGUE_LINES,
  DIALOGUE_BOX_TEXT_RECT,
  wrapDialogueText,
  sliceTypewriterText,
  drawDialogueBox,
} from './dialogue.mjs';

export {
  HUD_ORIGIN_TEXT,
  HUD_FONT_PX,
  drawHud,
} from './hud.mjs';

export {
  CALLOUT_FONT_PX,
  computeCalloutLayout,
  drawCallouts,
} from './callouts.mjs';

export {
  CHANNELS,
  CHANNEL_NAME,
  DEFAULT_CHANNEL,
  WATERMARK_TEXT,
  WATERMARK_TEXT_RECT,
  drawWatermark,
  watermarkTextFor,
} from './watermark.mjs';
