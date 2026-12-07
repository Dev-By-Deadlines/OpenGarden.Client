import { CELL_SIZE } from "./grid";

// The cell is a GROWTH_GRID x GROWTH_GRID grid of sub-pixels.
export const GROWTH_GRID = 16;
export const TOTAL_PIXELS = GROWTH_GRID * GROWTH_GRID;
export const SUBPIXEL_SIZE = CELL_SIZE / GROWTH_GRID;

// The sprout is a centered 2x2 block.
export const SPROUT_PIXELS = 4;

// How many different fill orders exist. Each plant picks one by hash.
const ORDER_COUNT = 64;

// Small seeded PRNG (mulberry32): same seed -> same sequence on every client.
function mulberry32(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Builds one fill order: the centered 2x2 sprout first, then every other
// sub-pixel in shuffled order. Values are indices: row * GROWTH_GRID + col.
function buildOrder(seed: number): Uint8Array {
  const rand = mulberry32(seed);
  const half = GROWTH_GRID / 2;
  const sprout = [
    (half - 1) * GROWTH_GRID + (half - 1),
    (half - 1) * GROWTH_GRID + half,
    half * GROWTH_GRID + (half - 1),
    half * GROWTH_GRID + half,
  ];
  const rest: number[] = [];
  for (let i = 0; i < TOTAL_PIXELS; i++) {
    if (!sprout.includes(i)) rest.push(i);
  }
  // Fisher-Yates shuffle
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return Uint8Array.from([...sprout, ...rest]);
}

// Fixed seed: changing it (or this file) changes how plants look for everyone.
const ORDERS: Uint8Array[] = Array.from({ length: ORDER_COUNT }, (_, i) =>
  buildOrder(0x9e3779b1 + i * 7919),
);

// The fill order for one plant. Deterministic from its position and ripe time,
// so every client draws the same pattern.
export function pixelOrderFor(
  cellX: number,
  cellY: number,
  ripeAtMs: number,
): Uint8Array {
  let h = Math.imul(cellX, 73856093) ^ Math.imul(cellY, 19349663);
  h ^= ripeAtMs >>> 0; // keeps the low 32 bits of the timestamp
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h ^= h >>> 16;
  return ORDERS[(h >>> 0) % ORDER_COUNT];
}

// progress 0..1 (1 = ripe) -> how many sub-pixels are filled.
export function filledPixelCount(progress: number): number {
  if (progress >= 1) return TOTAL_PIXELS;
  const p = Math.max(progress, 0);
  return SPROUT_PIXELS + Math.floor(p * (TOTAL_PIXELS - SPROUT_PIXELS));
}
