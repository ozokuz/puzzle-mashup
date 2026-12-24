import { roundTasks, type RoundTask } from "./pool";
import type { Part } from "./parts";
import type { PlaytestCase } from "./playRound";

/**
 * How many of a plan's parts, from the end, play the cases marked `last`. No other part does, so that everything else can
 * be played before the code of those cases is final. As many as make all parts about equally long.
 */
export function lastParts(cases: readonly PlaytestCase[], of: number): number {
  const rounds = (own: readonly PlaytestCase[]) => own.reduce((sum, { rounds: count }) => sum + count, 0);
  const waiting = rounds(cases.filter(({ last }) => last));
  if (waiting === 0 || waiting === rounds(cases)) return 0;
  if (of < 2) throw new Error("This plan has cases that come last, so it needs at least 2 parts");
  return Math.min(of - 1, Math.max(1, Math.round((of * waiting) / rounds(cases))));
}

/** The rounds of one part. Without cases marked `last`, those of `splitRounds`. */
export function splitWithLast(cases: readonly PlaytestCase[], { number, of }: Part): RoundTask[] {
  const late = lastParts(cases, of);
  const isLate = number > of - late;
  const own = late === 0 ? roundTasks(cases) : roundTasks(cases).filter(({ test }) => Boolean(cases[test]!.last) === isLate);
  const [at, among] = isLate ? [number - (of - late), late] : [number, of - late];
  return own.filter((_, i) => i % among === at - 1);
}
