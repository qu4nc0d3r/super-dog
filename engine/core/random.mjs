/**
 * Deterministic, stateless PRNG utilities for pure window.seek(t) rendering.
 */

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const GOLDEN_RATIO_32 = 0x9e3779b1;
const SPLITMIX_INCREMENT = 0x9e3779b9;

/**
 * Computes an unsigned 32-bit FNV-1a hash of the input string.
 * @param {string} str
 * @returns {number} Unsigned 32-bit integer in [0, 0xFFFFFFFF].
 */
export function hashString(str) {
  const input = String(str ?? '');
  let h = FNV_OFFSET_BASIS;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, FNV_PRIME);
  }
  return h >>> 0;
}

/**
 * Creates a deterministic Mulberry32 generator yielding floats in [0, 1).
 * Accepts either a uint32 seed or a string seed (hashed via hashString).
 * @param {number|string} seed
 * @returns {() => number}
 */
export function mulberry32(seed) {
  let state = (typeof seed === 'string' ? hashString(seed) : Number(seed) | 0) >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure, stateless deterministic float in [0, 1) derived from (seed, index).
 * Mixes (hash + index * 0x9e3779b1) through a splitmix32 finalizer so
 * out-of-order seek(t) calls always produce identical values.
 * @param {number|string} seed
 * @param {number} [index=0]
 * @returns {number}
 */
export function seededValue(seed, index = 0) {
  const base = (typeof seed === 'string' ? hashString(seed) : Number(seed) | 0) >>> 0;
  const idx = Math.trunc(Number(index) || 0) | 0;
  let z = (base + Math.imul(idx, GOLDEN_RATIO_32)) >>> 0;
  z = (z + SPLITMIX_INCREMENT) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
  z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
  return ((z ^ (z >>> 15)) >>> 0) / 4294967296;
}
