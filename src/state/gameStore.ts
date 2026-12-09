import { create } from "zustand";
import type {
  GameConfig,
  Me,
  Plant,
  PlayerState,
  WorldCellUpdate,
} from "../types";

// Plants are stored by cell, so "what is at (x, y)?" is a single lookup.
export function plantKey(x: number, y: number): string {
  return `${x},${y}`;
}

export type ToastKind = "error" | "success" | "info";

export interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
  color?: number;
  // How many times this same message was triggered in a row.
  count: number;
}
let nextToastId = 1;
const MAX_TOASTS = 3;
const TOAST_MS = 2500;
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>();

// The cell under the mouse, plus where the mouse is on screen (for the tooltip).
export interface HoverInfo {
  cellX: number;
  cellY: number;
  screenX: number;
  screenY: number;
}

interface GameStore {
  me: Me | null;
  setMe: (me: Me) => void;

  config: GameConfig | null;
  // serverTime - Date.now(), to correct the client clock (see contract).
  serverTimeOffsetMs: number;
  player: PlayerState | null;
  // Moment the last player state arrived; used for energy regen display.
  playerUpdatedAt: number;

  plants: Map<string, Plant>;

  hover: HoverInfo | null;
  setHover: (hover: HoverInfo | null) => void;

  // Cell under the center of the screen (for the coordinates readout).
  cameraCell: { cellX: number; cellY: number } | null;
  setCameraCell: (cell: { cellX: number; cellY: number }) => void;

  selectedPlantTypeId: number;
  setSelectedPlantType: (id: number) => void;

  toasts: Toast[];
  // kind defaults to "error", so existing calls keep working.
  pushToast: (text: string, kind?: ToastKind, color?: number) => void;

  setConfig: (config: GameConfig) => void;
  setPlayer: (player: PlayerState) => void;
  // Replace everything with the result of LoadNearbyObjects.
  replacePlants: (plants: Plant[]) => void;
  // Apply a WorldUpdated payload: each entry says what the cell is now.
  // The server only sends cells in our subscribed chunks.
  applyWorldUpdates: (cells: WorldCellUpdate[]) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  me: null,
  selectedPlantTypeId: 1,
  config: null,
  serverTimeOffsetMs: 0,
  player: null,
  playerUpdatedAt: 0,
  plants: new Map(),
  hover: null,
  cameraCell: null,
  setCameraCell: (cell) =>
    set((s) =>
      s.cameraCell?.cellX === cell.cellX && s.cameraCell?.cellY === cell.cellY
        ? s
        : { cameraCell: cell },
    ),
  toasts: [],

  setMe: (me) => set({ me }),

  setConfig: (config) =>
    set({
      config,
      serverTimeOffsetMs: config.serverTimeUnixMilliseconds - Date.now(),
    }),

  setPlayer: (player) => set({ player, playerUpdatedAt: Date.now() }),

  setHover: (hover) => set({ hover }),

  replacePlants: (plants) =>
    set({
      plants: new Map(plants.map((p) => [plantKey(p.x, p.y), p])),
    }),

  setSelectedPlantType: (id) => set({ selectedPlantTypeId: id }),

  pushToast: (text, kind = "error", color) => {
    const schedule = (id: number) => {
      clearTimeout(toastTimers.get(id));
      toastTimers.set(
        id,
        setTimeout(() => {
          toastTimers.delete(id);
          set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
        }, TOAST_MS),
      );
    };

    // Same message already showing: bump its counter instead of stacking.
    const existing = get().toasts.find((t) => t.text === text && t.kind === kind);
    if (existing) {
      set((s) => ({
        toasts: s.toasts.map((t) =>
          t.id === existing.id ? { ...t, count: t.count + 1 } : t,
        ),
      }));
      schedule(existing.id);
      return;
    }

    const id = nextToastId++;
    set((s) => ({
      // Keep only the newest MAX_TOASTS.
      toasts: [...s.toasts, { id, text, kind, color, count: 1 }].slice(-MAX_TOASTS),
    }));
    schedule(id);
  },

  applyWorldUpdates: (cells) =>
    set((state) => {
      // New Map so Zustand sees a changed reference (don't mutate in place).
      const next = new Map(state.plants);
      for (const cell of cells) {
        const key = plantKey(cell.x, cell.y);
        if (cell.plant) next.set(key, cell.plant);
        else next.delete(key);
      }
      return { plants: next };
    }),
}));
