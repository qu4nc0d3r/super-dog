#!/usr/bin/env node
/**
 * Procedural 16-bit SNES Lo-Fi chiptune & SFX audio synthesizer + FFmpeg ducking mixer.
 * Pure Node.js ESM (zero external npm dependencies), 48 kHz mono 16-bit PCM WAV output,
 * and FFmpeg frame-evaluated volume ducking + unnormalized amix + -14 LUFS loudnorm.
 *
 * CLI:
 *   node audio/synth16bit.mjs --episode <dir> --timing <timing.json> --out <soundtrack.m4a> [--tts-dir <dir>] [--wav-only]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { MUSIC_MOODS, SFX_NAMES } from '../engine/core/constants.mjs';
import { hashString, mulberry32, seededValue } from '../engine/core/random.mjs';
import { normalizeEpisode } from '../engine/core/normalize.mjs';

export const SAMPLE_RATE = 48000;
export { MUSIC_MOODS, SFX_NAMES };

const NO_TTS_TYPEWRITER_FRACTION = 0.78;
// Music level in narrated episodes: under the voice while it speaks, and still well under it between lines.
const DEFAULT_DUCK_DB = -18;
const DEFAULT_GAP_DB = -12;
const BASS_LPF_HZ = 600;
const PAD_ARP_LPF_HZ = 2600;

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp(v, lo, hi) {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Smooth soft limiter: strictly linear up to `knee`, smoothly asymptotes toward `ceiling`
 * so peaks stay safely within [-0.95, 0.95] without harsh digital clipping.
 * @param {number} x
 * @param {number} [knee=0.72]
 * @param {number} [ceiling=0.92]
 * @returns {number}
 */
function softLimit(x, knee = 0.72, ceiling = 0.92) {
  if (!Number.isFinite(x)) return 0;
  const ax = Math.abs(x);
  if (ax <= knee) return x;
  const headroom = ceiling - knee;
  const shaped = knee + headroom * Math.tanh((ax - knee) / headroom);
  return x < 0 ? -shaped : shaped;
}

/**
 * 1-pole IIR low-pass filter (pure, returns a new Float32Array without mutating input).
 * Uses exact matched-Z coefficient alpha = 1 - exp(-2*pi*fc/sr).
 * @param {Float32Array | ArrayLike<number>} samples
 * @param {number} cutoffHz
 * @param {number} [sampleRate=48000]
 * @returns {Float32Array}
 */
export function applyLowPass(samples, cutoffHz, sampleRate = SAMPLE_RATE) {
  const len = samples?.length ?? 0;
  const out = new Float32Array(len);
  if (len === 0) return out;
  if (!Number.isFinite(cutoffHz) || cutoffHz <= 0) {
    throw new RangeError(`cutoffHz must be a positive finite number (got ${cutoffHz})`);
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new RangeError(`sampleRate must be a positive finite number (got ${sampleRate})`);
  }

  const clampedCutoff = Math.min(cutoffHz, sampleRate * 0.48);
  const alpha = 1 - Math.exp((-2 * Math.PI * clampedCutoff) / sampleRate);
  let y = 0;
  for (let i = 0; i < len; i += 1) {
    const x = Number.isFinite(samples[i]) ? samples[i] : 0;
    y += alpha * (x - y);
    out[i] = y;
  }
  return out;
}

/**
 * 1-pole IIR high-pass filter for airy hi-hat and transient noise shaping.
 * @param {Float32Array} samples
 * @param {number} cutoffHz
 * @param {number} [sampleRate=48000]
 * @returns {Float32Array}
 */
function applyHighPass(samples, cutoffHz, sampleRate = SAMPLE_RATE) {
  const len = samples.length;
  const out = new Float32Array(len);
  if (len === 0) return out;
  const rc = 1 / (2 * Math.PI * Math.max(10, cutoffHz));
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  let y = 0;
  let prevX = 0;
  for (let i = 0; i < len; i += 1) {
    const x = samples[i];
    y = alpha * (y + x - prevX);
    prevX = x;
    out[i] = y;
  }
  return out;
}

/**
 * Zero-start symmetric triangle wave in [-1, 1] for phase in [0, 1).
 */
function triangleWave(phase) {
  const p = phase - Math.floor(phase);
  if (p < 0.25) return 4 * p;
  if (p < 0.75) return 2 - 4 * p;
  return 4 * p - 4;
}

/**
 * 2-point PolyBLEP residual for band-limited pulse transitions (eliminates digital fizz).
 */
