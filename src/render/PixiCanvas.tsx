import { useEffect, useRef } from "react";
import { Application, Graphics } from "pixi.js";
import { Viewport } from "pixi-viewport";
import type { GameHub } from "../net/gameHub";
import { useGameStore, plantKey } from "../state/gameStore";
import { cellToChunk, isSameChunk, type ChunkCoord } from "../world/chunks";
import { getPlantColor } from "../world/palette";
import { parseCellHash } from "../world/link";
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

// Zoom used when jumping to a shared location (1 = a cell is 128 px).
const LINK_ZOOM = 0.3;

// Below this on-screen size, a growth sub-pixel is drawn merged into
// bigger blocks. Same shape, far fewer rects.
const MIN_SUBPIXEL_SCREEN_PX = 0.6;

// Ground checker: only drawn when a cell is at least this big on screen.
const GROUND_MIN_CELL_PX = 20;
// Every other cell, a hair lighter than the 0x0b0d12 background.
const GROUND_COLOR = 0x0c0f14;

// World feedback effects.
const PLANT_FLASH_MS = 300;
const HARVEST_BURST_MS = 450;
const BURST_PARTICLES = 8;
const MAX_EFFECTS = 60;

interface Effect {
  kind: "plant" | "harvest";
  cellX: number;
  cellY: number;
  color: number;
  start: number;
}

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
          .clampZoom({ minScale: 0.02, maxScale: 2 })
          .clamp({ direction: "all" });

        // Jump to a shared "#x,y" location if there is one.
        const goToHash = () => {
          const target = parseCellHash(window.location.hash, config.mapSize);
          if (!target) return false;
          viewport.moveCenter(
            (target.cellX + 0.5) * CELL_SIZE,
            (target.cellY + 0.5) * CELL_SIZE,
          );
          viewport.setZoom(LINK_ZOOM, true);
          return true;
        };
        if (!goToHash()) {
          viewport.moveCenter(worldSize / 2, worldSize / 2);
          viewport.setZoom(0.04, true);
        }

        viewport.addChild(
          new Graphics().rect(0, 0, worldSize, worldSize).fill(0x0b0d12),
        );
        const groundLayer = new Graphics();
        viewport.addChild(groundLayer);
        const plantLayer = new Graphics();
        viewport.addChild(plantLayer);
        const effectLayer = new Graphics();
        viewport.addChild(effectLayer);
        const hoverLayer = new Graphics();
        viewport.addChild(hoverLayer);
        const overlayLayer = new Graphics();
        viewport.addChild(overlayLayer);

        // --- ground texture (only visible cells, only when zoomed in) ---
        const drawGround = () => {
          groundLayer.clear();
          if (CELL_SIZE * viewport.scale.x < GROUND_MIN_CELL_PX) return;

          const topLeft = viewport.toWorld(0, 0);
          const bottomRight = viewport.toWorld(
            app.screen.width,
            app.screen.height,
          );
          const min = worldToCell(topLeft.x, topLeft.y);
          const max = worldToCell(bottomRight.x, bottomRight.y);
          const minX = Math.max(0, min.cellX);
          const minY = Math.max(0, min.cellY);
          const maxX = Math.min(config.mapSize - 1, max.cellX);
          const maxY = Math.min(config.mapSize - 1, max.cellY);

          for (let cy = minY; cy <= maxY; cy++) {
            for (let cx = minX; cx <= maxX; cx++) {
              if ((cx + cy) % 2 === 0) {
                groundLayer.rect(
                  cx * CELL_SIZE,
                  cy * CELL_SIZE,
                  CELL_SIZE,
                  CELL_SIZE,
                );
              }
            }
          }
          groundLayer.fill(GROUND_COLOR);
        };

        // --- plant drawing (only what is on screen) ---
        // True while at least one drawn plant is still growing. The growth
        // timer only redraws when this is true.
        let growingVisible = false;

        // Scratch buffer for merged blocks, reused for every plant.
        const blockMask = new Uint8Array(TOTAL_PIXELS);

        const redraw = () => {
          const { plants, serverTimeOffsetMs } = useGameStore.getState();
          const now = Date.now() + serverTimeOffsetMs;
          const growthMs = config.growthTimeSeconds * 1000;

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

          // Merge factor: 1 = every sub-pixel, 2 = 2x2 blocks, and so on.
          const subScreen = SUBPIXEL_SIZE * viewport.scale.x;
          let step = 1;
          while (step < GROWTH_GRID && subScreen * step < MIN_SUBPIXEL_SCREEN_PX) {
            step *= 2;
          }
          const blocks = GROWTH_GRID / step;
          const blockSize = SUBPIXEL_SIZE * step;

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

            const order = pixelOrderFor(p.x, p.y, ripeAtMs);

            if (step === 1) {
              // Zoomed in: every filled sub-pixel.
              for (let k = 0; k < filled; k++) {
                const idx = order[k];
                plantLayer.rect(
                  px + (idx % GROWTH_GRID) * SUBPIXEL_SIZE,
                  py + Math.floor(idx / GROWTH_GRID) * SUBPIXEL_SIZE,
                  SUBPIXEL_SIZE,
                  SUBPIXEL_SIZE,
                );
              }
            } else {
              // Zoomed out: mark which blocks contain a filled sub-pixel,
              // then draw one rect per block.
              blockMask.fill(0, 0, blocks * blocks);
              for (let k = 0; k < filled; k++) {
                const idx = order[k];
                const col = idx % GROWTH_GRID;
                const row = Math.floor(idx / GROWTH_GRID);
                blockMask[Math.floor(row / step) * blocks + Math.floor(col / step)] = 1;
              }
              for (let b = 0; b < blocks * blocks; b++) {
                if (!blockMask[b]) continue;
                plantLayer.rect(
                  px + (b % blocks) * blockSize,
                  py + Math.floor(b / blocks) * blockSize,
                  blockSize,
                  blockSize,
                );
              }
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
            if (!cancelled) {
              drawGround();
              redraw();
            }
          });
        };

        app.renderer.on("resize", (w, h) => {
          viewport.resize(w, h);
          scheduleRedraw();
        });

        drawGround();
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

        // --- world feedback effects (plant flash, harvest burst) ---
        const effects: Effect[] = [];
        let effectsDirty = false; // true while the layer has something drawn

        const isOnScreen = (cellX: number, cellY: number) => {
          const topLeft = viewport.toWorld(0, 0);
          const bottomRight = viewport.toWorld(
            app.screen.width,
            app.screen.height,
          );
          const wx = cellX * CELL_SIZE;
          const wy = cellY * CELL_SIZE;
          return (
            wx + CELL_SIZE >= topLeft.x &&
            wx <= bottomRight.x &&
            wy + CELL_SIZE >= topLeft.y &&
            wy <= bottomRight.y
          );
        };

        const addEffect = (
          kind: Effect["kind"],
          cellX: number,
          cellY: number,
          plantTypeId: number,
        ) => {
          if (effects.length >= MAX_EFFECTS) return;
          if (!isOnScreen(cellX, cellY)) return;
          effects.push({
            kind,
            cellX,
            cellY,
            color: getPlantColor(plantTypeId)?.color ?? 0xffffff,
            start: performance.now(),
          });
        };

        const tickEffects = () => {
          if (effects.length === 0) {
            if (effectsDirty) {
              effectLayer.clear();
              effectsDirty = false;
            }
            return;
          }
          effectLayer.clear();
          effectsDirty = true;
          const now = performance.now();

          for (let i = effects.length - 1; i >= 0; i--) {
            const e = effects[i];
            const duration =
              e.kind === "plant" ? PLANT_FLASH_MS : HARVEST_BURST_MS;
            const t = (now - e.start) / duration;
            if (t >= 1) {
              effects.splice(i, 1);
              continue;
            }
            const x = e.cellX * CELL_SIZE;
            const y = e.cellY * CELL_SIZE;

            if (e.kind === "plant") {
              // Soft flash of the plant color that fades out.
              effectLayer
                .rect(x, y, CELL_SIZE, CELL_SIZE)
                .fill({ color: e.color, alpha: (1 - t) * 0.55 });
            } else {
              // Squares flying outward from the cell center, shrinking.
              const cx = x + CELL_SIZE / 2;
              const cy = y + CELL_SIZE / 2;
              const dist = CELL_SIZE * (0.25 + 0.65 * t);
              const size = (CELL_SIZE / 7) * (1 - t * 0.5);
              for (let k = 0; k < BURST_PARTICLES; k++) {
                const angle = (k / BURST_PARTICLES) * Math.PI * 2 + Math.PI / 8;
                effectLayer.rect(
                  cx + Math.cos(angle) * dist - size / 2,
                  cy + Math.sin(angle) * dist - size / 2,
                  size,
                  size,
                );
              }
              effectLayer.fill({ color: e.color, alpha: 1 - t });
            }
          }
        };
        app.ticker.add(tickEffects);
        disposers.push(() => app.ticker.remove(tickEffects));

        // --- hover highlight ---
        const drawHover = () => {
          hoverLayer.clear();
          const { hover, plants, selectedPlantTypeId } =
            useGameStore.getState();
          if (!hover) return;

          // Occupied cell: white brackets (click = harvest).
          // Empty cell: brackets in the selected seed color (click = plant).
          const occupied = plants.has(plantKey(hover.cellX, hover.cellY));
          const color = occupied
            ? 0xffffff
            : (getPlantColor(selectedPlantTypeId)?.color ?? 0xffffff);

          const x = hover.cellX * CELL_SIZE;
          const y = hover.cellY * CELL_SIZE;
          const t = Math.max(SUBPIXEL_SIZE, 2 / viewport.scale.x);
          const arm = Math.min(Math.max(CELL_SIZE / 4, t * 3), CELL_SIZE / 2);

          const corner = (right: boolean, bottom: boolean) => {
            const hx = right ? x + CELL_SIZE - arm : x;
            const hy = bottom ? y + CELL_SIZE - t : y;
            hoverLayer.rect(hx, hy, arm, t); // horizontal bar
            const vx = right ? x + CELL_SIZE - t : x;
            const vy = bottom ? y + CELL_SIZE - arm : y + t;
            hoverLayer.rect(vx, vy, t, arm - t); // vertical bar, no overlap
          };
          corner(false, false);
          corner(true, false);
          corner(false, true);
          corner(true, true);
          hoverLayer.fill({ color, alpha: 0.95 });
        };

        // Hover redraws are batched to one per frame.
        let hoverQueued = false;
        const scheduleHover = () => {
          if (hoverQueued) return;
          hoverQueued = true;
          requestAnimationFrame(() => {
            hoverQueued = false;
            if (!cancelled) drawHover();
          });
        };

        disposers.push(
          useGameStore.subscribe((s, prev) => {
            const a = s.hover;
            const b = prev.hover;
            if (
              a?.cellX !== b?.cellX ||
              a?.cellY !== b?.cellY ||
              s.selectedPlantTypeId !== prev.selectedPlantTypeId
            ) {
              scheduleHover();
              return;
            }
            // Plants changed: only matters if the hovered cell flipped
            // between empty and occupied.
            if (a && s.plants !== prev.plants) {
              const key = plantKey(a.cellX, a.cellY);
              if (s.plants.has(key) !== prev.plants.has(key)) scheduleHover();
            }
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
          scheduleHover();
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

        // Mouse position -> cell. The last screen position is remembered so the
        // hover can be recomputed when the camera moves under a still mouse.
        let lastPointer: { x: number; y: number } | null = null;
        const updateHover = () => {
          if (!lastPointer) return;
          const { x: screenX, y: screenY } = lastPointer;
          const world = viewport.toWorld(screenX, screenY);
          const { cellX, cellY } = worldToCell(world.x, world.y);
          const inside =
            cellX >= 0 && cellY >= 0 && cellX < config.mapSize && cellY < config.mapSize;
          useGameStore
            .getState()
            .setHover(inside ? { cellX, cellY, screenX, screenY } : null);
        };
        const onPointerMove = (e: PointerEvent) => {
          const rect = host.getBoundingClientRect();
          lastPointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
          updateHover();
        };
        const onPointerLeave = () => {
          lastPointer = null;
          useGameStore.getState().setHover(null);
        };
        host.addEventListener("pointermove", onPointerMove);
        host.addEventListener("pointerleave", onPointerLeave);

        const onContextMenu = (e: Event) => e.preventDefault();
        host.addEventListener("contextmenu", onContextMenu);
        disposers.push(() =>
          host.removeEventListener("contextmenu", onContextMenu),
        );

        viewport.on("moved", updateHover);
        viewport.on("zoomed", updateHover);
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
        // --- camera center -> coordinates readout ---
        const updateCameraCell = () => {
          const c = viewport.center;
          const { cellX, cellY } = worldToCell(c.x, c.y);
          useGameStore.getState().setCameraCell({
            cellX: Math.min(Math.max(cellX, 0), config.mapSize - 1),
            cellY: Math.min(Math.max(cellY, 0), config.mapSize - 1),
          });
        };
        viewport.on("moved", updateCameraCell);
        updateCameraCell();

        // Pasting a new "#x,y" into an already open tab also jumps there.
        const onHashChange = () => {
          if (!goToHash()) return;
          updateCameraCell();
          void loadAround();
          scheduleRedraw();
        };
        window.addEventListener("hashchange", onHashChange);
        disposers.push(() =>
          window.removeEventListener("hashchange", onHashChange),
        );

        viewport.on("moved", () => void loadAround());
        void loadAround();

        // --- live updates (also spawns the world feedback effects) ---
        disposers.push(
          hub.onWorldUpdated((cells) => {
            const before = useGameStore.getState().plants;
            for (const cell of cells) {
              const old = before.get(plantKey(cell.x, cell.y));
              if (cell.plant && !old) {
                addEffect("plant", cell.x, cell.y, cell.plant.plantTypeId);
              } else if (!cell.plant && old) {
                addEffect("harvest", cell.x, cell.y, old.plantTypeId);
              }
            }
            useGameStore.getState().applyWorldUpdates(cells);
          }),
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
                  const color =
                    r.plantTypeId != null
                      ? getPlantColor(r.plantTypeId)?.color
                      : undefined;
                  useGameStore
                    .getState()
                    .pushToast(`+${r.seedsGained} seeds`, "success", color);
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

  return <div ref={hostRef} className="h-full w-full" />;
}
