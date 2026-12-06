export interface SeedStack {
  plantTypeId: number;
  quantity: number;
}
export interface PlayerState {
  energy: number;
  maxEnergy: number;
  energyRegenSeconds: number;
  seeds: SeedStack[];
}

export interface GameConfig {
  mapSize: number;
  chunkSize: number;
  renderDistance: number;
  harvestCost: number;
  plantCost: number;
  growthTimeSeconds: number;
  serverTimeUnixMilliseconds: number;
}

export interface Plant {
  x: number;
  y: number;
  plantTypeId: number;
  ripeAt: string; // ISO UTC string, e.g. "2026-11-02T12:00:00Z"
  plantedBy: string | null;
}

export interface LoadNearbyObjectsResult {
  plants: Plant[];
}

// One entry of the WorldUpdated event. plant === null means "cell is now empty".
export interface WorldCellUpdate {
  x: number;
  y: number;
  plant: Plant | null;
}

export type PlantOutcome =
  | "Success"
  | "CellOccupied"
  | "OutOfBounds"
  | "UnknownPlantType"
  | "NotEnoughEnergy"
  | "NoSeeds";

export type HarvestOutcome =
  | "Success"
  | "CellEmpty"
  | "OutOfBounds"
  | "NotEnoughEnergy";

export interface PlantResult {
  outcome: PlantOutcome;
  playerState: PlayerState;
}

export interface HarvestResult {
  outcome: HarvestOutcome;
  plantTypeId: number | null;
  seedsGained: number;
  playerState: PlayerState;
}

export interface Me {
  id: string;
  userName: string;
  role: "Guest" | "Member" | "Admin";
}
