import { boardsFor, gameSets, swapMatch } from "../../tools/playtest/swapSets";
import { testThreads } from "./cpuThreads";

/** One part of the sets of games. All of them in one round would take over a minute per test on a busy machine. */
export function testSwapThreads(part: number, parts: number): void {
  const seats = gameSets().map((games, i) => boardsFor(games, i)).filter((_, i) => i % parts === part - 1);
  // Three swaps, so that thinking is broken off on boards that come back later.
  testThreads(`Swap, part ${part} of ${parts}`, swapMatch(seats, 10), 1900, parts);
}
