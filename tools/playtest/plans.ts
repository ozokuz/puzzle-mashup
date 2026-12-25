import { builtBoards, describeBoard, fusionBoards, type BoardSetup, type FusionBoardSetup, type GameBoardSetup } from "../../src/core/board";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import { RULE_PRESETS, type GameMode } from "../../src/core/gameModes";
import type { MatchSetup } from "../../src/core/match";
import { SWAP_SECONDS } from "../../src/core/swap";
import type { LinkQuality } from "../../src/net/simulatedLink";
import { wholeNumber } from "../wholeNumber";
import type { PlaytestCase, Pressure } from "./playRound";
import { describeSeat, type PlayerSpec } from "./players";
import { describeInterval } from "./report";
import { manyPlayers, RECORD_SEED, TRIAL_SEED } from "./step7";
import { everySwap, hasOpenPercentage, RECORD_SEED as SWAP_RECORD_SEED, TRIAL_SEED as SWAP_TRIAL_SEED } from "./step8";
import { swapMatches } from "./step8Matches";
import { fullFusion, RECORD_SEED as FUSION_RECORD_SEED, TRIAL_SEED as FUSION_TRIAL_SEED } from "./step9";
import { everythingAgain, shareOf, SHARES } from "./step10";
import { boardsFor, gameSets, swapCrowd, swapMatch } from "./swapSets";

/** Every game mode and preset of the given games that exists today. */
const boards = (...gameModes: string[]): BoardSetup[] => builtBoards().filter((b) => gameModes.includes(b.gameMode));

const sloppy: PlayerSpec = { kind: "scripted", mistakes: 12, thinkFrames: 12 };
const careful: PlayerSpec = { kind: "scripted", mistakes: 3, thinkFrames: 12 };
/** Two rows every 10 seconds, growing by half a row each time. */
const pressure: Pressure = { everyFrames: 600, units: 12, growth: 3 };

function alone(board: BoardSetup, style: string, player: PlayerSpec, rounds: number, garbage?: Pressure): PlaytestCase {
  return {
    name: `${describeBoard(board)}, ${style}`,
    match: { matchType: "versus", seats: [{ board }] },
    players: [player],
    rounds,
    firstSeed: 1,
    ...(garbage ? { pressure: garbage } : {}),
  };
}

const matchTypeOf = (board: BoardSetup) => (board.gameMode === "fusion" ? "fusion" as const : "versus" as const);

/** Two of the same kind of player against each other. */
function against(a: BoardSetup, b: BoardSetup, style: string, player: PlayerSpec, rounds: number): PlaytestCase {
  return {
    name: `${describeBoard(a)} vs ${describeBoard(b)}, ${style}`,
    match: { matchType: matchTypeOf(a), seats: [{ board: a }, { board: b }] },
    players: [player, player],
    rounds,
    firstSeed: 1,
  };
}

/** Two CPUs of the same level. */
function evenly(a: BoardSetup, b: BoardSetup, level: CpuLevel, rounds: number): PlaytestCase {
  return against(a, b, `CPU level ${level}`, { kind: "cpu", level }, rounds);
}

const levels = (board: BoardSetup, roundsFor: number | ((higher: CpuLevel) => number), firstSeed?: number): PlaytestCase[] =>
  levelSteps({ matchType: matchTypeOf(board), seats: [{ board }, { board }] }, roundsFor, firstSeed);

/** The same in Swap, where both have these boards in this order. */
export const swapLevels = (boards: readonly GameBoardSetup[], seconds: number, rounds: number, firstSeed?: number): PlaytestCase[] =>
  levelSteps(swapMatch([boards, boards], seconds), rounds, firstSeed);

/** Each level against the one below it, half of the rounds in each seat. The report adds the halves up. */
function levelSteps(match: MatchSetup, roundsFor: number | ((higher: CpuLevel) => number), firstSeed = 1): PlaytestCase[] {
  return CPU_LEVELS.slice(1).flatMap((level, i) => {
    const rounds = typeof roundsFor === "number" ? roundsFor : roundsFor(level);
    const pair: PlayerSpec[] = [level, CPU_LEVELS[i]!].map((own) => ({ kind: "cpu", level: own }));
    return [pair, [...pair].reverse()].map((players, seat) => ({
      name: `${describeSeat(match.seats[0]!)}${describeInterval(match)}, level ${level} vs ${level - 1}, higher in seat ${seat + 1}`,
      match,
      players,
      rounds: rounds / 2,
      firstSeed: firstSeed + (seat * rounds) / 2,
    }));
  });
}