function polyBlep(p, dt) {
  if (dt <= 0) return 0;
  if (p < dt) {
    const t = p / dt;
    return t + t - t * t - 1;
  }
  if (p > 1 - dt) {
    const t = (p - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

/**
 * DC-balanced pulse wave with PolyBLEP anti-aliasing.
 * Duty 0.25 has classic warm SNES/NES 25% pulse timbre with zero DC thump on note edges.
 */
function pulseWave(phase, duty = 0.25, dt = 0) {
  const p = phase - Math.floor(phase);
  let val = p < duty ? 1 - duty : -duty;
  if (dt > 0) {
    val += 0.5 * polyBlep(p, dt);
    const fallPhase = p - duty < 0 ? p - duty + 1 : p - duty;
    val -= 0.5 * polyBlep(fallPhase, dt);
  }
  // Scale so 25% duty peak is ~1.0 while remaining zero-mean
  return val / Math.max(duty, 1 - duty);
}

/**
 * Click-free ADSR envelope evaluated at time `t` within [0, gateDur + release].
 */
function evalAdsr(t, gateDur, env) {
  if (t < 0) return 0;
  const attack = Math.max(0.002, env.attack);
  const decay = Math.max(0.002, env.decay);
  const sustain = clamp(env.sustain, 0, 1);
  const release = Math.max(0.005, env.release);

  if (t <= gateDur) {
    if (t < attack) {
      return t / attack;
    }
    const afterAttack = t - attack;
    if (afterAttack < decay) {
      return 1 - (1 - sustain) * (afterAttack / decay);
    }
    return sustain;
  }

  const relT = t - gateDur;
  if (relT >= release) return 0;

  // Compute exact level at gateDur so short notes never click on release
  let gateLevel = sustain;
  if (gateDur < attack) {
    gateLevel = gateDur / attack;
  } else if (gateDur < attack + decay) {
    gateLevel = 1 - (1 - sustain) * ((gateDur - attack) / decay);
  }
  return gateLevel * (1 - relT / release);
}

/**
 * Renders a single triangle bass note into `target` buffer.
 */
function mixTriangleNote(target, startSec, gateDur, freq, gain, env, sampleRate) {
  const totalDur = gateDur + env.release;
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const endIdx = Math.min(target.length, Math.ceil((startSec + totalDur) * sampleRate));
  if (startIdx >= endIdx) return;

  const dPhase = freq / sampleRate;
  let phase = 0;
  for (let i = startIdx; i < endIdx; i += 1) {
    const t = i / sampleRate - startSec;
    const amp = evalAdsr(t, gateDur, env) * gain;
    target[i] += triangleWave(phase) * amp;
    phase += dPhase;
    if (phase >= 1) phase -= 1;
  }
}

/**
 * Renders a single soft 25% pulse note (with optional gentle vibrato) into `target` buffer.
 */
function mixPulseNote(
  target,
  startSec,
  gateDur,
  freq,
  gain,
  env,
  sampleRate,
  { duty = 0.25, vibratoHz = 0, vibratoDepth = 0 } = {},
) {
  const totalDur = gateDur + env.release;
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const endIdx = Math.min(target.length, Math.ceil((startSec + totalDur) * sampleRate));
  if (startIdx >= endIdx) return;

  let phase = 0;
  for (let i = startIdx; i < endIdx; i += 1) {
    const t = i / sampleRate - startSec;
    const instFreq =
      vibratoDepth > 0 && t > 0.08
        ? freq * (1 + vibratoDepth * Math.sin(2 * Math.PI * vibratoHz * t))
        : freq;
    const dt = instFreq / sampleRate;
    const amp = evalAdsr(t, gateDur, env) * gain;
    target[i] += pulseWave(phase, duty, dt) * amp;
    phase += dt;
    if (phase >= 1) phase -= 1;
  }
}

/**
 * Soft SNES Lo-Fi sine-drop kick drum.
 */
function mixSoftKick(target, startSec, gain, sampleRate, { startHz = 132, endHz = 46, dur = 0.115 } = {}) {
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const endIdx = Math.min(target.length, Math.ceil((startSec + dur) * sampleRate));
  if (startIdx >= endIdx) return;

  let phase = 0;
  for (let i = startIdx; i < endIdx; i += 1) {
    const t = i / sampleRate - startSec;
    const frac = t / dur;
    const freq = endHz + (startHz - endHz) * Math.exp(-t * 36);
    const attack = t < 0.004 ? t / 0.004 : 1;
    const env = attack * Math.pow(Math.max(0, 1 - frac), 2.1);
    target[i] += Math.sin(2 * Math.PI * phase) * env * gain;
    phase += freq / sampleRate;
  }
}

/**
 * Short band-limited filtered noise hi-hat (warm SNES Lo-Fi tick, never harsh hiss).
 */
function mixSoftHiHat(target, startSec, gain, seedKey, sampleRate, dur = 0.036) {
  const len = Math.max(1, Math.ceil(dur * sampleRate));
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  if (startIdx >= target.length) return;

  const rng = mulberry32(hashString(seedKey));
  const raw = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    const t = i / sampleRate;
    const attack = t < 0.002 ? t / 0.002 : 1;
    const decay = Math.exp(-t * 95);
    raw[i] = (rng() * 2 - 1) * attack * decay;
  }
  // Band-pass between 4.5 kHz and 8.5 kHz for crisp yet gentle Lo-Fi hat
  const shaped = applyLowPass(applyHighPass(raw, 4500, sampleRate), 8500, sampleRate);
  const limit = Math.min(len, target.length - startIdx);
  for (let i = 0; i < limit; i += 1) {
    target[startIdx + i] += shaped[i] * gain;
  }
}

/**
 * Soft Lo-Fi 16-bit snare pop (used in retro_action).
 */
function mixSoftSnare(target, startSec, gain, seedKey, sampleRate) {
  const dur = 0.11;
  const len = Math.ceil(dur * sampleRate);
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  if (startIdx >= target.length) return;

  const rng = mulberry32(hashString(seedKey));
  const noise = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    const t = i / sampleRate;
    const attack = t < 0.002 ? t / 0.002 : 1;
    noise[i] = (rng() * 2 - 1) * attack * Math.exp(-t * 32);
  }
  const filteredNoise = applyLowPass(applyHighPass(noise, 1400, sampleRate), 4200, sampleRate);

  let phase = 0;
  const limit = Math.min(len, target.length - startIdx);
  for (let i = 0; i < limit; i += 1) {
    const t = i / sampleRate;
    const bodyFreq = 185 - 65 * Math.min(1, t / 0.05);
    const bodyEnv = (t < 0.003 ? t / 0.003 : 1) * Math.exp(-t * 38);
    const body = Math.sin(2 * Math.PI * phase) * bodyEnv * 0.55;
    phase += bodyFreq / sampleRate;
    target[startIdx + i] += (body + filteredNoise[i] * 0.65) * gain;
  }
}

/**
 * 4 musically tailored SNES Lo-Fi 8-bar mood presets.
 * Every mood uses:
 *  - Ch 1: Warm triangle bass filtered at 600 Hz
 *  - Ch 2: Soft 25% pulse arpeggio/pad with gentle ADSR filtered at 2600 Hz
 *  - Ch 3: Soft Lo-Fi percussion (kick + filtered hi-hat + optional soft snare)
 */
const MOOD_PRESETS = Object.freeze({
  curious_science: {
    bpm: 104,
    chords: [
      // Cmaj7 -> Am7 -> Fmaj7 -> G6 -> Em7 -> Am7 -> Dm9 -> Gsus4
      { bass: [36, 43], arp: [60, 64, 67, 71, 72, 67, 64, 71], pad: [55, 64] },
      { bass: [45, 40], arp: [57, 60, 64, 67, 69, 64, 60, 67], pad: [57, 64] },
      { bass: [41, 48], arp: [53, 57, 60, 64, 65, 60, 57, 64], pad: [53, 60] },
      { bass: [43, 47], arp: [55, 59, 62, 64, 67, 64, 62, 59], pad: [55, 62] },
      { bass: [40, 47], arp: [52, 55, 59, 62, 64, 59, 55, 62], pad: [52, 59] },
      { bass: [45, 40], arp: [57, 60, 64, 67, 72, 67, 64, 60], pad: [57, 64] },
      { bass: [38, 45], arp: [50, 53, 57, 60, 64, 60, 57, 53], pad: [53, 60] },
      { bass: [43, 38], arp: [55, 60, 62, 65, 67, 62, 60, 59], pad: [55, 62] },
    ],
    bassSteps: [
      { beat: 0, dur: 1.4, noteIdx: 0, vel: 1.0 },
      { beat: 1.5, dur: 0.45, noteIdx: 1, vel: 0.78 },
      { beat: 2.0, dur: 1.4, noteIdx: 0, vel: 0.92 },
      { beat: 3.5, dur: 0.45, noteIdx: 1, vel: 0.75 },
    ],
    bassEnv: { attack: 0.015, decay: 0.14, sustain: 0.68, release: 0.09 },
    arpSubdivision: 2, // 8th notes
    arpGateFrac: 0.72,
    arpEnv: { attack: 0.018, decay: 0.085, sustain: 0.36, release: 0.095 },
    padEnv: { attack: 0.12, decay: 0.25, sustain: 0.55, release: 0.18 },
    vibratoHz: 4.5,
    vibratoDepth: 0.0018,
    kicksEven: [0, 8],
    kicksOdd: [0, 8, 10],
    hats: [0, 2, 4, 6, 8, 10, 12, 14],
    snares: [],
    kickCfg: { startHz: 128, endHz: 48, dur: 0.11 },
    gains: { bass: 0.19, arp: 0.115, pad: 0.042, kick: 0.15, hat: 0.055, snare: 0 },
  },

  tense_medical: {
    bpm: 96,
    chords: [
      // Dm -> Dm/C -> BbMaj7 -> A7sus4 -> Dm9 -> Gm7 -> Em7b5 -> A7
      { bass: [38, 45], arp: [62, 65, 69, 65, 62, 69, 65, 62], pad: [50, 57] },
      { bass: [36, 45], arp: [60, 65, 69, 65, 60, 69, 65, 60], pad: [48, 57] },
      { bass: [34, 41], arp: [58, 62, 65, 69, 65, 62, 65, 62], pad: [50, 58] },
      { bass: [33, 40], arp: [57, 62, 64, 67, 64, 62, 61, 64], pad: [45, 57] },
      { bass: [38, 45], arp: [62, 64, 65, 69, 72, 69, 65, 64], pad: [50, 57] },
      { bass: [43, 38], arp: [55, 58, 62, 65, 67, 65, 62, 58], pad: [50, 58] },
      { bass: [40, 46], arp: [52, 55, 58, 62, 64, 62, 58, 55], pad: [52, 58] },
      { bass: [33, 40], arp: [57, 61, 64, 67, 69, 67, 64, 61], pad: [45, 55] },
    ],
    bassSteps: [
      { beat: 0, dur: 0.42, noteIdx: 0, vel: 1.0 },
      { beat: 0.5, dur: 0.7, noteIdx: 0, vel: 0.72 },
      { beat: 2.0, dur: 1.35, noteIdx: 0, vel: 0.88 },
      { beat: 3.5, dur: 0.45, noteIdx: 1, vel: 0.68 },
    ],
    bassEnv: { attack: 0.012, decay: 0.16, sustain: 0.6, release: 0.1 },
    arpSubdivision: 2,
    arpGateFrac: 0.62,
    arpEnv: { attack: 0.014, decay: 0.08, sustain: 0.3, release: 0.085 },
    padEnv: { attack: 0.16, decay: 0.3, sustain: 0.58, release: 0.22 },
    vibratoHz: 4.8,
    vibratoDepth: 0.0022,
    // Lub-dub heartbeat kick feel
    kicksEven: [0, 3, 8, 11],
    kicksOdd: [0, 3, 8],
    hats: [2, 6, 10, 14],
    snares: [],
    kickCfg: { startHz: 112, endHz: 42, dur: 0.125 },
    gains: { bass: 0.2, arp: 0.105, pad: 0.055, kick: 0.16, hat: 0.048, snare: 0 },
  },

  cosmic_wonder: {
    bpm: 84,
    chords: [
      // F#m9 -> Dmaj7 -> Amaj7 -> Eadd9 -> Bm7 -> Dmaj7 -> C#m7 -> E6
      { bass: [42, 49], arp: [61, 66, 68, 73, 76, 73, 68, 66], pad: [54, 61] },
      { bass: [38, 45], arp: [62, 66, 69, 73, 78, 73, 69, 66], pad: [50, 57] },
      { bass: [45, 52], arp: [64, 68, 69, 73, 76, 73, 69, 68], pad: [57, 64] },
      { bass: [40, 47], arp: [59, 64, 66, 68, 71, 68, 66, 64], pad: [52, 59] },
      { bass: [35, 42], arp: [59, 62, 66, 69, 74, 69, 66, 62], pad: [47, 54] },
      { bass: [38, 45], arp: [62, 66, 69, 73, 76, 73, 69, 66], pad: [50, 57] },
      { bass: [37, 44], arp: [61, 64, 68, 71, 76, 71, 68, 64], pad: [49, 56] },
      { bass: [40, 47], arp: [59, 61, 64, 68, 71, 68, 64, 61], pad: [52, 59] },
    ],
    bassSteps: [
      { beat: 0, dur: 1.9, noteIdx: 0, vel: 0.96 },
      { beat: 2.0, dur: 1.85, noteIdx: 1, vel: 0.8 },
    ],
    bassEnv: { attack: 0.055, decay: 0.28, sustain: 0.72, release: 0.2 },
    arpSubdivision: 2,
    arpGateFrac: 0.85,
    arpEnv: { attack: 0.042, decay: 0.16, sustain: 0.45, release: 0.22 },
    padEnv: { attack: 0.24, decay: 0.35, sustain: 0.65, release: 0.32 },
    vibratoHz: 3.8,
    vibratoDepth: 0.003,
    kicksEven: [0, 10],
    kicksOdd: [0],
    hats: [4, 12],
    snares: [],
    kickCfg: { startHz: 105, endHz: 40, dur: 0.145 },
    gains: { bass: 0.185, arp: 0.105, pad: 0.062, kick: 0.13, hat: 0.04, snare: 0 },
  },

  retro_action: {
    bpm: 128,
    chords: [
      // Em -> C -> D -> Bm -> Em -> G -> C -> B7
      { bass: [40, 52], arp: [64, 67, 71, 76, 71, 67, 71, 74], pad: [52, 59] },
      { bass: [36, 48], arp: [60, 64, 67, 72, 67, 64, 67, 71], pad: [48, 55] },
      { bass: [38, 50], arp: [62, 66, 69, 74, 69, 66, 69, 72], pad: [50, 57] },
      { bass: [35, 47], arp: [59, 62, 66, 71, 66, 62, 66, 69], pad: [47, 54] },
      { bass: [40, 52], arp: [64, 67, 71, 76, 79, 76, 71, 67], pad: [52, 59] },
      { bass: [43, 55], arp: [67, 71, 74, 79, 74, 71, 67, 71], pad: [55, 62] },
      { bass: [36, 48], arp: [60, 64, 67, 72, 76, 72, 67, 64], pad: [48, 55] },
      { bass: [35, 47], arp: [59, 63, 66, 69, 71, 69, 66, 63], pad: [47, 54] },
    ],
    bassSteps: [
      { beat: 0, dur: 0.42, noteIdx: 0, vel: 1.0 },
      { beat: 0.5, dur: 0.42, noteIdx: 1, vel: 0.8 },
      { beat: 1.0, dur: 0.42, noteIdx: 0, vel: 0.92 },
      { beat: 1.5, dur: 0.42, noteIdx: 1, vel: 0.82 },
      { beat: 2.0, dur: 0.42, noteIdx: 0, vel: 1.0 },
      { beat: 2.5, dur: 0.42, noteIdx: 1, vel: 0.8 },
      { beat: 3.0, dur: 0.42, noteIdx: 0, vel: 0.9 },
      { beat: 3.5, dur: 0.42, noteIdx: 1, vel: 0.85 },
    ],
    bassEnv: { attack: 0.008, decay: 0.08, sustain: 0.62, release: 0.05 },
    arpSubdivision: 2,
    arpGateFrac: 0.68,
    arpEnv: { attack: 0.009, decay: 0.065, sustain: 0.3, release: 0.06 },
    padEnv: { attack: 0.06, decay: 0.16, sustain: 0.42, release: 0.1 },
    vibratoHz: 5.5,
    vibratoDepth: 0.0014,
    kicksEven: [0, 8, 10],
    kicksOdd: [0, 6, 8, 10],
    hats: [0, 2, 4, 6, 8, 10, 12, 14],
    snares: [4, 12],
    kickCfg: { startHz: 148, endHz: 52, dur: 0.095 },
    gains: { bass: 0.18, arp: 0.12, pad: 0.036, kick: 0.165, hat: 0.055, snare: 0.11 },
  },
});

/**
 * Synthesizes the 3-channel warm SNES Lo-Fi background bed.
 */
function synthesizeMusicBed(totalSamples, totalDuration, musicMood, seedBase, sampleRate) {
  const preset = MOOD_PRESETS[musicMood];
  if (!preset) {
    throw new Error(`Unknown musicMood "${musicMood}". Expected one of: ${MUSIC_MOODS.join(', ')}`);
  }

  const ch1Bass = new Float32Array(totalSamples);
  const ch2Pulse = new Float32Array(totalSamples);
  const ch3Perc = new Float32Array(totalSamples);

  const beatDur = 60 / preset.bpm;
  const barDur = beatDur * 4;
  const sixteenthDur = beatDur / 4;
  const totalBars = Math.max(1, Math.ceil(totalDuration / barDur) + 1);

  for (let bar = 0; bar < totalBars; bar += 1) {
    const barStart = bar * barDur;
    if (barStart >= totalDuration) break;

    const chord = preset.chords[bar % preset.chords.length];
    const barSeed = `${seedBase}:${musicMood}:bar:${bar}`;

    // Channel 1: Warm Triangle Bass
    for (let s = 0; s < preset.bassSteps.length; s += 1) {
      const step = preset.bassSteps[s];
      const noteStart = barStart + step.beat * beatDur;
      if (noteStart >= totalDuration) break;
      const midi = chord.bass[step.noteIdx % chord.bass.length];
      const humanize = 0.96 + 0.08 * seededValue(barSeed, s);
      mixTriangleNote(
        ch1Bass,
        noteStart,
        step.dur * beatDur,
        midiToFreq(midi),
        preset.gains.bass * step.vel * humanize,
        preset.bassEnv,
        sampleRate,
      );
    }

    // Channel 2a: Soft 25% Pulse Sustained Pad (root + 5th harmonic warmth)
    if (preset.gains.pad > 0 && Array.isArray(chord.pad)) {
      const padGate = barDur * 0.9;
      for (let pIdx = 0; pIdx < chord.pad.length; pIdx += 1) {
        mixPulseNote(
          ch2Pulse,
          barStart,
          padGate,
          midiToFreq(chord.pad[pIdx]),
          preset.gains.pad / Math.sqrt(chord.pad.length),
          preset.padEnv,
          sampleRate,
          { duty: 0.25, vibratoHz: preset.vibratoHz * 0.75, vibratoDepth: preset.vibratoDepth },
        );
      }
    }

    // Channel 2b: Soft 25% Pulse Arpeggio
    const arpStepDur = beatDur / preset.arpSubdivision;
    const stepsPerBar = 4 * preset.arpSubdivision;
    for (let a = 0; a < stepsPerBar; a += 1) {
      const noteStart = barStart + a * arpStepDur;
      if (noteStart >= totalDuration) break;
      const midi = chord.arp[a % chord.arp.length];
      const accent = a === 0 ? 1.0 : a % 2 === 0 ? 0.88 : 0.76;
      const humanize = 0.94 + 0.12 * seededValue(`${barSeed}:arp`, a);
      mixPulseNote(
        ch2Pulse,
        noteStart,
        arpStepDur * preset.arpGateFrac,
        midiToFreq(midi),
        preset.gains.arp * accent * humanize,
        preset.arpEnv,
        sampleRate,
        { duty: 0.25, vibratoHz: preset.vibratoHz, vibratoDepth: preset.vibratoDepth },
      );
    }

    // Channel 3: Lo-Fi SNES Percussion
    const kicks = bar % 2 === 0 ? preset.kicksEven : preset.kicksOdd;
    for (let k = 0; k < kicks.length; k += 1) {
      const hitTime = barStart + kicks[k] * sixteenthDur;
      if (hitTime >= totalDuration) break;
      const vel = kicks[k] === 0 ? 1.0 : 0.84;
      mixSoftKick(ch3Perc, hitTime, preset.gains.kick * vel, sampleRate, preset.kickCfg);
    }

    for (let h = 0; h < preset.hats.length; h += 1) {
      const step16 = preset.hats[h];
      const hitTime = barStart + step16 * sixteenthDur;
      if (hitTime >= totalDuration) break;
      const accent = step16 % 4 === 2 ? 0.95 : 0.72;
      const jitter = 0.9 + 0.2 * seededValue(`${barSeed}:hat`, step16);
      mixSoftHiHat(
        ch3Perc,
        hitTime,
        preset.gains.hat * accent * jitter,
        `${barSeed}:hat:${step16}`,
        sampleRate,
      );
    }

    for (let sn = 0; sn < preset.snares.length; sn += 1) {
      const step16 = preset.snares[sn];
      const hitTime = barStart + step16 * sixteenthDur;
      if (hitTime >= totalDuration) break;
      mixSoftSnare(
        ch3Perc,
        hitTime,
        preset.gains.snare,
        `${barSeed}:snare:${step16}`,
        sampleRate,
      );
    }
  }

  // Apply mandatory 1-pole low-pass filtering: 600 Hz on Bass, 2600 Hz on Pulse Pad/Arp
  const ch1Filtered = applyLowPass(ch1Bass, BASS_LPF_HZ, sampleRate);
  const ch2Filtered = applyLowPass(ch2Pulse, PAD_ARP_LPF_HZ, sampleRate);

  const musicPcm = new Float32Array(totalSamples);
  const musicMasterGain = 1.55; // Calibrates 3-channel Lo-Fi bed to ~-18 dBFS RMS with ~5 dB headroom
  const fadeInSamples = Math.min(Math.floor(0.08 * sampleRate), Math.floor(totalSamples * 0.1));
  const fadeOutSamples = Math.min(Math.floor(0.18 * sampleRate), Math.floor(totalSamples * 0.15));

  for (let i = 0; i < totalSamples; i += 1) {
    let sample = (ch1Filtered[i] + ch2Filtered[i] + ch3Perc[i]) * musicMasterGain;
    if (fadeInSamples > 0 && i < fadeInSamples) {
      sample *= i / fadeInSamples;
    }
    if (fadeOutSamples > 0 && i >= totalSamples - fadeOutSamples) {
      sample *= (totalSamples - 1 - i) / fadeOutSamples;
    }
    musicPcm[i] = softLimit(sample);
  }

  return musicPcm;
}

/**
 * Renders one of the 9 crisp, deterministic 16-bit SFX cues into a standalone Float32Array.
 */
function synthesizeSfxCue(name, seedKey, sampleRate = SAMPLE_RATE) {
  if (!SFX_NAMES.includes(name)) {
    throw new Error(`Unknown SFX name "${name}". Expected one of: ${SFX_NAMES.join(', ')}`);
  }

  const rng = mulberry32(hashString(seedKey));

  switch (name) {
    case 'jab': {
      // Crisp needle/strike impact: rapid pitch drop + tight noise snap
      const dur = 0.14;
      const len = Math.ceil(dur * sampleRate);
      const rawNoise = new Float32Array(len);
      for (let i = 0; i < len; i += 1) {
        const t = i / sampleRate;
        rawNoise[i] = (rng() * 2 - 1) * Math.exp(-t * 95);
      }
      const snap = applyLowPass(applyHighPass(rawNoise, 900, sampleRate), 4200, sampleRate);
      const out = new Float32Array(len);
      let phase = 0;
      for (let i = 0; i < len; i += 1) {
        const t = i / sampleRate;
        const freq = 105 + 580 * Math.exp(-t * 48);
        const attack = t < 0.002 ? t / 0.002 : 1;
        const body = Math.sin(2 * Math.PI * phase) * Math.exp(-t * 28);
        phase += freq / sampleRate;
        out[i] = (body * 0.48 + snap[i] * 0.42) * attack;
      }
      return out;
    }

    case 'spark': {
      // Electric/magical sparkle: glittering high-arp + crackle shimmer
      const dur = 0.25;
      const len = Math.ceil(dur * sampleRate);
      const rawNoise = new Float32Array(len);
      for (let i = 0; i < len; i += 1) {
        const t = i / sampleRate;
        const crackleGate = rng() > 0.72 ? 1 : 0.25;
        rawNoise[i] = (rng() * 2 - 1) * crackleGate * Math.exp(-t * 16);
      }
      const shimmerNoise = applyLowPass(applyHighPass(rawNoise, 3200, sampleRate), 6800, sampleRate);
      const tones = new Float32Array(len);
      const notes = [1760, 2349.32, 3135.96, 2637.02];
      const stepDur = 0.042;
      for (let n = 0; n < notes.length; n += 1) {
        mixPulseNote(
          tones,
          n * stepDur,
          stepDur * 0.9,
          notes[n],
          0.32 * (1 - n * 0.14),
          { attack: 0.003, decay: 0.03, sustain: 0.25, release: 0.05 },
          sampleRate,
          { duty: 0.25 },
        );
      }
      const filteredTones = applyLowPass(tones, 5200, sampleRate);
      const out = new Float32Array(len);
      for (let i = 0; i < len; i += 1) {
        out[i] = filteredTones[i] + shimmerNoise[i] * 0.42;
      }
      return out;
    }

    case 'pulse': {
      // Warm sonar/radar double-pulse ping
      const dur = 0.36;
      const len = Math.ceil(dur * sampleRate);
      const out = new Float32Array(len);
      const hits = [
        { offset: 0, gain: 0.56, baseHz: 340, peakHz: 460 },
        { offset: 0.13, gain: 0.33, baseHz: 390, peakHz: 520 },
      ];
      for (const hit of hits) {
        const hStart = Math.floor(hit.offset * sampleRate);
        const hLen = Math.min(len - hStart, Math.ceil(0.21 * sampleRate));
        let phase = 0;
        for (let i = 0; i < hLen; i += 1) {
          const t = i / sampleRate;
          const freq = hit.baseHz + (hit.peakHz - hit.baseHz) * Math.sin(Math.min(1, t / 0.18) * Math.PI);
          const attack = t < 0.008 ? t / 0.008 : 1;
          const env = attack * Math.exp(-t * 15);
          const wave = 0.65 * Math.sin(2 * Math.PI * phase) + 0.35 * triangleWave(phase);
          out[hStart + i] += wave * env * hit.gain;
          phase += freq / sampleRate;
        }
      }
      return applyLowPass(out, 2400, sampleRate);
    }

    case 'zoom_whoosh': {
      // Dynamic filter-swept speed-line whoosh + triangle wind swell
      const dur = 0.46;
      const len = Math.ceil(dur * sampleRate);
      const out = new Float32Array(len);
      let lpfState = 0;
      let phase = 0;
      for (let i = 0; i < len; i += 1) {
        const t = i / sampleRate;
        const u = t / dur;
        const swell = Math.sin(Math.PI * Math.pow(u, 0.82));
        const cutoff = 260 + 3100 * Math.pow(swell, 1.3);
        const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
        const white = rng() * 2 - 1;
        lpfState += alpha * (white - lpfState);

        const windHz = 140 + 400 * swell;
        const wind = triangleWave(phase) * 0.24 * swell;
        phase += windHz / sampleRate;
        out[i] = (lpfState * 0.72 + wind) * swell * 0.78;
      }
      return out;
    }

    case 'pop': {
      // Snappy retro bubble / UI pop
      const dur = 0.11;
      const len = Math.ceil(dur * sampleRate);
      const out = new Float32Array(len);
      let phase = 0;
      for (let i = 0; i < len; i += 1) {
        const t = i / sampleRate;
        const u = Math.min(1, t / 0.065);
        const freq = 250 + 560 * (1 - Math.pow(1 - u, 2));
        const attack = t < 0.0025 ? t / 0.0025 : 1;
        const env = attack * Math.exp(-t * 36);
        out[i] = Math.sin(2 * Math.PI * phase) * env * 0.56;
        phase += freq / sampleRate;
      }
      return out;
    }

    case 'crack': {
      // Layered fracture snap: 3 seeded micro-impulses + descending woody thump
      const dur = 0.23;
      const len = Math.ceil(dur * sampleRate);
      const bursts = new Float32Array(len);
      const impulseOffsets = [0, 0.018 + rng() * 0.012, 0.048 + rng() * 0.018];
      for (let b = 0; b < impulseOffsets.length; b += 1) {
        const startIdx = Math.floor(impulseOffsets[b] * sampleRate);
        const bGain = b === 0 ? 1.0 : b === 1 ? 0.78 : 0.55;
        const bLen = Math.min(len - startIdx, Math.ceil(0.06 * sampleRate));
        for (let i = 0; i < bLen; i += 1) {
          const t = i / sampleRate;
          bursts[startIdx + i] += (rng() * 2 - 1) * Math.exp(-t * 85) * bGain;
        }
      }
      const snap = applyLowPass(applyHighPass(bursts, 1100, sampleRate), 5200, sampleRate);
      const out = new Float32Array(len);
      let phase = 0;
      for (let i = 0; i < len; i += 1) {
        const t = i / sampleRate;
        const freq = 95 + 340 * Math.exp(-t * 32);
        const body = triangleWave(phase) * Math.exp(-t * 24) * 0.34;
        phase += freq / sampleRate;
        out[i] = snap[i] * 0.58 + body;
      }
      return out;
    }

    case 'glitch_rewind': {
      // Iconic retro VHS/tape rewind zip: stepped rising granular pulse chunks + tape flutter
      const dur = 0.42;
      const len = Math.ceil(dur * sampleRate);
      const raw = new Float32Array(len);
      const sliceDur = 0.022;
      let phase = 0;
      let heldSample = 0;
      for (let i = 0; i < len; i += 1) {
        const t = i / sampleRate;
        const u = t / dur;
        const sliceIdx = Math.floor(t / sliceDur);
        const sliceLocal = (t - sliceIdx * sliceDur) / sliceDur;
        // Stepped upward rewind pitch sweep with deterministic glitch jumps
        const stepFreq =
          240 * Math.pow(5.5, u) * (sliceIdx % 3 === 1 ? 1.25 : 0.88 + 0.24 * seededValue(seedKey, sliceIdx));
        const gate = sliceLocal < 0.78 ? 1 : 0.15;
        const env = Math.sin(Math.PI * Math.min(1, u)) * gate;
        const osc = pulseWave(phase, 0.25, stepFreq / sampleRate);
        phase += stepFreq / sampleRate;
        // Subtle 4x sample-and-hold decimation for authentic 16-bit rewind grit
        if (i % 4 === 0) {
          heldSample = osc * 0.65 + (rng() * 2 - 1) * 0.35;
        }
        raw[i] = heldSample * env * 0.52;
      }
      return applyLowPass(raw, 4000, sampleRate);
    }

    case 'alert': {
      // Crisp RPG warning chime: 2 alternating filtered pulse-25% double-beeps
      const dur = 0.38;
      const len = Math.ceil(dur * sampleRate);
      const raw = new Float32Array(len);
      const steps = [
        { at: 0.0, hz: 880, dur: 0.072, gain: 0.42 },
        { at: 0.085, hz: 1174.66, dur: 0.072, gain: 0.46 },
        { at: 0.185, hz: 880, dur: 0.072, gain: 0.38 },
        { at: 0.27, hz: 1174.66, dur: 0.085, gain: 0.42 },
      ];
      for (const st of steps) {
        mixPulseNote(
          raw,
          st.at,
          st.dur,
          st.hz,
          st.gain,
          { attack: 0.004, decay: 0.025, sustain: 0.72, release: 0.022 },
          sampleRate,
          { duty: 0.25 },
        );
      }
      return applyLowPass(raw, 3200, sampleRate);
    }

    case 'ding': {
      // Warm rewarding RPG discovery bell (C6 + G6 + soft C7 shimmer)
      const dur = 0.5;
      const len = Math.ceil(dur * sampleRate);
      const out = new Float32Array(len);
      const partials = [
        { hz: 1046.5, amp: 0.34, decay: 6.5 },
        { hz: 1567.98, amp: 0.2, decay: 9.0 },
        { hz: 2093.0, amp: 0.11, decay: 13.5 },
      ];
      const phases = [0, 0, 0];
      for (let i = 0; i < len; i += 1) {
        const t = i / sampleRate;
        const attack = t < 0.003 ? t / 0.003 : 1;
        let sum = 0;
        for (let p = 0; p < partials.length; p += 1) {
          sum += Math.sin(2 * Math.PI * phases[p]) * partials[p].amp * Math.exp(-t * partials[p].decay);
          phases[p] += partials[p].hz / sampleRate;
        }
        out[i] = sum * attack;
      }
      return out;
    }

    default:
      throw new Error(`Unknown SFX name "${name}"`);
  }
}

/**
 * Mixes a single gentle JRPG typewriter blip into `target` (~-16 dBFS peak).
 */
function mixTypewriterBlip(target, startSec, seedKey, charIdx, sampleRate) {
  const dur = 0.024;
  const len = Math.ceil(dur * sampleRate);
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  if (startIdx >= target.length) return;

  const baseHz = 530 + seededValue(seedKey, charIdx) * 90;
  const raw = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i += 1) {
    const t = i / sampleRate;
    const attack = t < 0.002 ? t / 0.002 : 1;
    const env = attack * Math.exp(-t * 145);
    const freq = baseHz * (1 - 0.08 * (t / dur));
    raw[i] = (0.65 * Math.sin(2 * Math.PI * phase) + 0.35 * triangleWave(phase)) * env * 0.24;
    phase += freq / sampleRate;
  }
  const warm = applyLowPass(raw, 2200, sampleRate);
  const limit = Math.min(len, target.length - startIdx);
  for (let i = 0; i < limit; i += 1) {
    target[startIdx + i] += warm[i];
  }
}

