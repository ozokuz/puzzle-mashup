import { builtBoards, fusionBoards, type BoardSetup } from "../../src/core/board";
import type { MatchSetup } from "../../src/core/match";
import { hasScriptedPlayer } from "../playtest/players";
import { playRound, type PlaytestCase, type RoundResult } from "../playtest/playRound";
import type { Recording } from "../playtest/recording";

/** Which games share the 99 boards. They take turns, so every game and preset gets an equal share. */
export const LINEUPS: Record<"tetra" | "mixed" | "fusion", () => BoardSetup[]> = {
  tetra: () => builtBoards().filter((b) => b.gameMode === "tetra"),
  mixed: () => builtBoards(),
  /** Every combination. Only for live CPUs, since nothing scripted plays Fusion. */
  fusion: () => fusionBoards(),
};
export type LineupName = keyof typeof LINEUPS;

export function lineupSetup(lineup: LineupName, boards: number): MatchSetup {
  const pool = LINEUPS[lineup]();
  return { matchType: lineup === "fusion" ? "fusion" : "versus", seats: Array.from({ length: boards }, (_, i) => ({ board: pool[i % pool.length]! })) };
}

/**
 * Careful players with some garbage to dig through, so that boards stay busy and alive. Without a
 * scripted player a game gets random buttons, which top out early: the results show how many live.
 */
export function benchmarkCase(lineup: LineupName, boards: number, seed: number): PlaytestCase {
  const match = lineupSetup(lineup, boards);
  return {
    name: `${boards} ${lineup} boards`,
    match,
    players: match.seats.map(({ board }) =>
      board.gameMode !== "fusion" && hasScriptedPlayer(board.gameMode) ? { kind: "scripted", mistakes: 0, thinkFrames: 8 } : { kind: "random" },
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
