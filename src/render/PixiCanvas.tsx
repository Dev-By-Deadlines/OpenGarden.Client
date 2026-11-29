import { useEffect, useRef } from "react";
import { Application } from "pixi.js";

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
