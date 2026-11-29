export interface PlantColor {
  name: string;
  color: number; // 0xRRGGBB, used directly by Pixi for tinting
}

export const PLANT_COLORS: Record<number, PlantColor> = {
  1: { name: "Red", color: 0xe43b44 },
  2: { name: "Orange", color: 0xf77622 },
  3: { name: "Yellow", color: 0xfee761 },
  4: { name: "Light Green", color: 0x63c74d },
  5: { name: "Dark Green", color: 0x3e8948 },
  6: { name: "Teal", color: 0x1ba6a6 },
  7: { name: "Light Blue", color: 0x73c2fb },
  8: { name: "Blue", color: 0x0099db },
  9: { name: "Dark Blue", color: 0x124e89 },
  10: { name: "Purple", color: 0x68386c },
  11: { name: "Pink", color: 0xff80a4 },
  12: { name: "Brown", color: 0x733e39 },
  13: { name: "White", color: 0xffffff },
  14: { name: "Light Gray", color: 0xc0cbdc },
  15: { name: "Dark Gray", color: 0x5a6988 },
  16: { name: "Black", color: 0x181425 },
};

// Ids in order, handy for rendering the palette UI.
export const PLANT_TYPE_IDS: number[] = Object.keys(PLANT_COLORS).map(Number);

// Returns undefined for an id we don't know (e.g. the server added a type).
export function getPlantColor(plantTypeId: number): PlantColor | undefined {
  return PLANT_COLORS[plantTypeId];
}

// 0xe43b44 -> "#e43b44", for CSS / React.
export function colorToCss(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}
