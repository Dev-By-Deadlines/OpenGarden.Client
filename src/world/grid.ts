export const CELL_SIZE = 64; // pixels per cell in world space

export function worldToCell(worldX: number, worldY: number) {
  return {
    cellX: Math.floor(worldX / CELL_SIZE),
    cellY: Math.floor(worldY / CELL_SIZE),
  };
}

export function cellToWorld(cellX: number, cellY: number) {
  return { worldX: cellX * CELL_SIZE, worldY: cellY * CELL_SIZE };
}