/**
 * Mixes a short buffer into `target` starting at `startSample`.
 */
function mixIntoBuffer(target, source, startSample, gain = 1) {
  const begin = Math.max(0, startSample);
  if (begin >= target.length) return;
  const srcOffset = startSample < 0 ? -startSample : 0;
  const count = Math.min(source.length - srcOffset, target.length - begin);
  for (let i = 0; i < count; i += 1) {
    target[begin + i] += source[srcOffset + i] * gain;
  }
}

/**
 * Synthesizes deterministic 48 kHz mono Float32 PCM stems for the 3-channel 16-bit
 * background bed (`musicPcm`) and the SFX + typewriter layer (`sfxPcm`).
 *
 * @param {{ episode: object, timing: object, musicMood?: string, ttsEnabled?: boolean }} params
 * @returns {{ musicPcm: Float32Array, sfxPcm: Float32Array, sampleRate: number }}
 */
export function synthesizeBedAndSfx({ episode, timing, musicMood, ttsEnabled } = {}) {
  if (!timing || typeof timing.totalDuration !== 'number' || !Number.isFinite(timing.totalDuration) || timing.totalDuration < 0) {
    throw new RangeError('timing.totalDuration must be a finite non-negative number');
  }
  if (!Array.isArray(timing.scenes)) {
    throw new TypeError('timing.scenes must be an array');
  }

  const normalized = normalizeEpisode(episode);
  const resolvedMood = musicMood === undefined || musicMood === null ? 'curious_science' : musicMood;
  if (!MUSIC_MOODS.includes(resolvedMood)) {
    throw new Error(`Unknown musicMood "${resolvedMood}". Expected one of: ${MUSIC_MOODS.join(', ')}`);
  }

  const effectiveTts = typeof ttsEnabled === 'boolean' ? ttsEnabled : Boolean(timing.ttsEnabled);
  const totalSamples = Math.ceil(timing.totalDuration * SAMPLE_RATE);
  const seedBase = String(timing.episodeSlug ?? 'episode');

  if (totalSamples === 0) {
    return {
      musicPcm: new Float32Array(0),
      sfxPcm: new Float32Array(0),
      sampleRate: SAMPLE_RATE,
    };
  }

  const musicPcm = synthesizeMusicBed(
    totalSamples,
    timing.totalDuration,
    resolvedMood,
    seedBase,
    SAMPLE_RATE,
  );
  const sfxPcm = new Float32Array(totalSamples);

  for (let sIdx = 0; sIdx < timing.scenes.length; sIdx += 1) {
    const sTiming = timing.scenes[sIdx];
    const sDef = normalized.scenes.find((s) => s.id === sTiming.id) ?? normalized.scenes[sIdx] ?? null;
    const beatsTiming = Array.isArray(sTiming.beats) ? sTiming.beats : [];

    for (let bIdx = 0; bIdx < beatsTiming.length; bIdx += 1) {
      const bTiming = beatsTiming[bIdx];
      const bDef = sDef?.beats.find((b) => b.id === bTiming.id) ?? sDef?.beats[bIdx] ?? null;
      const beatStart = Number.isFinite(bTiming.start) ? bTiming.start : 0;
      const beatEnd = Number.isFinite(bTiming.end) ? bTiming.end : beatStart;
      const beatDuration = Math.max(0, beatEnd - beatStart);

      // 1. Place deterministic SFX cues at beat.start + cue.at * beatDuration
      const sfxCues = Array.isArray(bDef?.sfxCues) ? bDef.sfxCues : [];
      for (let cIdx = 0; cIdx < sfxCues.length; cIdx += 1) {
        const cue = sfxCues[cIdx];
        if (!cue || typeof cue !== 'object' || typeof cue.name !== 'string') continue;
        const at = clamp(typeof cue.at === 'number' ? cue.at : 0, 0, 1);
        const cueGain =
          typeof cue.gain === 'number' && Number.isFinite(cue.gain) && cue.gain >= 0
            ? cue.gain
            : 1.0;
        const cueTime = beatStart + at * beatDuration;
        const cueSample = Math.round(cueTime * SAMPLE_RATE);
        const cueSeed = `${seedBase}:${sTiming.id}:${bTiming.id}:cue:${cIdx}:${cue.name}`;
        const cueBuf = synthesizeSfxCue(cue.name, cueSeed, SAMPLE_RATE);
        mixIntoBuffer(sfxPcm, cueBuf, cueSample, cueGain);
      }

      // 2. Gentle typewriter blip every 3rd visible character (completely muted when ttsEnabled === true)
      if (!effectiveTts && beatDuration > 0 && typeof bDef?.dialogue === 'string') {
        const trimmed = bDef.dialogue.trim();
        if (trimmed.length > 0) {
          const chars = Array.from(trimmed);
          const typewriterSpan = beatDuration * NO_TTS_TYPEWRITER_FRACTION;
          const twSeed = `${seedBase}:${sTiming.id}:${bTiming.id}:tw`;
          let visibleIdx = 0;
          for (let i = 0; i < chars.length; i += 1) {
            if (/\s/.test(chars[i])) continue;
            if (visibleIdx % 3 === 0) {
              const charFrac = chars.length > 1 ? i / chars.length : 0;
              const blipTime = beatStart + charFrac * typewriterSpan;
              mixTypewriterBlip(sfxPcm, blipTime, twSeed, visibleIdx, SAMPLE_RATE);
            }
            visibleIdx += 1;
          }
        }
      }
    }
  }

  // Soft-limit SFX stem so stacked cues never clip 16-bit PCM
  for (let i = 0; i < totalSamples; i += 1) {
    if (sfxPcm[i] !== 0) {
      sfxPcm[i] = softLimit(sfxPcm[i]);
    }
  }

  return {
    musicPcm,
    sfxPcm,
    sampleRate: SAMPLE_RATE,
  };
}

