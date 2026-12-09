import { useEffect, useState } from "react";
import { RateLimitError } from "../api/auth";
import { GameHub } from "../net/gameHub";
import { bootstrap } from "../net/bootstrap";
import { PixiCanvas } from "../render/PixiCanvas";
import { Hud } from "../ui/Hud";
import { StatusScreen } from "../ui/StatusScreen";

type Phase =
  | { kind: "loading" }
  | { kind: "error"; message: string; rateLimited: boolean }
  | { kind: "ready"; hub: GameHub };

function App() {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  // Bumping this re-runs the effect, which starts a fresh connection.
  const [attempt, setAttempt] = useState(0);
  const [connectionLost, setConnectionLost] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const h = new GameHub();

    bootstrap(h)
      .then(() => {
        if (cancelled) return;
        h.onClosed(() => setConnectionLost(true));
        setPhase({ kind: "ready", hub: h });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        console.error(e);
        const raw = e instanceof Error ? e.message : String(e);
        // A 429 can also surface from SignalR's negotiate request, where it
        // only appears inside the error text.
        const rateLimited = e instanceof RateLimitError || raw.includes("429");
        setPhase({
          kind: "error",
          rateLimited,
          message: rateLimited
            ? e instanceof RateLimitError
              ? raw
              : "Too many requests from this network. Please wait a moment and try again."
            : raw,
        });
      });

    return () => {
      cancelled = true;
      void h.disconnect();
    };
  }, [attempt]);

  // Used by Retry, the lost-connection banner and after login/register/logout:
  // the hub connection belongs to whoever's cookie it started with, so we
  // reconnect from scratch.
  const reconnect = () => {
    setConnectionLost(false);
    setPhase({ kind: "loading" });
    setAttempt((a) => a + 1);
  };

  if (phase.kind === "loading") {
    return <StatusScreen message="Connecting to the garden..." />;
  }
  if (phase.kind === "error") {
    return (
      <StatusScreen
        message={phase.rateLimited ? "Slow down a little" : "Can't reach the server"}
        detail={phase.message}
        onRetry={reconnect}
        retryCooldownSeconds={phase.rateLimited ? 10 : 2}
      />
    );
  }
  return (
    <div className="fixed inset-0 overflow-hidden">
      <PixiCanvas hub={phase.hub} />
      <Hud onAuthChanged={reconnect} />
      {connectionLost && (
        <div
          className="absolute inset-x-0 top-0 flex items-center justify-center gap-3 p-2 text-sm font-bold"
          style={{ zIndex: 50, backgroundColor: "#b91c1c" }}
        >
          Connection lost.
          <button
            onClick={reconnect}
            className="rounded px-3 py-1"
            style={{
              backgroundColor: "rgba(255,255,255,0.2)",
              border: "1px solid rgba(255,255,255,0.3)",
            }}
          >
            Reconnect
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
