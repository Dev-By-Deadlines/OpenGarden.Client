// Parses "#512,300" into a cell, clamped to the map. Returns null if the hash
// is not a coordinate pair.
export function parseCellHash(
  hash: string,
  mapSize: number,
): { cellX: number; cellY: number } | null {
  let text: string;
  try {
    text = decodeURIComponent(hash);
  } catch {
    return null;
  }
  const m = /^#\s*(\d+)\s*,\s*(\d+)\s*$/.exec(text);
  if (!m) return null;
  return {
    cellX: Math.min(Number(m[1]), mapSize - 1),
    cellY: Math.min(Number(m[2]), mapSize - 1),
  };
}
