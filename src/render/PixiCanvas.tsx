import { useEffect, useRef } from "react";
import { Application, Graphics } from "pixi.js";
import { Viewport } from "pixi-viewport";
import type { GameHub } from "../net/gameHub";
import { useGameStore, plantKey } from "../state/gameStore";
import { cellToChunk, isSameChunk, type ChunkCoord } from "../world/chunks";
import { getPlantColor } from "../world/palette";
import { CELL_SIZE, plantSize, worldToCell, parseUtc } from "../world/grid";
import { HARVEST_MESSAGES, PLANT_MESSAGES, outcomeMessage } from "../world/outcomes";

// Client-side spam guard. The server enforces its own cooldown (GDD: 0.3s).
const ACTION_COOLDOWN_MS = 300;

export function PixiCanvas({ hub }: { hub: GameHub }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const config = useGameStore.getState().config;
    if (!host || !config) return;

    const worldSize = config.mapSize * CELL_SIZE;
    const app = new Application();
    const disposers: Array<() => void> = [];
    let cancelled = false;
    let initialized = false;

    app
      .init({ resizeTo: host, background: 0x1a1a1a })
      .then(() => {
        initialized = true;
        if (cancelled) {
          app.destroy(true, { children: true });
          return;
        }
        host.appendChild(app.canvas);

        const viewport = new Viewport({
          screenWidth: app.screen.width,
          screenHeight: app.screen.height,
          worldWidth: worldSize,
          worldHeight: worldSize,
          events: app.renderer.events,
        });
        app.stage.addChild(viewport);
        viewport
          .drag()
          .pinch()
          .wheel()
          .clampZoom({ minScale: 0.04, maxScale: 2 })
          .clamp({ direction: "all" });
        viewport.moveCenter(worldSize / 2, worldSize / 2);
        app.renderer.on("resize", (w, h) => viewport.resize(w, h));

        viewport.addChild(
          new Graphics().rect(0, 0, worldSize, worldSize).fill(0x0b0d12),
        );
        const plantLayer = new Graphics();
        viewport.addChild(plantLayer);

        const redraw = () => {
          const { plants, serverTimeOffsetMs } = useGameStore.getState();
          const now = Date.now() + serverTimeOffsetMs;
          const growthMs = config.growthTimeSeconds * 1000;
          plantLayer.clear();
          for (const p of plants.values()) {
            const color = getPlantColor(p.plantTypeId)?.color ?? 0xff00ff;
            const progress = 1 - (parseUtc(p.ripeAt) - now) / growthMs;
            const size = plantSize(progress);
            const offset = (CELL_SIZE - size) / 2; // center in the cell
            plantLayer
              .rect(p.x * CELL_SIZE + offset, p.y * CELL_SIZE + offset, size, size)
              .fill(color);
          }
        };

        redraw();
        disposers.push(
          useGameStore.subscribe((s, prev) => {
            if (s.plants !== prev.plants) redraw();
          }),
        );
        const timer = setInterval(redraw, 1000); // sprout -> ripe
        disposers.push(() => clearInterval(timer));

        // --- chunk loading ---
        let current: ChunkCoord | null = null;
        let latestRequest = 0; // id of the newest LoadNearbyObjects call
        const loadAround = async () => {
          const c = viewport.center;
          const { cellX, cellY } = worldToCell(c.x, c.y);
          const chunk = cellToChunk(cellX, cellY, config.chunkSize);
          if (current && isSameChunk(current, chunk)) return;
          current = chunk;
          const requestId = ++latestRequest;
          try {
            const res = await hub.loadNearbyObjects(chunk.chunkX, chunk.chunkY);
            // Ignore the response if we were destroyed or a newer request exists.
            if (cancelled || requestId !== latestRequest) return;
            useGameStore.getState().replacePlants(res.plants);
          } catch (e) {
            console.error(e);
            // Allow a retry the next time the camera moves.
            if (requestId === latestRequest) current = null;
          }
        };
        viewport.on("moved", () => void loadAround());
        void loadAround();

        // --- live updates ---
        disposers.push(
          hub.onWorldUpdated((cells) =>
            useGameStore.getState().applyWorldUpdates(cells),
          ),
        );

        // --- click to harvest / plant (ignores drags) ---
        let lastActionAt = 0;
        const act = async (cellX: number, cellY: number) => {
          const nowMs = Date.now();
          if (nowMs - lastActionAt < ACTION_COOLDOWN_MS) return;
          lastActionAt = nowMs;

          const { plants, selectedPlantTypeId, setPlayer } =
            useGameStore.getState();
          try {
            if (plants.has(plantKey(cellX, cellY))) {
              const r = await hub.harvest(cellX, cellY);
              setPlayer(r.playerState);
              if (r.outcome === "Success") {
                if (r.seedsGained > 0) {
                  useGameStore
                    .getState()
                    .pushToast(`+${r.seedsGained} seeds`, "success");
                }
              } else {
                const msg = outcomeMessage(HARVEST_MESSAGES, r.outcome);
                if (msg) useGameStore.getState().pushToast(msg, "error");
              }
            } else {
              const r = await hub.plant(selectedPlantTypeId, cellX, cellY);
              setPlayer(r.playerState);
              if (r.outcome !== "Success") {
                const msg = outcomeMessage(PLANT_MESSAGES, r.outcome);
                if (msg) useGameStore.getState().pushToast(msg, "error");
              }
            }
          } catch (e) {
            console.error(e);
          }
        };
        viewport.on("clicked", (e) => {
          const { cellX, cellY } = worldToCell(e.world.x, e.world.y);
          void act(cellX, cellY);
        });
      })
      .catch(console.error);

    return () => {
      cancelled = true;
      disposers.forEach((d) => d());
      if (initialized) app.destroy(true, { children: true });
    };
  }, [hub]);

  return <div ref={hostRef} className="h-screen w-screen" />;
}
