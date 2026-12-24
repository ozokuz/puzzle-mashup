import type { GameMode } from "../../src/core/gameModes";
import type * as LobbyModule from "../../src/core/room/lobby";
import { boardsFor, swapSetup } from "./swap";

/** One second, so that garbage often travels across a swap. */
const INTERVAL = 60;
let games: readonly GameMode[] = [];

export function chooseGames(chosen: readonly GameMode[]): void {
  games = chosen;
}

/**
 * For `vi.mock` of the lobby module: every round is a Swap round with the games of `chooseGames`, whatever the lobby
 * says. The host's room and the guests' rooms all make their rounds from it. This file must not import the lobby.
 */
export async function lobbyWithSwap(load: () => Promise<typeof LobbyModule>): Promise<typeof LobbyModule> {
  const lobby = await load();
  return {
    ...lobby,
    matchSetupOf: (of, players = of.seats.map((_, seat) => seat)) => swapSetup(players.map((seat) => boardsFor(games, seat)), INTERVAL),
  };
}
