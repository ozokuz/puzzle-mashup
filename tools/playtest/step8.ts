import type { GameBoardSetup } from "../../src/core/board";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import type { GameMode } from "../../src/core/gameModes";
import { DEFAULT_SCORING, type ScoringChoices } from "../../src/core/room/series";
import { boardsOf, SWAP_SECONDS } from "../../src/core/swap";
import type { LinkQuality } from "../../src/net/simulatedLink";
import { TROUBLES, type RoomPlan } from "./playRoom";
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
/** Steps nearer to 50%, where 100 rounds could miss a real lead. */
const CLOSE_STEPS: { games: string; seconds: number; higher: CpuLevel; rounds: number }[] = [];

const cpu = (level: CpuLevel): PlayerSpec => ({ kind: "cpu", level });

function stepRounds(games: readonly GameMode[], seconds: number, higher: CpuLevel): number {
  return CLOSE_STEPS.find((step) => step.games === games.join("+") && step.seconds === seconds && step.higher === higher)?.rounds ?? STEP_ROUNDS;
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

  /** A match of two rounds in a room, where connections break and people come and go in both. */
  const online = (count: number, seconds: number, quality: keyof typeof links, eliminateAbsent: boolean, matches: number, room: Omit<RoomPlan, "guests" | "eliminateAbsent" | "trouble"> & { people: number[] }) => {
    const { people, ...plan } = room;
    const guests = people.map((own) => ({ people: own, link: links[quality] }));
    const scoring: ScoringChoices = { ...DEFAULT_SCORING, mode: "placement", rounds: count === 99 ? 1 : 2, tie: "shared" };
    return one(swapCrowd(count), seconds, `online, ${quality} link, ${eliminateAbsent ? "eliminates" : "pauses for"} lost players`, cpu(count === 99 ? 1 : 3), matches, {
      scoring, choosing: 600, room: { ...plan, guests, eliminateAbsent, trouble: [...TROUBLES] },
    });
  };

  return [
    // Online with 99. The host's CPUs take most seats, and every computer plays all boards.
    online(99, SWAP_SECONDS.least, "average", false, 1, { hostPeople: 1, people: [1, 1, 2] }),
    // Everybody has another set of games. The most boards first, so that the threads finish together.
    ...everyInterval((seconds) => [one(swapCrowd(99), seconds, "CPU level 3", cpu(3), 1)]),
    ...everyInterval((seconds) => [3, 4, 8, 12].flatMap((count) => [
      one(swapCrowd(count), seconds, "CPU level 3", cpu(3), 10),
      one(swapCrowd(count), seconds, "CPU levels 1 to 5", (seat) => cpu(CPU_LEVELS[seat % CPU_LEVELS.length]!), 10),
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
    // Whole matches in a room.
    ...everyInterval((seconds) => (["average", "poor"] as const).flatMap((quality) => [false, true].flatMap((eliminateAbsent) => [
      online(8, seconds, quality, eliminateAbsent, 2, { hostPeople: 2, people: [1, 2, 1, 1] }),
      online(3, seconds, quality, eliminateAbsent, 3, { hostPeople: 1, people: [1, 1] }),
    ]))),
    // And on one computer, to the last tiebreak.
    ...everyInterval((seconds) => [one(swapCrowd(4), seconds, "CPU levels 1 to 4, 3 rounds, tiebreak", (seat) => cpu(CPU_LEVELS[seat]!), 10, { scoring: { ...DEFAULT_SCORING, mode: "placement", rounds: 3 } })]),
    ...everySet((games) => [one(pair(games, 0), SWAP_SECONDS.least, "online, poor link, CPU level 4", cpu(4), 4, { link: links.poor })]),
  ];
}

/**
 * Whether a CPU of level 1 to 3 has Modern Tetra among its boards. #58 decided on those last, so the record plays these cases
 * last. Filter the finished plan with it, so that the seeds stay the same.
 */
export const hasLowModernTetra = ({ match, players }: PlaytestCase): boolean => players.some((player, seat) =>
  player.kind === "cpu" && player.level <= 3 && boardsOf(match.seats[seat]!).some((board) => board.gameMode === "tetra" && board.rulePreset === "modern"));
