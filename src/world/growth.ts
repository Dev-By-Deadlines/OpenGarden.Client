import { CELL_SIZE } from "./grid";

// The cell is a GROWTH_GRID x GROWTH_GRID grid of sub-pixels.
export const GROWTH_GRID = 16;
export const TOTAL_PIXELS = GROWTH_GRID * GROWTH_GRID;
export const SUBPIXEL_SIZE = CELL_SIZE / GROWTH_GRID;

// The seed is a centered 2x2 block.
export const SPROUT_PIXELS = 4;

// How many different growth shapes exist. Each plant picks one by hash.
const ORDER_COUNT = 64;

// How much more likely a cell touching only ONE filled neighbor is picked.
// Higher = thinner, more branching plants. 1 = plain blob growth.
const SPUR_BIAS = 4;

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

// Builds one growth order. Values are sub-pixel indices (row * GROWTH_GRID + col).
// order[0..3] is the seed; every later pixel touches an earlier one.
function buildOrder(seed: number): Uint8Array {
  const rand = mulberry32(seed);
  const filled = new Uint8Array(TOTAL_PIXELS);
  const order: number[] = [];
  const half = GROWTH_GRID / 2;

  const fill = (row: number, col: number) => {
    const idx = row * GROWTH_GRID + col;
    filled[idx] = 1;
    order.push(idx);
  };

  fill(half - 1, half - 1);
  fill(half - 1, half);
  fill(half, half - 1);
  fill(half, half);

  const isFilled = (row: number, col: number) =>
    row >= 0 && row < GROWTH_GRID && col >= 0 && col < GROWTH_GRID
      ? filled[row * GROWTH_GRID + col] === 1
      : false;

  while (order.length < TOTAL_PIXELS) {
    const candidates: number[] = [];
    const weights: number[] = [];
    let totalWeight = 0;

    for (let row = 0; row < GROWTH_GRID; row++) {
      for (let col = 0; col < GROWTH_GRID; col++) {
        if (filled[row * GROWTH_GRID + col]) continue;
        const neighbors =
          (isFilled(row - 1, col) ? 1 : 0) +
          (isFilled(row + 1, col) ? 1 : 0) +
          (isFilled(row, col - 1) ? 1 : 0) +
          (isFilled(row, col + 1) ? 1 : 0);
        if (neighbors === 0) continue; // must grow from the plant
        const weight = neighbors === 1 ? SPUR_BIAS : 1;
        candidates.push(row * GROWTH_GRID + col);
        weights.push(weight);
        totalWeight += weight;
      }
    }

    let pick = rand() * totalWeight;
    let chosen = candidates[candidates.length - 1];
    for (let i = 0; i < candidates.length; i++) {
      pick -= weights[i];
      if (pick < 0) {
        chosen = candidates[i];
        break;
      }
    }
    fill(Math.floor(chosen / GROWTH_GRID), chosen % GROWTH_GRID);
  }

  return Uint8Array.from(order);
}

// Fixed seeds: changing them (or this file) changes how plants look for everyone.
const ORDERS: Uint8Array[] = Array.from({ length: ORDER_COUNT }, (_, i) =>
  buildOrder(0x9e3779b1 + i * 7919),
);

// The growth order for one plant. Deterministic from its position and ripe
// time, so every client draws the same shape.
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
