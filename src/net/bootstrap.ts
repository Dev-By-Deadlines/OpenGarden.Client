import type { GameHub } from "./gameHub";
import { useGameStore } from "../state/gameStore";

export async function bootstrap(hub: GameHub): Promise<void> {
  await hub.connect();
  const store = useGameStore.getState();
  store.setConfig(await hub.getGameConfig());
  const player = await hub.getPlayerState();
  if (player) store.setPlayer(player);
}