/**
 * Encodes a mono Float32Array in [-1, 1] into a standard 44-byte RIFF/WAVE 16-bit PCM Buffer.
 * @param {Float32Array | ArrayLike<number>} samples
 * @param {number} [sampleRate=48000]
 * @returns {Buffer}
 */
export function encodeWavMono16(samples, sampleRate = SAMPLE_RATE) {
  if (!Number.isInteger(sampleRate) || sampleRate <= 0) {
    throw new RangeError(`sampleRate must be a positive integer (got ${sampleRate})`);
  }
  const numSamples = samples?.length ?? 0;
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataByteLength = numSamples * blockAlign;

  const buf = Buffer.allocUnsafe(44 + dataByteLength);
  buf.write('RIFF', 0, 4, 'ascii');
  buf.writeUInt32LE(36 + dataByteLength, 4);
  buf.write('WAVE', 8, 4, 'ascii');
  buf.write('fmt ', 12, 4, 'ascii');
  buf.writeUInt32LE(16, 16); // PCM Subchunk1Size
  buf.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36, 4, 'ascii');
  buf.writeUInt32LE(dataByteLength, 40);

  for (let i = 0; i < numSamples; i += 1) {
    const raw = samples[i];
    const s = Number.isFinite(raw) ? clamp(raw, -1, 1) : 0;
    const pcm = s < 0 ? Math.max(-32768, Math.round(s * 32768)) : Math.min(32767, Math.round(s * 32767));
    buf.writeInt16LE(pcm, 44 + i * 2);
  }

  return buf;
}

