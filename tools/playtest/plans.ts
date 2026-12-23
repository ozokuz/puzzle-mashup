import { builtBoards, type BoardSetup } from "../../src/core/board";
import type { PlaytestCase, Pressure } from "./playRound";
import type { PlayerSpec } from "./players";

/** Every game mode and preset of the given games that exists today. */
const boards = (...gameModes: string[]): BoardSetup[] => builtBoards().filter((b) => gameModes.includes(b.gameMode));

const sloppy: PlayerSpec = { kind: "scripted", mistakes: 12, thinkFrames: 12 };
const careful: PlayerSpec = { kind: "scripted", mistakes: 3, thinkFrames: 12 };
/** Two rows every 10 seconds, growing by half a row each time. */
const pressure: Pressure = { everyFrames: 600, units: 12, growth: 3 };

function alone(board: BoardSetup, style: string, player: PlayerSpec, rounds: number, garbage?: Pressure): PlaytestCase {
  return {
    name: `${board.gameMode} ${board.rulePreset}, ${style}`,
    match: { matchType: "versus", seats: [{ board }] },
    players: [player],
    rounds,
    firstSeed: 1,
    ...(garbage ? { pressure: garbage } : {}),
  };
}

/** One plan per build step, by name. A plan is only data: setups, who plays them, and seeds. */
export const PLANS: Record<string, () => PlaytestCase[]> = {
  "step-1": () =>
    boards("tetra").flatMap((board) => [
      alone(board, "random buttons", { kind: "random" }, 300),
      alone(board, "random buttons under garbage", { kind: "random" }, 300, pressure),
      alone(board, "sloppy script", sloppy, 200),
      alone(board, "careful script under garbage", careful, 200, pressure),
    ]),
  /** Blob alone. The matchups join it when garbage goes between players. */
  "step-2": () =>
    boards("blob").flatMap((board) => [
      alone(board, "random buttons", { kind: "random" }, 300),
      alone(board, "random buttons under garbage", { kind: "random" }, 300, pressure),
      alone(board, "sloppy script", sloppy, 40),
      alone(board, "careful script under garbage", careful, 100, pressure),
    ]),
};
