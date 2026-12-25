import type { GameBoardSetup } from "../../src/core/board";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import type { GameMode } from "../../src/core/gameModes";
import { boardsOf, SWAP_SECONDS } from "../../src/core/swap";
import type { LinkQuality } from "../../src/net/simulatedLink";
import type { PlaytestCase } from "./playRound";
import { describeSeat, type PlayerSpec } from "./players";
import { describeInterval } from "./report";
import { boardsFor, gameSets, swapCrowd, swapMatch } from "./swapSets";

/** First seeds, far from any that was used before. The trial's rounds chose the numbers of rounds, so the record has others. */
export const RECORD_SEED = 8_000_001;
export const TRIAL_SEED = 8_100_001;

/** The shortest interval, the default and the longest. */
export const INTERVALS = [SWAP_SECONDS.least, SWAP_SECONDS.normal, SWAP_SECONDS.most];

/** Rounds of one level step, over both seat orders. */
const STEP_ROUNDS = 100;
/** In the trial, to find the steps that are close. */
const TRIAL_STEP_ROUNDS = 40;
/**
 * Steps nearer to 50%, where 100 rounds could miss a real lead: 400 for those under 75% in the trial, 200 for those under 85%.
 * Each is the set of games in the order of `gameSets`, the interval and the higher level.
 * The trial was before #90, when levels 3 and 4 were one step. Neither has had its own trial.
 */
export const CLOSE_STEPS: Record<number, string[]> = {
  400: [
    "blob+capsule 120 s, level 2",
    "tetra+blob 10 s, level 2",
    "tetra+blob+capsule 10 s, level 2",
    "tetra+blob+capsule+panel 120 s, level 6",
  ],
  200: [
    "blob+capsule 10 s, level 5",
    "blob+capsule 10 s, level 6",
    "blob+capsule 30 s, level 5",
    "blob+panel 10 s, level 2",
    "blob+panel 10 s, level 5",
    "blob+panel 10 s, level 6",
    "blob+panel 30 s, level 2",
    "blob+panel 30 s, level 6",
    "blob+panel 120 s, level 2",
    "capsule+panel 30 s, level 6",
    "capsule+panel 120 s, level 5",
    "capsule+panel 120 s, level 6",
    "tetra+blob 10 s, level 5",
    "tetra+blob 30 s, level 2",
    "tetra+blob 120 s, level 2",
    "tetra+capsule 30 s, level 2",
    "tetra+capsule 120 s, level 2",
    "tetra+panel 10 s, level 2",
    "tetra+panel 10 s, level 6",
    "tetra+panel 120 s, level 2",
    "tetra+blob+capsule 30 s, level 2",
    "tetra+capsule+panel 10 s, level 2",
    "tetra+blob+capsule+panel 10 s, level 2",
    "tetra+blob+capsule+panel 10 s, level 5",
    "tetra+blob+capsule+panel 10 s, level 6",
    "tetra+blob+capsule+panel 30 s, level 2",
    "tetra+blob+capsule+panel 120 s, level 2",
    "tetra+blob+capsule+panel 120 s, level 5",
  ],
};

const cpu = (level: CpuLevel): PlayerSpec => ({ kind: "cpu", level });

function stepRounds(games: readonly GameMode[], seconds: number, higher: CpuLevel): number {
  const step = `${games.join("+")} ${seconds} s, level ${higher}`;
  return Number(Object.entries(CLOSE_STEPS).find(([, steps]) => steps.includes(step))?.[0] ?? STEP_ROUNDS);
}

/**
 * Swap: every set of 2 to 4 games at a short, the default and a long interval. Equal CPUs show how long rounds take and how
 * often swap combos happen, and each level plays the one below it. Other rounds are with random buttons, with scripts, online
 * and with many players. The trial has the same cases with fewer rounds.
 */
