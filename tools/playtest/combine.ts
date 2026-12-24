import type { PlayedPart } from "./parts";
import type { PlaytestCase } from "./playRound";

type Played = Omit<PlayedPart, "part">;

/**
 * Puts plans that share out another plan's cases back together, in any order, such as when some CPUs were finished
 * later. `cases` are the whole plan's, which decide the order. The result is that of a single run.
 */
export function combine(plan: string, cases: readonly PlaytestCase[], shares: readonly Played[]): Played {
  const played = new Map<string, { test: PlaytestCase; rounds: Played["rounds"][number] }>();
  for (const share of shares) {
    share.cases.forEach((test, i) => {
      if (played.has(test.name)) throw new Error(`${test.name} is there twice`);
      played.set(test.name, { test, rounds: share.rounds[i]! });
    });
  }
  const rounds = cases.map((test) => {
    const own = played.get(test.name);
    if (!own) throw new Error(`${test.name} is missing`);
    // Read from a file, where fields without a value are gone.
    if (JSON.stringify(own.test) !== JSON.stringify(test)) throw new Error(`${test.name} isn't the one that ${plan} has now`);
    played.delete(test.name);
    return own.rounds;
  });
  for (const name of played.keys()) throw new Error(`${name} isn't in ${plan}`);
  return { plan, cases: [...cases], rounds };
}
