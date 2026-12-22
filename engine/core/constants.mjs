/**
 * Shared immutable constants for the video16bit engine, audio synth, and renderer.
 */

export const OUTPUT_WIDTH = 1080;
export const OUTPUT_HEIGHT = 1920;

export const PIXEL_WIDTH = 180;
export const PIXEL_HEIGHT = 320;

export const TEXT_WIDTH = 360;
export const TEXT_HEIGHT = 640;

export const DEFAULT_FPS = 30;

export const PAD_BEFORE = 0.25;
export const PAD_AFTER = 0.45;
export const MAX_READ_CPS = 18;

export const MUSIC_MOODS = Object.freeze([
  'curious_science',
  'tense_medical',
  'cosmic_wonder',
  'retro_action',
]);

export const SFX_NAMES = Object.freeze([
  'jab',
  'spark',
  'pulse',
  'zoom_whoosh',
  'pop',
  'crack',
  'glitch_rewind',
  'alert',
  'ding',
]);
