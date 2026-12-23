import type { BoardSetup } from "../../src/core/board";
import type { CpuLevel } from "../../src/core/cpu/levels";
import type { PlaytestCase } from "../../tools/playtest/playRound";
import type { PlayerSpec } from "../../tools/playtest/players";

export const cpu = (level: CpuLevel): PlayerSpec => ({ kind: "cpu", level });

export function duel(board: BoardSetup, ...players: PlayerSpec[]): PlaytestCase {
  const matchType = board.gameMode === "fusion" ? "fusion" : "versus";
  return { name: "duel", match: { matchType, seats: players.map(() => ({ board })) }, players, rounds: 1, firstSeed: 1 };
}

export const blobPanel: BoardSetup = { gameMode: "fusion", games: ["blob", "panel"] };
