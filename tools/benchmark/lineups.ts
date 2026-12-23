import { builtBoards } from "../../src/core/board";
import { hasScriptedPlayer } from "../playtest/players";
import { playRound, type PlaytestCase, type RoundResult } from "../playtest/playRound";
import type { Recording } from "../playtest/recording";

/** Which games share the 99 boards. They take turns, so every game and preset gets an equal share. */
export const LINEUPS = {
  tetra: () => builtBoards().filter((b) => b.gameMode === "tetra"),
  mixed: () => builtBoards(),
};
export type LineupName = keyof typeof LINEUPS;

/**
 * Careful players with some garbage to dig through, so that boards stay busy and alive. Without a
 * scripted player a game gets random buttons, which top out early: the results show how many live.
 */
export function benchmarkCase(lineup: LineupName, boards: number, seed: number): PlaytestCase {
  const pool = LINEUPS[lineup]();
  const seats = Array.from({ length: boards }, (_, i) => ({ board: pool[i % pool.length]! }));
  return {
    name: `${boards} ${lineup} boards`,
    match: { matchType: "versus", seats },
    players: seats.map(({ board }) =>
      hasScriptedPlayer(board.gameMode) ? { kind: "scripted", mistakes: 0, thinkFrames: 8 } : { kind: "random" },
    ),
    rounds: 1,
    firstSeed: seed,
    pressure: { everyFrames: 420, units: 12, growth: 0 },
  };
}

/** Plays the round first, so that measuring replays inputs and counts no player's thinking. */
export function recordBenchmark(lineup: LineupName, boards: number, seed: number, frames: number): Recording {
  const result: RoundResult = playRound(benchmarkCase(lineup, boards, seed), seed, { frameLimit: frames });
  if (result.outcome !== "overLimit") {
    throw new Error(`The benchmark round didn't last ${frames} frames: ${result.problem?.message ?? result.outcome}`);
  }
  return result.problem!.recording;
}
