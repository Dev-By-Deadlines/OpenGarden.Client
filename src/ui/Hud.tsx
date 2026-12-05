import { useEffect, useState } from "react";
import { useGameStore, type ToastKind } from "../state/gameStore";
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

export function Hud() {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
      <div className="pointer-events-auto self-start">
        <EnergyBar />
      </div>
      <div className="pointer-events-none flex flex-col items-center gap-2">
        <Toasts />
        <div className="pointer-events-auto">
          <SeedPalette />
        </div>
      </div>
    </div>
  );
}
