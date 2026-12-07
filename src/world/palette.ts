export interface PlantColor {
  name: string;
  color: number; // 0xRRGGBB, used directly by Pixi for tinting
}

export const PLANT_COLORS: Record<number, PlantColor> = {
  1: { name: "Red", color: 0xe84855 },
  2: { name: "Orange", color: 0xf28c28 },
  3: { name: "Yellow", color: 0xf6d365 },
  4: { name: "Light Green", color: 0x7bc96f },
  5: { name: "Dark Green", color: 0x3f8f55 },
  6: { name: "Teal", color: 0x2a9d8f },
  7: { name: "Light Blue", color: 0x7ccbee },
  8: { name: "Blue", color: 0x2786d8 },
  9: { name: "Dark Blue", color: 0x245a9b },
  10: { name: "Purple", color: 0x8055a5 },
  11: { name: "Pink", color: 0xf08ab5 },
  12: { name: "Brown", color: 0x8b5a45 },
  13: { name: "White", color: 0xffffff },
  14: { name: "Light Gray", color: 0xc7c7c7 },
  15: { name: "Dark Gray", color: 0x666666 },
  16: { name: "Black", color: 0x000000 },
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