/**
 * Filters, validates, sorts, and merges speech intervals from `{ start, end }` or
 * `{ speechStart, speechEnd }` records, strictly ignoring null/invalid beats.
 */
function normalizeSpeechWindows(speechWindows) {
  if (!Array.isArray(speechWindows)) return [];

  const valid = [];
  for (const entry of speechWindows) {
    if (!entry || typeof entry !== 'object') continue;
    const hasSpeechFields = Object.hasOwn(entry, 'speechStart') || Object.hasOwn(entry, 'speechEnd');
    const rawStart = hasSpeechFields ? entry.speechStart : entry.start;
    const rawEnd = hasSpeechFields ? entry.speechEnd : entry.end;

    if (
      rawStart === null ||
      rawEnd === null ||
      typeof rawStart !== 'number' ||
      typeof rawEnd !== 'number' ||
      !Number.isFinite(rawStart) ||
      !Number.isFinite(rawEnd)
    ) {
      continue;
    }

    const start = Math.max(0, rawStart);
    const end = rawEnd;
    if (end <= start) continue;
    valid.push({ start, end });
  }

  valid.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged = [];
  for (const w of valid) {
    const prev = merged[merged.length - 1];
    if (prev && w.start <= prev.end) {
      prev.end = Math.max(prev.end, w.end);
    } else {
      merged.push({ start: w.start, end: w.end });
    }
  }
  return merged;
}

