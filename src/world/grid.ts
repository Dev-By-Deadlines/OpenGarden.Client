export const CELL_SIZE = 128; // pixels per cell in world space

// Fraction of the cell filled while growing: 2/16 -> 4/16 -> 8/16.
// Full size (16/16) is reserved for fully ripe plants.
export const GROWTH_STAGES = [2 / 16, 4 / 16, 8 / 16];

// 0..1 growth progress -> side length of the colored square, in world pixels.
export function plantSize(progress: number): number {
  if (progress >= 1) return CELL_SIZE; // ripe: 16/16
  const p = Math.max(progress, 0);
  const stage = Math.floor(p * GROWTH_STAGES.length); // 0, 1 or 2
  return GROWTH_STAGES[stage] * CELL_SIZE;
}

export function worldToCell(worldX: number, worldY: number) {
  return {
    cellX: Math.floor(worldX / CELL_SIZE),
    cellY: Math.floor(worldY / CELL_SIZE),
  };
}

export function cellToWorld(cellX: number, cellY: number) {
  return { worldX: cellX * CELL_SIZE, worldY: cellY * CELL_SIZE };
}

// Treat timestamps without a timezone designator as UTC.
export function parseUtc(iso: string): number {
  const hasZone = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(iso);
  return Date.parse(hasZone ? iso : `${iso}Z`);
}
