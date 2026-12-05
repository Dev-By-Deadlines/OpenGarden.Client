import { useEffect, useState } from "react";
import {
  plantKey,
  useGameStore,
  type ToastKind,
} from "../state/gameStore";
import { parseUtc } from "../world/grid";
import { PLANT_COLORS, PLANT_TYPE_IDS, colorToCss } from "../world/palette";

const TOAST_STYLES: Record<ToastKind, string> = {
  error: "bg-red-700/90",
  success: "bg-green-700/90",
  info: "bg-sky-700/90",
};

function EnergyBar() {
  const player = useGameStore((s) => s.player);
  const updatedAt = useGameStore((s) => s.playerUpdatedAt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  if (!player) return null;
  // Per the contract: one point per energyRegenSeconds since the state arrived.
  const gained = Math.floor((now - updatedAt) / (player.energyRegenSeconds * 1000));
  const energy = Math.min(player.energy + gained, player.maxEnergy);
  const pct = (energy / player.maxEnergy) * 100;

  return (
    <div className="w-64 rounded bg-black/60 p-2 text-sm">
      <div>Energy {energy} / {player.maxEnergy}</div>
      <div className="mt-1 h-2 rounded bg-white/20">
        <div className="h-2 rounded bg-yellow-400" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function SeedPalette() {
  const player = useGameStore((s) => s.player);
  const selected = useGameStore((s) => s.selectedPlantTypeId);
  const select = useGameStore((s) => s.setSelectedPlantType);

  const counts = new Map(player?.seeds.map((s) => [s.plantTypeId, s.quantity]));

  return (
    <div className="flex flex-wrap justify-center gap-1 rounded bg-black/60 p-2">
      {PLANT_TYPE_IDS.map((id) => {
        const qty = counts.get(id) ?? 0;
        return (
          <button
            key={id}
            title={PLANT_COLORS[id].name}
            onClick={() => select(id)}
            className={`flex h-12 w-12 flex-col items-center justify-end rounded border-2 pb-0.5 text-xs font-bold ${id === selected ? "border-white" : "border-transparent"
              } ${qty === 0 ? "opacity-40" : ""}`}
            style={{ backgroundColor: colorToCss(PLANT_COLORS[id].color) }}
          >
            <span className="rounded bg-black/60 px-1">{qty}</span>
          </button>
        );
      })}
    </div>
  );
}

function Toasts() {
  const toasts = useGameStore((s) => s.toasts);
  return (
    <div className="flex flex-col items-center gap-1">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`rounded px-3 py-1 text-sm ${TOAST_STYLES[t.kind]}`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

function Tooltip() {
  const hover = useGameStore((s) => s.hover);
  const plants = useGameStore((s) => s.plants);
  const offsetMs = useGameStore((s) => s.serverTimeOffsetMs);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);

  if (!hover) return null;
  const plant = plants.get(plantKey(hover.cellX, hover.cellY));
  if (!plant) return null;

  const color = PLANT_COLORS[plant.plantTypeId];
  const msLeft = parseUtc(plant.ripeAt) - (now + offsetMs);
  const ripe = msLeft <= 0;

  return (
    <div
      className="pointer-events-none absolute rounded bg-black/80 px-2 py-1 text-xs"
      style={{ left: hover.screenX + 14, top: hover.screenY + 14 }}
    >
      <div className="flex items-center gap-1 font-bold">
        <span
          className="inline-block h-3 w-3 rounded-sm"
          style={{ backgroundColor: color ? colorToCss(color.color) : "#f0f" }}
        />
        {color?.name ?? "Unknown"} ({hover.cellX}, {hover.cellY})
      </div>
      <div>{ripe ? "Fully grown" : `Growing: ${Math.ceil(msLeft / 1000)}s left`}</div>
      <div>Planted by: {plant.plantedBy ?? "System"}</div>
    </div>
  );
}

export function Hud() {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
      <div className="pointer-events-auto self-start">
        <EnergyBar />
      </div>
      <Tooltip />
      <div className="pointer-events-none flex flex-col items-center gap-2">
        <Toasts />
        <div className="pointer-events-auto">
          <SeedPalette />
        </div>
      </div>
    </div>
  );
}
