import { builtBoards, type GameBoardSetup } from "../../src/core/board";
import { GAME_MODES, type GameMode } from "../../src/core/gameModes";
import { FRAMES_PER_SECOND, type MatchSetup, type SeatSetup } from "../../src/core/match";

/** Every set of 2 to 4 games, 11 in all. */
export function gameSets(): GameMode[][] {
  const sets = Array.from({ length: 2 ** GAME_MODES.length }, (_, bits) => GAME_MODES.filter((_, i) => bits & (1 << i)));
  return sets.filter((games) => games.length >= 2);
}

/** The set in a given order, so that every game comes first and last somewhere. Presets alternate. */
export function boardsFor(games: readonly GameMode[], turn: number): GameBoardSetup[] {
  return games.map((_, i) => {
    const gameMode = games[(i + turn) % games.length]!;
    const presets = builtBoards().filter((board) => board.gameMode === gameMode);
    return presets[(i + turn) % presets.length]!;
  });
}

export function swapSeat([board, ...otherBoards]: readonly GameBoardSetup[]): SeatSetup {
  return { board: board!, otherBoards };
}

/** Everyone's boards in their order, and the seconds from one swap to the next. */
export const swapMatch = (seats: readonly (readonly GameBoardSetup[])[], seconds: number): MatchSetup => ({
  matchType: "swap", swapFrames: seconds * FRAMES_PER_SECOND, seats: seats.map(swapSeat),
});

/** `count` players, each with another set of games, order and presets than the ones before. */
export const swapCrowd = (count: number) => Array.from({ length: count }, (_, i) => boardsFor(gameSets()[(i * 3) % gameSets().length]!, i));