/**
 * Builds an FFmpeg `volume='<expr>':eval=frame` filter that ducks music by `duckDb`
 * strictly inside valid `[speechStart, speechEnd]` windows, by `gapDb` everywhere else, and
 * ignores beats where `speechStart === null`. Without any window the music keeps its full level.
 *
 * @param {Array<{ start?: number|null, end?: number|null, speechStart?: number|null, speechEnd?: number|null }>} speechWindows
 * @param {number} [duckDb=-18]
 * @param {number} [gapDb=0]
 * @returns {string}
 */
export function buildDuckingVolumeFilter(speechWindows, duckDb = DEFAULT_DUCK_DB, gapDb = 0) {
  if (typeof duckDb !== 'number' || !Number.isFinite(duckDb)) {
    throw new RangeError(`duckDb must be a finite number (got ${duckDb})`);
  }
  if (typeof gapDb !== 'number' || !Number.isFinite(gapDb)) {
    throw new RangeError(`gapDb must be a finite number (got ${gapDb})`);
  }

  const windows = normalizeSpeechWindows(speechWindows);
  if (windows.length === 0 || (duckDb === 0 && gapDb === 0)) {
    return "volume='1':eval=frame";
  }

  const duckGain = Math.pow(10, duckDb / 20).toFixed(4);
  const gapGain = gapDb === 0 ? '1' : Math.pow(10, gapDb / 20).toFixed(4);
  const condition = windows
    .map((w) => `between(t,${w.start.toFixed(3)},${w.end.toFixed(3)})`)
    .join('+');

  return `volume='if(${condition},${duckGain},${gapGain})':eval=frame`;
}

