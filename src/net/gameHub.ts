import {
  HubConnection,
  HubConnectionBuilder,
  LogLevel,
} from "@microsoft/signalr";
import { API_URL, ensureAuthenticated } from "../api/auth";
import type {
  GameConfig,
  HarvestResult,
  LoadNearbyObjectsResult,
  PlantResult,
  PlayerState,
  WorldCellUpdate,
} from "../types";

export class GameHub {
  private connection: HubConnection;
  private disposed = false;

  constructor() {
    this.connection = new HubConnectionBuilder()
      .withUrl(`${API_URL}/hubs/game`, { withCredentials: true })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Information)
      .build();
  }

  async connect(): Promise<void> {
    await ensureAuthenticated();
    // disconnect() may have been called while we were authenticating
    // (React StrictMode does this in dev). Don't start a dead connection.
    if (this.disposed) return;
    await this.connection.start();
  }

  disconnect(): Promise<void> {
    this.disposed = true;
    return this.connection.stop();
  }

  // Fires when the connection is gone for good (automatic reconnect gave up,
  // or the server closed it). Not fired by our own disconnect().
  onClosed(handler: () => void): () => void {
    const wrapped = () => {
      if (!this.disposed) handler();
    };
    this.connection.onclose(wrapped);
    return () => { };
  }

  // --- Server methods (client -> server) ---

  getGameConfig(): Promise<GameConfig> {
    return this.connection.invoke<GameConfig>("GetGameConfig");
  }

  getPlayerState(): Promise<PlayerState | null> {
    return this.connection.invoke<PlayerState | null>("GetPlayerState");
  }

  loadNearbyObjects(
    chunkX: number,
    chunkY: number,
  ): Promise<LoadNearbyObjectsResult> {
    return this.connection.invoke<LoadNearbyObjectsResult>(
      "LoadNearbyObjects",
      chunkX,
      chunkY,
    );
  }

  plant(
    plantTypeId: number,
    cellX: number,
    cellY: number,
  ): Promise<PlantResult> {
    return this.connection.invoke<PlantResult>(
      "Plant",
      plantTypeId,
      cellX,
      cellY,
    );
  }

  harvest(cellX: number, cellY: number): Promise<HarvestResult> {
    return this.connection.invoke<HarvestResult>("Harvest", cellX, cellY);
  }

  // --- Events (server -> client). Returns an "unsubscribe" function. ---

  onWorldUpdated(handler: (cells: WorldCellUpdate[]) => void): () => void {
    this.connection.on("WorldUpdated", handler);
    return () => this.connection.off("WorldUpdated", handler);
  }
}
