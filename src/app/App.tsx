import { useEffect, useState } from "react";
import { GameHub } from "../net/gameHub";
import { bootstrap } from "../net/bootstrap";
import { PixiCanvas } from "../render/PixiCanvas";
import { Hud } from "../ui/Hud";

function App() {
  const [hub, setHub] = useState<GameHub | null>(null);

  useEffect(() => {
    let cancelled = false;
    const h = new GameHub();

    bootstrap(h)
      .then(() => {
        if (!cancelled) setHub(h);
      })
      .catch((e) => {
        if (!cancelled) console.error(e);
      });

    return () => {
      cancelled = true;
      void h.disconnect();
    };
  }, []);

  if (!hub) return null;
  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <PixiCanvas hub={hub} />
      <Hud />
    </div>
  );
}

export default App;
