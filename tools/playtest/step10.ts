import type { PlaytestCase } from "./playRound";
import { hasOpenPercentage } from "./step8";

/** Every earlier plan whose rounds are for the record, those with the longest rounds first, so that the threads finish together. */
export const EARLIER_PLANS = [
  "step-8-matches", "step-7", "step-8", "step-9", "step-6", "step-5", "step-4", "step-3", "step-2", "step-1", "swap", "panel", "capsule-levels", "balance",
];

/** Far from any seed that was used before. Each plan gets seeds of its own, so that two plans with the same case never count a round twice. */
export const FIRST_SEED = 10_000_001;
const SEEDS_PER_PLAN = 100_000;

/** All earlier plans once more, on fresh seeds. A case is named after its plan, such as "step-3: Tetra ...". */
export function everythingAgain(plans: Readonly<Record<string, () => PlaytestCase[]>>): PlaytestCase[] {
  return EARLIER_PLANS.flatMap((name, i) => {
    const cases = plans[name]!();
    const lowest = Math.min(...cases.map(({ firstSeed }) => firstSeed));
    return cases.map((test) => ({ ...test, name: `${name}: ${test.name}`, firstSeed: test.firstSeed - lowest + FIRST_SEED + i * SEEDS_PER_PLAN }));
  });
}

/**
 * What can still change a case's rounds, so that after a change only that share is played again: Fusion's rules and CPUs in
 * whichever plan, or one of the four attacks whose percentages are provisional. The others split what is left by its rules.
 */
export const SHARES = ["versus", "balance", "swap", "fusion", "open"] as const;
export type Share = (typeof SHARES)[number];

export function shareOf(test: PlaytestCase): Share {
  if (test.match.matchType === "fusion") return "fusion";
  if (hasOpenPercentage(test)) return "open";
  if (test.match.matchType === "swap") return "swap";
  return test.name.startsWith("balance: ") ? "balance" : "versus";
}
