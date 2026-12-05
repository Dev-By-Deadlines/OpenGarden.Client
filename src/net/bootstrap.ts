import type { GameHub } from "./gameHub";
import { getMe } from "../api/auth";
import { useGameStore } from "../state/gameStore";

export async function bootstrap(hub: GameHub): Promise<void> {
  await hub.connect();
  const store = useGameStore.getState();
  store.setMe(await getMe());
  store.setConfig(await hub.getGameConfig());
  const player = await hub.getPlayerState();
  if (player) store.setPlayer(player);
}