export function everySwap(firstSeed: number, links: Record<"good" | "average" | "poor", LinkQuality>, isTrial = false): PlaytestCase[] {
  const sets = gameSets();
  const everyInterval = (of: (seconds: number, turn: number) => PlaytestCase[]) => INTERVALS.flatMap(of);
  const everySet = (of: (games: GameMode[], i: number) => PlaytestCase[]) => sets.flatMap(of);

  const one = (seats: readonly (readonly GameBoardSetup[])[], seconds: number, style: string, player: PlayerSpec | ((seat: number) => PlayerSpec), rounds: number, more: Partial<PlaytestCase> = {}): PlaytestCase => {
    const match = swapMatch(seats, seconds);
    const who = seats.length > 2 ? `${seats.length} players from ${describeSeat(match.seats[0]!)} on` : match.seats.map(describeSeat).join(" vs ");
    return {
      name: `${who}${describeInterval(match)}, ${style}`, match, firstSeed,
      players: seats.map((_, seat) => (typeof player === "function" ? player(seat) : player)),
      rounds: isTrial ? Math.ceil(rounds / 10) : rounds, ...more,
    };
  };
  /** Each has the set in another order, so that different games meet. */
  const pair = (games: readonly GameMode[], turn: number) => [boardsFor(games, turn), boardsFor(games, turn + 1)];

  return [
    // Everybody has another set of games. The most boards first, so that the threads finish together.
    ...everyInterval((seconds) => [one(swapCrowd(99), seconds, "CPU level 3", cpu(3), 1)]),
    ...everyInterval((seconds) => [3, 4, 8, 12].flatMap((count) => [
      one(swapCrowd(count), seconds, "CPU level 3", cpu(3), 10),
      one(swapCrowd(count), seconds, "every CPU level", (seat) => cpu(CPU_LEVELS[seat % CPU_LEVELS.length]!), 10),
    ])),

    // Equal CPUs.
    ...everyInterval((seconds, turn) => everySet((games) => CPU_LEVELS.map((level) => one(pair(games, turn), seconds, `CPU level ${level}`, cpu(level), 20)))),

    // Each level against the one below, both with the same boards. The set starts with another game at every interval.
    ...everyInterval((seconds, turn) => everySet((games) => CPU_LEVELS.slice(1).flatMap((higher, i) => {
      const players = [cpu(higher), cpu(CPU_LEVELS[i]!)];
      const boards = boardsFor(games, turn);
      const perSeat = (isTrial ? TRIAL_STEP_ROUNDS : stepRounds(games, seconds, higher)) / 2;
      return [players, [...players].reverse()].map((order, seat): PlaytestCase => {
        const match = swapMatch([boards, boards], seconds);
        return {
          name: `${describeSeat(match.seats[0]!)}${describeInterval(match)}, level ${higher} vs ${higher - 1}, higher in seat ${seat + 1}`,
          match, players: order, rounds: perSeat, firstSeed: firstSeed + seat * perSeat,
        };
      });
    }))),

    ...everyInterval((seconds, turn) => everySet((games) => [
      one(pair(games, turn), seconds, "random buttons", { kind: "random" }, 20),
      one(pair(games, turn), seconds, "careful scripts", { kind: "scripted", mistakes: 3, thinkFrames: 12 }, 4),
    ])),

    // Online: seat 1 is the host's computer and seat 2 the guest's.
    ...everyInterval((seconds, turn) => everySet((games) => Object.entries(links).map(([quality, link]) =>
      one(pair(games, turn), seconds, `online, ${quality} link, CPU level 2`, cpu(2), quality === "poor" ? 4 : 1, { link })))),
    ...everySet((games) => [one(pair(games, 0), SWAP_SECONDS.least, "online, poor link, CPU level 4", cpu(4), 4, { link: links.poor })]),
  ];
}

/**
 * Attacks whose percentages were still open when the plans were recorded: from a game to a board. The receiver's preset chooses
 * the percentage. #93 has settled those of a game against itself, but the list stays, so that the plans keep their halves.
 */
const OPEN_PERCENTAGES: { from: GameMode; to: GameBoardSetup }[] = [
  { from: "tetra", to: { gameMode: "capsule", rulePreset: "modern" } },
  { from: "blob", to: { gameMode: "blob", rulePreset: "modern" } },
  { from: "blob", to: { gameMode: "capsule", rulePreset: "modern" } },
  { from: "capsule", to: { gameMode: "capsule", rulePreset: "classic" } },
];

/**
 * Whether such an attack can happen between any two players. The record plays these cases last, so that only they are repeated
 * after a change. Filter the finished plan with it, so that the seeds stay the same.
 */
export function hasOpenPercentage({ match }: PlaytestCase): boolean {
  const boards = match.seats.map(boardsOf);
  return OPEN_PERCENTAGES.some(({ from, to }) => boards.some((senders, seat) => senders.some(({ gameMode }) => gameMode === from) &&
    boards.some((receivers, other) => other !== seat && receivers.some((board) => board.gameMode === to.gameMode && board.rulePreset === to.rulePreset))));
}
