import type { HarvestOutcome, PlantOutcome } from "../types";

export const PLANT_MESSAGES: Record<PlantOutcome, string | null> = {
  Success: null,
  CellOccupied: "That cell is already taken.",
  OutOfBounds: "Outside the map.",
  UnknownPlantType: "Unknown color.",
  NotEnoughEnergy: "Not enough energy.",
  NoSeeds: "No seeds of that color. Harvest ripe pixels to get more.",
};

export const HARVEST_MESSAGES: Record<HarvestOutcome, string | null> = {
  Success: null,
  CellEmpty: "Nothing to harvest here.",
  OutOfBounds: "Outside the map.",
  NotEnoughEnergy: "Not enough energy.",
};

export function outcomeMessage(
  messages: Record<string, string | null>,
  outcome: string,
): string | null {
  return messages[outcome] ?? null;
}
