import { builtBoards, type BoardSetup } from "../../src/core/board";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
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

/** Two of the same kind of player against each other. */
function against(a: BoardSetup, b: BoardSetup, style: string, player: PlayerSpec, rounds: number): PlaytestCase {
  return {
    name: `${a.gameMode} ${a.rulePreset} vs ${b.gameMode} ${b.rulePreset}, ${style}`,
    match: { matchType: "versus", seats: [{ board: a }, { board: b }] },
    players: [player, player],
    rounds,
    firstSeed: 1,
  };
}

/** Two CPUs of the same level. */
function evenly(a: BoardSetup, b: BoardSetup, level: CpuLevel, rounds: number): PlaytestCase {
  return against(a, b, `CPU level ${level}`, { kind: "cpu", level }, rounds);
}

/** Each level against the one below it, half of the rounds in each seat. The report adds the halves up. */
function levels(board: BoardSetup, rounds: number): PlaytestCase[] {
  return CPU_LEVELS.slice(1).flatMap((level, i) => {
    const pair: PlayerSpec[] = [level, CPU_LEVELS[i]!].map((own) => ({ kind: "cpu", level: own }));
    return [pair, [...pair].reverse()].map((players, seat) => ({
      name: `${board.gameMode} ${board.rulePreset}, level ${level} vs ${level - 1}, higher in seat ${seat + 1}`,
      match: { matchType: "versus" as const, seats: [{ board }, { board }] },
      players,
      rounds: rounds / 2,
      firstSeed: 1 + (seat * rounds) / 2,
    }));
  });
}

/** Every pairing of these boards once, a board against itself included. */
const pairings = (all: BoardSetup[]) => all.flatMap((a, i) => all.slice(i).map((b) => [a, b] as const));

/** One plan per build step, by name. A plan is only data: setups, who plays them, and seeds. */
export const PLANS: Record<string, () => PlaytestCase[]> = {
  "step-1": () =>
    boards("tetra").flatMap((board) => [
      alone(board, "random buttons", { kind: "random" }, 300),
      alone(board, "random buttons under garbage", { kind: "random" }, 300, pressure),
      alone(board, "sloppy script", sloppy, 200),
      alone(board, "careful script under garbage", careful, 200, pressure),
    ]),
  /** Blob alone, then every pairing of Tetra and Blob with garbage between the players. */
  "step-2": () => [
    ...boards("blob").flatMap((board) => [
      alone(board, "random buttons", { kind: "random" }, 300),
      alone(board, "random buttons under garbage", { kind: "random" }, 300, pressure),
      alone(board, "sloppy script", sloppy, 40),
      alone(board, "careful script under garbage", careful, 100, pressure),
    ]),
    ...pairings(boards("tetra", "blob")).flatMap(([a, b]) => [
      against(a, b, "random buttons", { kind: "random" }, 100),
      against(a, b, "sloppy scripts", sloppy, 40),
      against(a, b, "careful scripts", careful, 40),
    ]),
  ],
  /** CPUs: every pairing at every level, then each level against the one below. */
  "step-3": () => [
    ...pairings(boards("tetra", "blob")).flatMap(([a, b]) => CPU_LEVELS.map((level) => evenly(a, b, level, 40))),
    ...boards("tetra", "blob").flatMap((board) => levels(board, 400)),
  ],
};