/**
 * Normalizes speech clip descriptors for FFmpeg mixing, skipping beats without a valid
 * wav path or with `start === null` / `speechStart === null`.
 */
function normalizeSpeechClips(speechClips) {
  if (!Array.isArray(speechClips)) return [];

  const valid = [];
  for (const clip of speechClips) {
    if (!clip || typeof clip !== 'object') continue;
    const wavPath = clip.wavPath ?? clip.path ?? clip.file ?? clip.wavFile ?? null;
    if (typeof wavPath !== 'string' || wavPath.trim().length === 0) continue;

    const hasSpeechFields = Object.hasOwn(clip, 'speechStart') || Object.hasOwn(clip, 'speechEnd');
    const rawStart = hasSpeechFields ? clip.speechStart : clip.start;
    const rawEnd = hasSpeechFields ? clip.speechEnd : clip.end;

    if (rawStart === null || typeof rawStart !== 'number' || !Number.isFinite(rawStart) || rawStart < 0) {
      continue;
    }

    const end =
      rawEnd !== null && typeof rawEnd === 'number' && Number.isFinite(rawEnd) && rawEnd > rawStart
        ? rawEnd
        : null;

    valid.push({
      wavPath,
      start: rawStart,
      end,
    });
  }
  return valid;
}

/**
 * Builds the FFmpeg argument list for mixing music (with frame-evaluated volume ducking),
 * SFX, and delayed TTS speech clips via unnormalized `amix` and `-14 LUFS` `loudnorm`
 * to 48 kHz AAC 192 kbps (`soundtrack.m4a`).
 *
 * @param {{
 *   musicWav: string,
 *   sfxWav: string,
 *   speechClips?: Array<{ wavPath?: string|null, path?: string|null, start?: number|null, end?: number|null, speechStart?: number|null, speechEnd?: number|null }>,
 *   outM4a: string,
 *   ttsEnabled?: boolean,
 *   speechWindows?: Array<object>|null,
 *   duckDb?: number,
 *   gapDb?: number
 * }} params
 * @returns {string[]}
 */
export function buildMixFfmpegArgs({
  musicWav,
  sfxWav,
  speechClips = [],
  outM4a,
  ttsEnabled,
  speechWindows = null,
  duckDb = DEFAULT_DUCK_DB,
  gapDb = DEFAULT_GAP_DB,
} = {}) {
  if (typeof musicWav !== 'string' || musicWav.trim().length === 0) {
    throw new Error('buildMixFfmpegArgs requires a non-empty musicWav path');
  }
  if (typeof sfxWav !== 'string' || sfxWav.trim().length === 0) {
    throw new Error('buildMixFfmpegArgs requires a non-empty sfxWav path');
  }
  if (typeof outM4a !== 'string' || outM4a.trim().length === 0) {
    throw new Error('buildMixFfmpegArgs requires a non-empty outM4a path');
  }

  const normalizedClips = normalizeSpeechClips(speechClips);
  const effectiveTts = typeof ttsEnabled === 'boolean' ? ttsEnabled : normalizedClips.length > 0;
  const activeClips = effectiveTts ? normalizedClips : [];
  const duckSource = effectiveTts ? (Array.isArray(speechWindows) ? speechWindows : activeClips) : [];

  const filterParts = [`[0:a]${buildDuckingVolumeFilter(duckSource, duckDb, gapDb)}[music]`];
  const mixInputs = ['[music]', '[1:a]'];

  for (let i = 0; i < activeClips.length; i += 1) {
    const delayMs = Math.max(0, Math.round(activeClips[i].start * 1000));
    const inputIdx = 2 + i;
    filterParts.push(`[${inputIdx}:a]adelay=${delayMs}:all=1[sp${i}]`);
    mixInputs.push(`[sp${i}]`);
  }

  const totalInputs = 2 + activeClips.length;
  filterParts.push(
    `${mixInputs.join('')}amix=inputs=${totalInputs}:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=11[out]`,
  );

  const args = ['-y', '-i', musicWav, '-i', sfxWav];
  for (const clip of activeClips) {
    args.push('-i', clip.wavPath);
  }
  args.push(
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '[out]',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    String(SAMPLE_RATE),
    '-ac',
    '2',
    outM4a,
  );

  return args;
}

/**
 * Extracts valid speech windows and resolved TTS clip descriptors from a TimingManifest.
 */
