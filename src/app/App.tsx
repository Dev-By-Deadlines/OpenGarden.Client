import { useEffect, useState } from "react";
import { GameHub } from "../net/gameHub";
import { bootstrap } from "../net/bootstrap";
import { PixiCanvas } from "../render/PixiCanvas";
import { Hud } from "../ui/Hud";
import { StatusScreen } from "../ui/StatusScreen";

type Phase =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; hub: GameHub };

function App() {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  // Bumping this re-runs the effect, which starts a fresh connection.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const h = new GameHub();

    bootstrap(h)
      .then(() => {
        if (!cancelled) setPhase({ kind: "ready", hub: h });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        console.error(e);
        setPhase({
          kind: "error",
          message: e instanceof Error ? e.message : String(e),
        });
      });

    return () => {
      cancelled = true;
      void h.disconnect();
    };
  }, [attempt]);

  // Used by Retry and after login/register/logout: the hub connection belongs
  // to whoever's cookie it started with, so we reconnect from scratch.
  const reconnect = () => {
    setPhase({ kind: "loading" });
    setAttempt((a) => a + 1);
  };

  if (phase.kind === "loading") {
    return <StatusScreen message="Connecting to the garden..." />;
  }
  if (phase.kind === "error") {
    return (
      <StatusScreen
        message="Can't reach the server"
        detail={phase.message}
        onRetry={reconnect}
      />
    );
  }
  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <PixiCanvas hub={phase.hub} />
      <Hud onAuthChanged={reconnect} />
    </div>
  );
}

export default App;
