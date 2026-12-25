import { CPU_LEVELS } from "../../src/core/cpu/levels";
import { DEFAULT_SCORING, type ScoringChoices } from "../../src/core/room/series";
import { SWAP_SECONDS } from "../../src/core/swap";
import type { LinkQuality } from "../../src/net/simulatedLink";
import { TROUBLES } from "./playRoom";
import type { PlaytestCase } from "./playRound";
import { describeInterval } from "./report";
import { INTERVALS } from "./step8";
import { swapCrowd, swapMatch } from "./swapSets";

/** Far from the seeds of `step8.ts`. */
export const MATCHES_SEED = 8_200_001;

/** Whole Swap matches: in online rooms, where connections break and people come and go, and on one computer. */
export function swapMatches(links: Record<"average" | "poor", LinkQuality>): PlaytestCase[] {
  const one = (count: number, seconds: number, style: string, levels: (seat: number) => (typeof CPU_LEVELS)[number], rounds: number, more: Partial<PlaytestCase>): PlaytestCase => {
    const match = swapMatch(swapCrowd(count), seconds);
    return {
      name: `match, ${count} players${describeInterval(match)}, ${style}`, match, firstSeed: MATCHES_SEED, rounds,
      players: match.seats.map((_, seat) => ({ kind: "cpu", level: levels(seat) })), ...more,
    };
  };
  const online = (seconds: number, quality: keyof typeof links, eliminateAbsent: boolean, count: number, matches: number, hostPeople: number, people: number[]) => {
    const scoring: ScoringChoices = { ...DEFAULT_SCORING, mode: "placement", rounds: count === 99 ? 1 : 2, tie: "shared" };
    const guests = people.map((own) => ({ people: own, link: links[quality] }));
    return one(count, seconds, `online, ${quality} link, ${eliminateAbsent ? "eliminates" : "pauses for"} lost players`, () => (count === 99 ? 1 : 3), matches, {
      scoring, choosing: 600, room: { hostPeople, guests, eliminateAbsent, trouble: [...TROUBLES] },
    });
  };
  return [
    // The host's CPUs take most of the 99 seats, and every computer plays all boards.
    online(SWAP_SECONDS.least, "average", false, 99, 1, 1, [1, 1, 2]),
    ...INTERVALS.flatMap((seconds) => (["average", "poor"] as const).flatMap((quality) => [false, true].flatMap((eliminateAbsent) => [
      online(seconds, quality, eliminateAbsent, 8, 2, 2, [1, 2, 1, 1]),
      online(seconds, quality, eliminateAbsent, 3, 3, 1, [1, 1]),
    ]))),
    // To the last tiebreak.
    ...INTERVALS.map((seconds) => one(4, seconds, "CPU levels 0 to 3, 3 rounds, tiebreak", (seat) => CPU_LEVELS[seat]!, 10, { scoring: { ...DEFAULT_SCORING, mode: "placement", rounds: 3 } })),
  ];
}