export function collectTimingSpeechData(timing, ttsDir = null, fallbackDir = null) {
  const speechWindows = [];
  const speechClips = [];

  for (const scene of timing?.scenes ?? []) {
    for (const beat of scene?.beats ?? []) {
      if (
        beat?.speechStart === null ||
        beat?.speechEnd === null ||
        typeof beat?.speechStart !== 'number' ||
        typeof beat?.speechEnd !== 'number' ||
        !Number.isFinite(beat.speechStart) ||
        !Number.isFinite(beat.speechEnd) ||
        beat.speechEnd <= beat.speechStart
      ) {
        continue;
      }

      speechWindows.push({ start: beat.speechStart, end: beat.speechEnd });

      if (typeof beat.wavFile === 'string' && beat.wavFile.trim().length > 0) {
        const resolvedWav = path.isAbsolute(beat.wavFile)
          ? beat.wavFile
          : path.resolve(ttsDir ?? fallbackDir ?? '.', beat.wavFile);
        speechClips.push({
          wavPath: resolvedWav,
          start: beat.speechStart,
          end: beat.speechEnd,
        });
      }
    }
  }

  return { speechWindows, speechClips };
}

export function parseArgs(argv) {
  let episodeDir = null;
  let timingPath = null;
  let outPath = null;
  let ttsDir = null;
  let wavOnly = false;

  const usage =
    'Usage: node audio/synth16bit.mjs --episode <dir> --timing <timing.json> --out <soundtrack.m4a> [--tts-dir <dir>] [--wav-only]';

  function readFlagValue(flag, inlineVal, index) {
    if (inlineVal !== null) {
      if (inlineVal.length === 0) throw new Error(`${flag} requires a value`);
      return { value: inlineVal, consumedNext: false };
    }
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) throw new Error(`${flag} requires a value`);
    return { value: next, consumedNext: true };
  }

  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    const eqIdx = raw.startsWith('--') ? raw.indexOf('=') : -1;
    const flag = eqIdx !== -1 ? raw.slice(0, eqIdx) : raw;
    const inlineVal = eqIdx !== -1 ? raw.slice(eqIdx + 1) : null;

    if (flag === '--episode') {
      const { value, consumedNext } = readFlagValue(flag, inlineVal, i);
      episodeDir = value;
      if (consumedNext) i += 1;
    } else if (flag === '--timing') {
      const { value, consumedNext } = readFlagValue(flag, inlineVal, i);
      timingPath = value;
      if (consumedNext) i += 1;
    } else if (flag === '--out') {
      const { value, consumedNext } = readFlagValue(flag, inlineVal, i);
      outPath = value;
      if (consumedNext) i += 1;
    } else if (flag === '--tts-dir') {
      const { value, consumedNext } = readFlagValue(flag, inlineVal, i);
      ttsDir = value;
      if (consumedNext) i += 1;
    } else if (flag === '--wav-only' && inlineVal === null) {
      wavOnly = true;
    } else {
      throw new Error(`Unknown option: ${raw}\n${usage}`);
    }
  }

  if (!episodeDir || !timingPath || !outPath) {
    throw new Error(usage);
  }

  return { episodeDir, timingPath, outPath, ttsDir, wavOnly };
}

let episodeImportNonce = 0;

async function loadEpisodeFromDir(episodeDir) {
  const resolvedDir = path.resolve(episodeDir);
  const metaPath = path.join(resolvedDir, 'meta.json');
  const scenesPath = path.join(resolvedDir, 'scenes.mjs');

  if (!fs.existsSync(metaPath)) {
    throw new Error(`Missing meta.json in ${resolvedDir}`);
  }
  if (!fs.existsSync(scenesPath)) {
    throw new Error(`Missing scenes.mjs in ${resolvedDir}`);
  }

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  episodeImportNonce += 1;
  const scenesUrl = `${pathToFileURL(scenesPath).href}?v=${episodeImportNonce}`;
  const scenesMod = await import(scenesUrl);
  const episode = scenesMod.episode ?? scenesMod.default;
  if (!episode || !Array.isArray(episode.scenes)) {
    throw new Error(`scenes.mjs in ${resolvedDir} must export an episode object with scenes[]`);
  }

  return { meta, episode };
}

export async function runSynthCli({
  episodeDir,
  timingPath,
  outPath,
  ttsDir = null,
  wavOnly = false,
}) {
  const { meta, episode } = await loadEpisodeFromDir(episodeDir);
  const resolvedTiming = path.resolve(timingPath);
  if (!fs.existsSync(resolvedTiming)) {
    throw new Error(`Missing timing manifest: ${resolvedTiming}`);
  }
  const timing = JSON.parse(fs.readFileSync(resolvedTiming, 'utf8'));

  const musicMood = meta?.musicMood ?? 'curious_science';
  const ttsEnabled =
    typeof timing.ttsEnabled === 'boolean' ? timing.ttsEnabled : Boolean(meta?.tts?.enabled);

  const { musicPcm, sfxPcm, sampleRate } = synthesizeBedAndSfx({
    episode,
    timing,
    musicMood,
    ttsEnabled,
  });

  const musicWavBuf = encodeWavMono16(musicPcm, sampleRate);
  const sfxWavBuf = encodeWavMono16(sfxPcm, sampleRate);

  const { speechWindows, speechClips } = ttsEnabled
    ? collectTimingSpeechData(timing, ttsDir, path.dirname(resolvedTiming))
    : { speechWindows: [], speechClips: [] };

  const resolvedOut = path.resolve(outPath);

  if (wavOnly) {
    const outIsExistingDir = fs.existsSync(resolvedOut) && fs.statSync(resolvedOut).isDirectory();
    const targetDir = outIsExistingDir ? resolvedOut : path.dirname(resolvedOut);
    const stem = outIsExistingDir
      ? null
      : path.basename(resolvedOut, path.extname(resolvedOut));

    fs.mkdirSync(targetDir, { recursive: true });
    const musicWavPath = path.join(targetDir, stem ? `${stem}.music.wav` : 'music.wav');
    const sfxWavPath = path.join(targetDir, stem ? `${stem}.sfx.wav` : 'sfx.wav');

    fs.writeFileSync(musicWavPath, musicWavBuf);
    fs.writeFileSync(sfxWavPath, sfxWavBuf);

    const ffmpegArgs = buildMixFfmpegArgs({
      musicWav: musicWavPath,
      sfxWav: sfxWavPath,
      speechClips,
      outM4a: resolvedOut,
      ttsEnabled,
      speechWindows,
    });

    return {
      musicWav: musicWavPath,
      sfxWav: sfxWavPath,
      outM4a: null,
      ffmpegArgs,
      sampleRate,
      totalSamples: musicPcm.length,
    };
  }

  for (const clip of speechClips) {
    if (!fs.existsSync(clip.wavPath)) {
      throw new Error(`Missing TTS WAV file referenced by timing.json: ${clip.wavPath}`);
    }
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'synth16bit-'));
  try {
    const musicWavPath = path.join(tmpDir, 'music.wav');
    const sfxWavPath = path.join(tmpDir, 'sfx.wav');
    fs.writeFileSync(musicWavPath, musicWavBuf);
    fs.writeFileSync(sfxWavPath, sfxWavBuf);

    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });

    const ffmpegArgs = buildMixFfmpegArgs({
      musicWav: musicWavPath,
      sfxWav: sfxWavPath,
      speechClips,
      outM4a: resolvedOut,
      ttsEnabled,
      speechWindows,
    });

    try {
      execFileSync('ffmpeg', ffmpegArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      const stderr = err?.stderr ? String(err.stderr).trim() : '';
      const detail = stderr || (err instanceof Error ? err.message : String(err));
      throw new Error(`ffmpeg audio mix failed: ${detail}`);
    }

    return {
      musicWav: null,
      sfxWav: null,
      outM4a: resolvedOut,
      ffmpegArgs,
      sampleRate,
      totalSamples: musicPcm.length,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const result = await runSynthCli(args);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}
