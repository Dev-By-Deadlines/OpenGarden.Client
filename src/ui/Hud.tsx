import { useEffect, useState } from "react";
import { logout } from "../api/auth";
import {
  plantKey,
  useGameStore,
  type ToastKind,
} from "../state/gameStore";
import { parseUtc } from "../world/grid";
import { PLANT_COLORS, PLANT_TYPE_IDS, colorToCss } from "../world/palette";
import { AuthModal, type AuthMode } from "./AuthModal";
import { TutorialModal } from "./TutorialModal";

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

function AccountBar({ onAuthChanged }: { onAuthChanged: () => void }) {
  const me = useGameStore((s) => s.me);
  const [mode, setMode] = useState<AuthMode | null>(null);

  if (!me) return null;
  const isGuest = me.role === "Guest";
  const btn = "rounded bg-white/10 px-2 py-1 text-xs font-bold hover:bg-white/20";

  const handleLogout = async () => {
    try {
      await logout();
      onAuthChanged();
    } catch (e) {
      useGameStore
        .getState()
        .pushToast(e instanceof Error ? e.message : "Logout failed", "error");
    }
  };

  return (
    <>
      <div className="flex items-center gap-2 rounded bg-black/60 p-2 text-sm">
        <div>
          <div className="font-bold">{me.userName}</div>
          <div className="text-xs text-white/60">{me.role}</div>
        </div>
        {isGuest ? (
          <>
            <button className={btn} onClick={() => setMode("register")}>
              Register
            </button>
            <button className={btn} onClick={() => setMode("login")}>
              Log in
            </button>
          </>
        ) : (
          <button className={btn} onClick={() => void handleLogout()}>
            Log out
          </button>
        )}
      </div>
      {mode && (
        <AuthModal
          mode={mode}
          onClose={() => setMode(null)}
          onDone={() => {
            setMode(null);
            onAuthChanged();
          }}
        />
      )}
    </>
  );
}

function SeedPalette() {
  const player = useGameStore((s) => s.player);
  const selected = useGameStore((s) => s.selectedPlantTypeId);
  const select = useGameStore((s) => s.setSelectedPlantType);

  const counts = new Map(player?.seeds.map((s) => [s.plantTypeId, s.quantity]));

  return (
    <div className="flex max-w-xl flex-wrap justify-center gap-2 rounded-xl border border-white/10 bg-neutral-900/70 p-3 shadow-lg backdrop-blur-sm">
      {PLANT_TYPE_IDS.map((id) => {
        const qty = counts.get(id) ?? 0;
        const isSelected = id === selected;
        return (
          <button
            key={id}
            title={PLANT_COLORS[id].name}
            onClick={() => select(id)}
            className={`flex h-12 w-12 flex-col items-center justify-end rounded-lg pb-0.5 text-xs font-bold transition duration-150 ${isSelected
              ? "scale-110 outline outline-2 outline-offset-2 outline-white"
              : "outline-none hover:scale-105 hover:brightness-110 hover:ring-2 hover:ring-white/40"
              } ${qty === 0 && !isSelected ? "opacity-40 hover:opacity-70" : ""}`}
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

const TUTORIAL_SEEN_KEY = "opengarden.tutorialSeen";

function readTutorialSeen(): boolean {
  try {
    return localStorage.getItem(TUTORIAL_SEEN_KEY) === "1";
  } catch {
    return false; // storage blocked: just show it
  }
}

function Tutorial() {
  // Opens automatically the first time, and again whenever "?" is clicked.
  const [open, setOpen] = useState(() => !readTutorialSeen());

  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(TUTORIAL_SEEN_KEY, "1");
    } catch {
      // ignore: it will just show again next visit
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="How to play"
        className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-neutral-900/70 text-base font-bold backdrop-blur-sm transition hover:scale-105 hover:bg-neutral-800/80"
      >
        ?
      </button>
      {open && <TutorialModal onClose={close} />}
    </>
  );
}

export function Hud({ onAuthChanged }: { onAuthChanged: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
      <div className="flex items-start justify-between">
        <div className="pointer-events-auto">
          <EnergyBar />
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto">
            <AccountBar onAuthChanged={onAuthChanged} />
          </div>
          <div className="pointer-events-auto">
            <Tutorial />
          </div>
        </div>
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
