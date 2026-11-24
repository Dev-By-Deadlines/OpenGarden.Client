export interface ChunkCoord {
  chunkX: number;
  chunkY: number;
}

// The contract rule: chunk = floor(cell / chunkSize) on each axis.
export function cellToChunk(
  cellX: number,
  cellY: number,
  chunkSize: number,
): ChunkCoord {
  return {
    chunkX: Math.floor(cellX / chunkSize),
    chunkY: Math.floor(cellY / chunkSize),
  };
}

// Two chunks are the same chunk if both coordinates match.
export function isSameChunk(a: ChunkCoord, b: ChunkCoord): boolean {
  return a.chunkX === b.chunkX && a.chunkY === b.chunkY;
}
