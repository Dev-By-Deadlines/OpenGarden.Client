import { useEffect, useRef } from "react";
import { Application, Graphics } from "pixi.js";
import { Viewport } from "pixi-viewport";
import type { GameHub } from "../net/gameHub";
import { useGameStore, plantKey } from "../state/gameStore";
import { cellToChunk, isSameChunk, type ChunkCoord } from "../world/chunks";
import { getPlantColor } from "../world/palette";
import { CELL_SIZE, worldToCell, parseUtc } from "../world/grid";
import {
  GROWTH_GRID,
  SUBPIXEL_SIZE,
  TOTAL_PIXELS,
  filledPixelCount,
  pixelOrderFor,
} from "../world/growth";
import { HARVEST_MESSAGES, PLANT_MESSAGES, outcomeMessage } from "../world/outcomes";

// Client-side spam guard. The server enforces its own cooldown (GDD: 0.3s).
const ACTION_COOLDOWN_MS = 300;

// How often to re-check growing plants for new pixels.
const GROWTH_TICK_MS = 500;

// Below this on-screen cell size, individual sub-pixels are invisible, so a
// growing plant is drawn as one square with the same filled area.
const MIN_DETAIL_CELL_PX = 24;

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

        viewport.addChild(
          new Graphics().rect(0, 0, worldSize, worldSize).fill(0x0b0d12),
        );
        const plantLayer = new Graphics();
        viewport.addChild(plantLayer);
        const hoverLayer = new Graphics();
        viewport.addChild(hoverLayer);
        const overlayLayer = new Graphics();
        viewport.addChild(overlayLayer);

        // --- plant drawing (only what is on screen) ---
        // True while at least one drawn plant is still growing. The growth
        // timer only redraws when this is true.
        let growingVisible = false;

        const redraw = () => {
          const { plants, serverTimeOffsetMs } = useGameStore.getState();
          const now = Date.now() + serverTimeOffsetMs;
          const growthMs = config.growthTimeSeconds * 1000;
          const detailed = CELL_SIZE * viewport.scale.x >= MIN_DETAIL_CELL_PX;

          // Visible area in cells, with one cell of margin.
          const topLeft = viewport.toWorld(0, 0);
          const bottomRight = viewport.toWorld(
            app.screen.width,
            app.screen.height,
          );
          const min = worldToCell(topLeft.x, topLeft.y);
          const max = worldToCell(bottomRight.x, bottomRight.y);
          const minX = min.cellX - 1;
          const minY = min.cellY - 1;
          const maxX = max.cellX + 1;
          const maxY = max.cellY + 1;

          growingVisible = false;
          plantLayer.clear();
          for (const p of plants.values()) {
            if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
            const color = getPlantColor(p.plantTypeId)?.color ?? 0xff00ff;
            const ripeAtMs = parseUtc(p.ripeAt);
            const progress = 1 - (ripeAtMs - now) / growthMs;
            const filled = filledPixelCount(progress);
            const px = p.x * CELL_SIZE;
            const py = p.y * CELL_SIZE;

            // Ripe: the whole cell.
            if (filled >= TOTAL_PIXELS) {
              plantLayer.rect(px, py, CELL_SIZE, CELL_SIZE).fill(color);
              continue;
            }
            growingVisible = true;

            // Zoomed far out: one centered square with the same area.
            if (!detailed) {
              const side = CELL_SIZE * Math.sqrt(filled / TOTAL_PIXELS);
              const offset = (CELL_SIZE - side) / 2;
              plantLayer.rect(px + offset, py + offset, side, side).fill(color);
              continue;
            }

            // Zoomed in: draw the filled sub-pixels.
            const order = pixelOrderFor(p.x, p.y, ripeAtMs);
            for (let k = 0; k < filled; k++) {
              const idx = order[k];
              const col = idx % GROWTH_GRID;
              const row = Math.floor(idx / GROWTH_GRID);
              plantLayer.rect(
                px + col * SUBPIXEL_SIZE,
                py + row * SUBPIXEL_SIZE,
                SUBPIXEL_SIZE,
                SUBPIXEL_SIZE,
              );
            }
            plantLayer.fill(color);
          }
        };

        // Many triggers can fire in one frame (pan + store update + resize),
        // so they only ask for a redraw, and it happens once per frame.
        let redrawQueued = false;
        const scheduleRedraw = () => {
          if (redrawQueued) return;
          redrawQueued = true;
          requestAnimationFrame(() => {
            redrawQueued = false;
            if (!cancelled) redraw();
          });
        };

        app.renderer.on("resize", (w, h) => {
          viewport.resize(w, h);
          scheduleRedraw();
        });

        redraw();
        disposers.push(
          useGameStore.subscribe((s, prev) => {
            if (s.plants !== prev.plants) scheduleRedraw();
          }),
        );
        viewport.on("moved", scheduleRedraw);
        viewport.on("zoomed", scheduleRedraw);

        // growth, only while something visible is growing
        const timer = setInterval(() => {
          if (growingVisible) redraw();
        }, GROWTH_TICK_MS);
        disposers.push(() => clearInterval(timer));

        // --- hover highlight ---
        const drawHover = () => {
          hoverLayer.clear();
          const hover = useGameStore.getState().hover;
          if (!hover) return;
          // Keep the outline about 2 screen pixels wide at any zoom.
          const width = 2 / viewport.scale.x;
          hoverLayer
            .rect(
              hover.cellX * CELL_SIZE,
              hover.cellY * CELL_SIZE,
              CELL_SIZE,
              CELL_SIZE,
            )
            .stroke({ width, color: 0xffffff, alpha: 0.9 });
        };
        disposers.push(
          useGameStore.subscribe((s, prev) => {
            const a = s.hover;
            const b = prev.hover;
            if (a?.cellX !== b?.cellX || a?.cellY !== b?.cellY) drawHover();
          }),
        );

        // --- dev chunk overlay (dev builds only, toggle with the C key) ---
        let overlayOn = false;
        let focus: ChunkCoord | null = null;
        const drawOverlay = () => {
          overlayLayer.clear();
          if (!overlayOn) return;
          const chunkPx = config.chunkSize * CELL_SIZE;
          const chunksPerSide = Math.ceil(config.mapSize / config.chunkSize);
          const width = 2 / viewport.scale.x;

          // Chunk boundaries.
          for (let i = 0; i <= chunksPerSide; i++) {
            const p = Math.min(i * chunkPx, worldSize);
            overlayLayer.moveTo(p, 0).lineTo(p, worldSize);
            overlayLayer.moveTo(0, p).lineTo(worldSize, p);
          }
          overlayLayer.stroke({ width, color: 0x00ffff, alpha: 0.5 });

          // Loaded area: the focus chunk plus the server's render distance.
          if (focus) {
            const r = config.renderDistance;
            const minX = Math.max(0, focus.chunkX - r);
            const minY = Math.max(0, focus.chunkY - r);
            const maxX = Math.min(chunksPerSide - 1, focus.chunkX + r);
            const maxY = Math.min(chunksPerSide - 1, focus.chunkY + r);
            overlayLayer
              .rect(
                minX * chunkPx,
                minY * chunkPx,
                (maxX - minX + 1) * chunkPx,
                (maxY - minY + 1) * chunkPx,
              )
              .fill({ color: 0xffff00, alpha: 0.06 });
            overlayLayer
              .rect(
                minX * chunkPx,
                minY * chunkPx,
                (maxX - minX + 1) * chunkPx,
                (maxY - minY + 1) * chunkPx,
              )
              .stroke({ width: width * 2, color: 0xffff00, alpha: 0.9 });
          }
        };
        viewport.on("zoomed", () => {
          drawHover();
          drawOverlay();
        });
        if (import.meta.env.DEV) {
          const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
            if (e.key.toLowerCase() !== "c") return;
            overlayOn = !overlayOn;
            drawOverlay();
          };
          window.addEventListener("keydown", onKeyDown);
          disposers.push(() => window.removeEventListener("keydown", onKeyDown));
        }

        // Mouse position -> cell. Done on the host div so we don't depend on
        // Pixi's event details; viewport.toWorld does screen -> world.
        const onPointerMove = (e: PointerEvent) => {
          const rect = host.getBoundingClientRect();
          const screenX = e.clientX - rect.left;
          const screenY = e.clientY - rect.top;
          const world = viewport.toWorld(screenX, screenY);
          const { cellX, cellY } = worldToCell(world.x, world.y);
          const inside =
            cellX >= 0 && cellY >= 0 && cellX < config.mapSize && cellY < config.mapSize;
          useGameStore
            .getState()
            .setHover(inside ? { cellX, cellY, screenX, screenY } : null);
        };
        const onPointerLeave = () => useGameStore.getState().setHover(null);
        host.addEventListener("pointermove", onPointerMove);
        host.addEventListener("pointerleave", onPointerLeave);
        disposers.push(() => {
          host.removeEventListener("pointermove", onPointerMove);
          host.removeEventListener("pointerleave", onPointerLeave);
          useGameStore.getState().setHover(null);
        });

        // --- chunk loading ---
        let current: ChunkCoord | null = null;
        let latestRequest = 0; // id of the newest LoadNearbyObjects call
        const loadAround = async () => {
          const c = viewport.center;
          const { cellX, cellY } = worldToCell(c.x, c.y);
          const chunk = cellToChunk(cellX, cellY, config.chunkSize);
          if (current && isSameChunk(current, chunk)) return;
          current = chunk;
          focus = chunk;
          drawOverlay();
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
