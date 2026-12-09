import { useEffect, useState } from "react";
import { logout } from "../api/auth";
import {
  plantKey,
  useGameStore,
} from "../state/gameStore";
import { parseUtc } from "../world/grid";
import { PLANT_COLORS, PLANT_TYPE_IDS, colorToCss } from "../world/palette";
import { AuthModal, type AuthMode } from "./AuthModal";
import { TutorialModal } from "./TutorialModal";

const TOAST_ACCENT: Record<string, string> = {
  error: "bg-red-400",
  success: "bg-emerald-400",
  info: "bg-sky-400",
};

// Plain hex colors for the energy bar, so it never depends on how the
// browser handles Tailwind's modern color syntax.
const ENERGY_RED = "#ef4444";
const ENERGY_ORANGE = "#fb923c";
const ENERGY_YELLOW = "#facc15";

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

  // Visual only: the bar turns orange, then red, as energy runs low.
  const accent = pct <= 15 ? ENERGY_RED : pct <= 35 ? ENERGY_ORANGE : ENERGY_YELLOW;

  return (
    <div className="w-28 rounded-lg border border-white/10 bg-neutral-900/70 px-2 py-1.5 backdrop-blur-sm sm:w-52 sm:px-2.5 sm:py-2">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-white/60">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill={accent}>
            <path d="M13.5 1 4 13.5h6.2L8.8 23 20 9.8h-6.6L13.5 1z" />
          </svg>
          <span className="hidden sm:inline">Energy</span>
        </div>
        <div
          className="text-xs font-bold tabular-nums sm:text-sm"
          style={{ color: pct <= 35 ? accent : undefined }}
        >
          {energy}
          <span className="text-[10px] font-normal text-white/50 sm:text-xs"> / {player.maxEnergy}</span>
        </div>
      </div>
      <div
        className="mt-1 h-2 overflow-hidden rounded-full sm:mt-1.5 sm:h-2.5"
        style={{ backgroundColor: "rgba(255,255,255,0.15)" }}
      >
        <div
          className="rounded-full transition-[width] duration-500 ease-out"
          style={{ height: "100%", width: `${pct}%`, backgroundColor: accent }}
        />
      </div>
    </div>
  );
}

