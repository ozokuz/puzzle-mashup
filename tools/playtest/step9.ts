import { fusionBoards, type FusionBoardSetup } from "../../src/core/board";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import type { LinkQuality } from "../../src/net/simulatedLink";
import type { PlaytestCase } from "./playRound";
import { describeSeat, type PlayerSpec } from "./players";

/** First seeds, far from any that was used before. The trial's rounds chose the numbers of rounds, so the record has others. */
export const RECORD_SEED = 9_000_001;
export const TRIAL_SEED = 9_100_001;

const cpu = (level: CpuLevel): PlayerSpec => ({ kind: "cpu", level });

function rounds(boards: readonly FusionBoardSetup[], style: string, players: PlayerSpec[], count: number, firstSeed: number, more: Partial<PlaytestCase> = {}): PlaytestCase {
  const seats = boards.map((board) => ({ board }));
  const who = seats.length > 2 ? `${seats.length} players from ${describeSeat(seats[0]!)} on` : seats.map(describeSeat).join(" vs ");
  return { name: `${who}, ${style}`, match: { matchType: "fusion", seats }, players, rounds: count, firstSeed, ...more };
}

/** Rounds of one level step, over both seat orders. */
const STEP_ROUNDS = 100;
/** Levels 2 to 4 are the closest in Tetra + Capsule, where they mostly lose to their own stack. 100 rounds could miss the difference. */
const CLOSE_STEP_ROUNDS = 400;
const isCloseStep = (board: FusionBoardSetup, higher: CpuLevel) => (higher === 3 || higher === 4) && board.games.join("+") === "tetra+capsule";

/**
 * Full Fusion: every combination of 2–4 games with fillers and shifters. Equal CPUs show how long rounds take, and each
 * level plays the one below it. Other rounds are between different combinations, with random buttons, online and with many players.
 */
export function fullFusion(firstSeed: number, link: LinkQuality): PlaytestCase[] {
  const all = fusionBoards();
  const next = (i: number) => all[(i + 1) % all.length]!;
  const crowd = (count: number, from: number) => Array.from({ length: count }, (_, i) => all[(from + i) % all.length]!);
  const pair = <T>(one: T) => [one, one];
  return [
    ...all.flatMap((board) => CPU_LEVELS.map((level) => rounds(pair(board), `CPU level ${level}`, pair(cpu(level)), level < 3 ? 10 : 40, firstSeed))),
    ...all.flatMap((board) => CPU_LEVELS.slice(1).flatMap((higher, i) => {
      const players = [cpu(higher), cpu(CPU_LEVELS[i]!)];
      const perSeat = (isCloseStep(board, higher) ? CLOSE_STEP_ROUNDS : STEP_ROUNDS) / 2;
      return [players, [...players].reverse()].map((order, seat) =>
        rounds(pair(board), `level ${higher} vs ${higher - 1}, higher in seat ${seat + 1}`, order, perSeat, firstSeed + seat * perSeat));
    })),
    ...all.flatMap((board, i) => CPU_LEVELS.map((level) => rounds([board, next(i)], `CPU level ${level}`, pair(cpu(level)), 4, firstSeed))),
    ...all.map((board) => rounds(pair(board), "random buttons", pair<PlayerSpec>({ kind: "random" }), 30, firstSeed)),
    ...all.map((board, i) => rounds([board, next(i)], "poor link", pair(cpu(4)), 4, firstSeed, { link })),
    ...all.map((_, i) => rounds(crowd(4, i), "CPU level 4", crowd(4, i).map(() => cpu(4)), 2, firstSeed)),
    rounds(crowd(12, 0), "every CPU level", crowd(12, 0).map((_, i) => cpu(CPU_LEVELS[i % CPU_LEVELS.length]!)), 3, firstSeed),
    rounds(crowd(99, 0), "CPU level 3", crowd(99, 0).map(() => cpu(3)), 1, firstSeed),
  ];
}
