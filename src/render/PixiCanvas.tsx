import { useEffect, useRef } from "react";
import { Application, Graphics } from "pixi.js";
import { Viewport } from "pixi-viewport";

// Temporary: 256 cells * 16px. Real values come from GetGameConfig later.
const WORLD_SIZE = 256 * 16;
export function PixiCanvas() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const app = new Application();
    let cancelled = false;
    let initialized = false;

    // Pixi v8 setup is async.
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
          worldWidth: WORLD_SIZE,
          worldHeight: WORLD_SIZE,
          events: app.renderer.events, // lets the viewport receive mouse/touch input
        });
        app.stage.addChild(viewport);

        viewport.drag().pinch().wheel().clampZoom({ minScale: 0.25, maxScale: 8 });

        // Placeholder "map" so you can see the camera moving.
        viewport.addChild(new Graphics().rect(0, 0, WORLD_SIZE, WORLD_SIZE).fill(0x2d4a2d));

        // Keep the camera in sync when the window resizes.
        app.renderer.on("resize", (w, h) => viewport.resize(w, h));
      })
      .catch(console.error);

    // Cleanup
    return () => {
      cancelled = true;
      if (initialized) app.destroy(true, { children: true });
    };
  }, []);

  return <div ref={hostRef} className="h-screen w-screen" />;
}