/** Swap between players of the same kind, one for each list of boards. */
export function swapping(seats: readonly (readonly GameBoardSetup[])[], seconds: number, style: string, player: PlayerSpec, rounds: number): PlaytestCase {
  const match = swapMatch(seats, seconds);
  const who = seats.length > 2 ? `${seats.length} players from ${describeSeat(match.seats[0]!)} on` : match.seats.map(describeSeat).join(" vs ");
  return { name: `${who}${describeInterval(match)}, ${style}`, match, players: seats.map(() => player), rounds, firstSeed: 1 };
}

/** Every pairing of these boards once, a board against itself included. */
const pairings = (all: BoardSetup[]) => all.flatMap((a, i) => all.slice(i).map((b) => [a, b] as const));

/** Every board in the first seat against every board in the second. */
const bothWays = (all: BoardSetup[]) => all.flatMap((a) => all.map((b) => [a, b] as const));

/** One way, in frames of 17 ms. "Poor" also holds up every hundredth message for half a second. */
const LINKS = {
  good: { delay: 1, jitter: 1 },
  average: { delay: 3, jitter: 3 },
  poor: { delay: 9, jitter: 12, hiccups: { percent: 1, ticks: 30 } },
} satisfies Record<string, LinkQuality>;

/** The level steps nearest to 50%, which get more rounds than the others. */
const CLOSE_FUSION_STEPS: { games: GameMode[]; higher: CpuLevel; rounds: number }[] = [
  { games: ["blob", "panel"], higher: 2, rounds: 200 },
  { games: ["blob", "capsule", "panel"], higher: 2, rounds: 200 },
  { games: ["tetra", "capsule"], higher: 3, rounds: 400 },
  { games: ["tetra", "capsule"], higher: 4, rounds: 400 },
];

function fusionStepRounds(board: FusionBoardSetup, higher: CpuLevel): number {
  const close = CLOSE_FUSION_STEPS.find(({ games, higher: level }) => level === higher && games.join() === board.games.join());
  return close?.rounds ?? 40;
}

/** Not used by any other plan, nor for tuning. See docs/reports/versus-balance. */
const BALANCE_SEED = 6_850_001;
/** Modern Tetra has its own, because its CPU changed after the others had played. */
const MODERN_TETRA_SEED = 6_860_001;
/** Per matchup, preset and level. Levels 4 to 6 together make 600. */
const BALANCE_ROUNDS = 200;

