import { useEffect } from "react";
import { GameHub } from "../net/gameHub";
import { PixiCanvas } from "../render/PixiCanvas";

function App() {
  useEffect(() => {
    let cancelled = false;
    const hub = new GameHub();

    (async () => {
      await hub.connect();
      const config = await hub.getGameConfig();
      const state = await hub.getPlayerState();
      if (!cancelled) console.log("config", config, "state", state);
    })().catch((e) => {
      if (!cancelled) console.error(e);
    });

    return () => {
      cancelled = true;
      void hub.disconnect();
    };
  }, []);

  return <PixiCanvas />;
}

export default App;