function AccountBar({ onAuthChanged }: { onAuthChanged: () => void }) {
  const me = useGameStore((s) => s.me);
  const [mode, setMode] = useState<AuthMode | null>(null);

  if (!me) return null;
  const isGuest = me.role === "Guest";
  const btn =
    "rounded-md border border-white/10 bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide transition hover:border-white/25 hover:bg-white/20 sm:px-2 sm:py-1 sm:text-[11px]";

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
      <div className="flex max-w-full flex-col gap-1 rounded-lg border border-white/10 bg-neutral-900/70 px-2 py-1.5 backdrop-blur-sm sm:max-w-[60vw] sm:gap-1.5 sm:px-2.5 sm:py-2">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
          <div className="min-w-0">
            <div className="max-w-[9rem] truncate text-xs font-bold sm:max-w-none sm:text-sm">
              {me.userName}
            </div>
            <div className="hidden text-[11px] uppercase tracking-wide text-white/60 sm:block">
              {me.role}
            </div>
          </div>
          <div className="flex gap-1 sm:gap-1.5">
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
        </div>
        {isGuest && (
          <div className="hidden text-[10px] leading-tight text-white/50 sm:block">
            Register for more energy and faster regen.
          </div>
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
    <div className="grid grid-cols-8 gap-1 rounded-xl border border-white/10 bg-neutral-900/70 p-2 shadow-lg backdrop-blur-sm sm:flex sm:max-w-xl sm:flex-wrap sm:justify-center sm:gap-2 sm:p-3">
      {PLANT_TYPE_IDS.map((id) => {
        const qty = counts.get(id) ?? 0;
        const isSelected = id === selected;
        return (
          <button
            key={id}
            title={PLANT_COLORS[id].name}
            onClick={() => select(id)}
            className={`flex h-9 w-9 flex-col items-center justify-end rounded-lg pb-0.5 text-[10px] font-bold transition duration-150 sm:h-12 sm:w-12 sm:text-xs ${isSelected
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
    <div className="flex flex-col items-center gap-1.5">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-center gap-2 overflow-hidden rounded-lg border border-white/10 bg-neutral-900/80 py-1.5 pl-0 pr-3 text-sm shadow-lg backdrop-blur-sm"
        >
          <div className={`self-stretch w-1 ${TOAST_ACCENT[t.kind]}`} />
          {t.color !== undefined && (
            <div
              className="h-4 w-4 shrink-0 rounded-[3px] border border-white/30"
              style={{ backgroundColor: colorToCss(t.color) }}
            />
          )}
          <span className="font-bold tabular-nums">{t.text}</span>
          {t.count > 1 && (
            <span className="text-xs font-bold tabular-nums text-white/60">
              ×{t.count}
            </span>
          )}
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
      className="pointer-events-none absolute rounded-lg border border-white/10 bg-neutral-900/80 px-2.5 py-2 shadow-lg backdrop-blur-sm"
      style={{ left: hover.screenX + 14, top: hover.screenY + 14 }}
    >
      <div className="flex items-center gap-2">
        <div
          className="h-4 w-4 shrink-0 rounded-[3px] border border-white/30"
          style={{ backgroundColor: color ? colorToCss(color.color) : "#f0f" }}
        />
        <div className="text-sm font-bold">{color?.name ?? "Unknown"}</div>
        <div className="text-[11px] tabular-nums text-white/40">
          {hover.cellX}, {hover.cellY}
        </div>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 text-xs">
        <span
          className={`h-1.5 w-1.5 rounded-full ${ripe ? "bg-emerald-400" : "bg-yellow-400"}`}
        />
        <span className="text-white/80 tabular-nums">
          {ripe ? "Fully grown" : `Growing, ${Math.ceil(msLeft / 1000)}s left`}
        </span>
      </div>
      <div className="mt-1 text-[11px] uppercase tracking-wide text-white/50">
        Planted by {plant.plantedBy ?? "System"}
      </div>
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
        className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-neutral-900/70 text-sm font-bold backdrop-blur-sm transition hover:scale-105 hover:bg-neutral-800/80 sm:h-9 sm:w-9 sm:text-base"
      >
        ?
      </button>
      {open && <TutorialModal onClose={close} />}
    </>
  );
}

// Copies text, with a fallback for plain-http pages and old mobile browsers.
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "0";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
function Coordinates() {
  const cell = useGameStore((s) => s.cameraCell);
  const [copied, setCopied] = useState(false);

  if (!cell) return null;
  const text = `${cell.cellX}, ${cell.cellY}`;

  const copy = async () => {
    // Full link, so pasting it in Discord opens the game at this spot.
    const link = `${window.location.origin}${window.location.pathname}#${cell.cellX},${cell.cellY}`;
    const ok = await copyText(link);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } else {
      useGameStore.getState().pushToast("Couldn't copy the link.", "error");
    }
  };

  return (
    <button
      onClick={() => void copy()}
      title="Click to copy a link to this spot"
      className="rounded-lg border border-white/10 bg-neutral-900/70 px-2 py-1 text-left backdrop-blur-sm transition hover:border-white/25 hover:bg-neutral-800/80 sm:px-2.5 sm:py-1.5"
    >
      <div className="hidden text-[11px] uppercase tracking-wide text-white/60 sm:block">
        {copied ? "Link copied" : "Position"}
      </div>
      <div className="text-xs font-bold tabular-nums sm:text-sm">
        {copied ? "Copied" : text}
      </div>
    </button>
  );
}

export function Hud({ onAuthChanged }: { onAuthChanged: () => void }) {
  return (
    // If the palette is still under the phone's navigation buttons, replace
    // 0.75rem with a bigger value (e.g. 3.5rem) in the bottom padding below.
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex shrink-0 flex-col items-start gap-2">
          <EnergyBar />
          <Coordinates />
        </div>
        <div className="flex min-w-0 flex-col items-end gap-2">
          <div className="pointer-events-auto max-w-full">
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
