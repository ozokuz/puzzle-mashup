import { builtBoards, fusionBoards, type BoardSetup } from "../../src/core/board";
import type { MatchSetup } from "../../src/core/match";
import { boardsOf, SWAP_SECONDS } from "../../src/core/swap";
import { hasScriptedPlayer } from "../playtest/players";
import { playRound, type PlaytestCase, type RoundResult } from "../playtest/playRound";
import type { Recording } from "../playtest/recording";
import { swapCrowd, swapMatch } from "../playtest/swapSets";

const taking = (pool: BoardSetup[]) => (boards: number): MatchSetup => ({
  matchType: pool[0]!.gameMode === "fusion" ? "fusion" : "versus", seats: Array.from({ length: boards }, (_, i) => ({ board: pool[i % pool.length]! })),
});

/** What the 99 players play. They take turns, so every game and preset gets an equal share. */
export const LINEUPS = {
  tetra: taking(builtBoards().filter((b) => b.gameMode === "tetra")),
  mixed: taking(builtBoards()),
  /** Every set of games, with 2 to 4 boards each. The shortest interval has the most boards that go on after they were left. */
  swap: (boards: number): MatchSetup => swapMatch(swapCrowd(boards), SWAP_SECONDS.least),
  /** Every combination. Only for live CPUs, since nothing scripted plays Fusion. */
  fusion: taking(fusionBoards()),
};
export type LineupName = keyof typeof LINEUPS;

/**
 * Careful players with some garbage to dig through, so that boards stay busy and alive. Without a
 * scripted player a game gets random buttons, which top out early: the results show how many live.
 */
export function benchmarkCase(lineup: LineupName, boards: number, seed: number): PlaytestCase {
  const match = LINEUPS[lineup](boards);
  return {
    name: `${boards} ${lineup} boards`,
    match,
    players: match.seats.map((seat) =>
      boardsOf(seat).every(({ gameMode }) => gameMode !== "fusion" && hasScriptedPlayer(gameMode)) ? { kind: "scripted", mistakes: 0, thinkFrames: 8 } : { kind: "random" },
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