/** Two CPUs of the same level on the same preset. Different games play half of the rounds in each seat order. */
function balanced(a: BoardSetup, b: BoardSetup, level: CpuLevel): PlaytestCase[] {
  const isModernTetra = [a, b].some((board) => board.gameMode === "tetra" && board.rulePreset === "modern");
  const seed = isModernTetra ? MODERN_TETRA_SEED : BALANCE_SEED;
  if (a === b) return [{ ...evenly(a, b, level, BALANCE_ROUNDS), firstSeed: seed }];
  const half = BALANCE_ROUNDS / 2;
  return [
    { ...evenly(a, b, level, half), firstSeed: seed },
    { ...evenly(b, a, level, half), firstSeed: seed + half },
  ];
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
    ...pairings(boards("tetra", "blob")).flatMap(([a, b]) => CPU_LEVELS.map((level) => evenly(a, b, level, 20))),
    ...boards("tetra", "blob").flatMap((board) => levels(board, 200)),
  ],
  /** Capsule's CPU levels alone. Step 5 plays everything. */
  "capsule-levels": () => boards("capsule").flatMap((board) => levels(board, 80)),
  /** Two computers. Every game and preset hosts against every other, because the host's side works differently. */
  "step-4": () =>
    Object.entries(LINKS).flatMap(([quality, link]) =>
      boards("tetra", "blob").flatMap((a) =>
        boards("tetra", "blob").map((b) => ({ ...against(a, b, `${quality} link`, { kind: "cpu", level: 3 }, 20), link })),
      ),
    ),
  /**
   * All four games: step 3 again for every one of the 16 matchups, both ways around. The random and online
   * rounds are the volume behind the same checks in `pnpm test`, which plays fewer seeds.
   */
  "step-5": () => [
    ...bothWays(builtBoards()).flatMap(([a, b]) => CPU_LEVELS.map((level) => evenly(a, b, level, 2))),
    // Neighboring levels are closest in Blob and Panel, and Capsule's rounds are the longest.
    ...boards("tetra").flatMap((board) => levels(board, 80)),
    ...boards("blob", "panel").flatMap((board) => levels(board, 200)),
    ...boards("capsule").flatMap((board) => levels(board, 80)),
    ...bothWays(builtBoards()).map(([a, b]) => against(a, b, "random buttons", { kind: "random" }, 25)),
    ...bothWays(builtBoards()).map(([a, b]) => ({
      ...against(a, b, "poor link", { kind: "cpu", level: 4 }, 2), link: LINKS.poor,
    })),
  ],
  /** Versus between equal CPUs on the same preset. The report judges it against the targets of #25. */
  balance: () =>
    RULE_PRESETS.flatMap((preset) =>
      pairings(builtBoards().filter((board) => board.rulePreset === preset)).flatMap(([a, b]) =>
        CPU_LEVELS.flatMap((level) => balanced(a, b, level)),
      ),
    ),
  /** A quick look at Swap: every set of games at every level, in another order for each player. */
  swap: () => [
    ...gameSets().flatMap((games) => {
      const seats = [boardsFor(games, 0), boardsFor(games, 1)];
      return [
        ...CPU_LEVELS.map((level) => swapping(seats, SWAP_SECONDS.normal, `CPU level ${level}`, { kind: "cpu", level }, 2)),
        swapping(seats, SWAP_SECONDS.least, "random buttons", { kind: "random" }, 5),
        swapping(seats, SWAP_SECONDS.least, "careful scripts", careful, 1),
        { ...swapping(seats, SWAP_SECONDS.least, "poor link", { kind: "cpu", level: 3 }, 1), link: LINKS.poor! },
      ];
    }),
    swapping(swapCrowd(8), SWAP_SECONDS.least, "CPU level 3", { kind: "cpu", level: 3 }, 2),
  ],
  /** Panel's CPU levels against each other, and Panel alone. The whole of step 5 has its own plan. */
  panel: () => [
    ...boards("panel").flatMap((board) => [
      alone(board, "random buttons under garbage", { kind: "random" }, 50, pressure),
      alone(board, "careful script under garbage", careful, 50, pressure),
      ...levels(board, 200),
    ]),
  ],
  /**
   * Fusion: every combination of 2–4 games at every level, then each level against the one below. Different
   * combinations meet in a ring, so that each plays in both seats against another one.
   */
  "step-6": () => {
    const all = fusionBoards();
    const next = (i: number) => all[(i + 1) % all.length]!;
    return [
      ...all.flatMap((board) => CPU_LEVELS.map((level) => evenly(board, board, level, 2))),
      ...all.flatMap((board, i) => CPU_LEVELS.map((level) => evenly(board, next(i), level, 1))),
      // The seeds weren't used while the CPU was tuned. See the decision log.
      ...all.flatMap((board) => levels(board, (higher) => fusionStepRounds(board, higher), 60_001)),
      ...all.map((board) => against(board, board, "random buttons", { kind: "random" }, 20)),
      ...all.map((board, i) => ({ ...against(board, next(i), "poor link", { kind: "cpu", level: 4 }, 1), link: LINKS.poor })),
    ];
  },
  /** Three to 99 players, on one computer and online. */
  "step-7": () => manyPlayers(RECORD_SEED, LINKS),
  /** The same cases with other seeds and one in ten rounds, to find mistakes before the record. */
  "step-7-trial": () => manyPlayers(TRIAL_SEED, LINKS, 10),
  /** Swap: every set of games at a short, the default and a long interval, some of it online and with many players. */
  "step-8": () => everySwap(SWAP_RECORD_SEED, LINKS),
  /** Its two halves, which `--join` puts together: the cases without an attack whose percentage may still change, and those with one. */
  "step-8-settled": () => PLANS["step-8"]!().filter((test) => !hasOpenPercentage(test)),
  "step-8-waiting": () => PLANS["step-8"]!().filter(hasOpenPercentage),
  /** Whole Swap matches, most of them in online rooms with trouble. */
  "step-8-matches": () => swapMatches(LINKS),
  /** The same cases on other seeds with fewer rounds, for choosing the rounds and finding mistakes. */
  "step-8-trial": () => everySwap(SWAP_TRIAL_SEED, LINKS, true),
  /** Fusion with fillers and shifters. */
  "step-9": () => fullFusion(FUSION_RECORD_SEED, LINKS.poor),
  /** The same on other seeds, for choosing the rounds and trying things out. */
  "step-9-trial": () => fullFusion(FUSION_TRIAL_SEED, LINKS.poor),
  /** All earlier plans once more, on fresh seeds. */
  "step-10": () => everythingAgain(PLANS),
  /** Its shares, which `--join` puts together. Each depends on something else that can still change. */
  ...Object.fromEntries(SHARES.map((share) => [`step-10-${share}`, () => PLANS["step-10"]!().filter((test) => shareOf(test) === share)])),
};

/** A plan's cases with the text in their name, and with other rounds or another first seed if given. For command lines. */
export function chooseCases(plan: PlaytestCase[], options: { case?: string | undefined; rounds?: string | undefined; seed?: string | undefined }): PlaytestCase[] {
  return plan
    .filter((c) => c.name.includes(options.case ?? ""))
    .map((c) => ({
      ...c,
      rounds: options.rounds !== undefined ? wholeNumber("rounds", options.rounds) : c.rounds,
      firstSeed: options.seed !== undefined ? wholeNumber("seed", options.seed) : c.firstSeed,
    }));
}
