import { roundTasks, type RoundTask } from "./pool";
import type { PlaytestCase } from "./playRound";
import type { ReportedRound } from "./report";

/** One of several runs that share out a plan's rounds, such as on two machines. Numbers start at 1. */
export interface Part {
  number: number;
  of: number;
}

/** What one part played, as its file keeps it. */
export interface PlayedPart {
  plan: string;
  part: Part;
  /** All of the plan's cases, so that parts of different plans or code aren't put together. */
  cases: PlaytestCase[];
  /** For every case, the rounds that were this part's. */
  rounds: ReportedRound[][];
}

/** Reads "2/4". */
export function partOf(text: string): Part {
  const [number = 0, of = 0] = (/^(\d+)\/(\d+)$/.exec(text) ?? []).slice(1).map(Number);
  if (number < 1 || number > of) throw new Error(`--part needs something like 2/4, not "${text}"`);
  return { number, of };
}

/** Every part gets some rounds of every case, so that parts take about equally long. */
export function splitRounds(cases: readonly PlaytestCase[], { number, of }: Part): RoundTask[] {
  return roundTasks(cases).filter((_, i) => i % of === number - 1);
}

/** Puts all parts of a plan together, in any order. The rounds are then those of a single run. */
export function join(parts: readonly PlayedPart[]): Omit<PlayedPart, "part"> {
  const [first] = parts;
  if (!first) throw new Error("There are no parts to put together");
  const { plan, cases, part: { of } } = first;
  const known = new Set<number>();
  for (const { part, ...other } of parts) {
    if (other.plan !== plan || part.of !== of || JSON.stringify(other.cases) !== JSON.stringify(cases)) throw new Error(`Part ${part.number} has other cases than part ${first.part.number}`);
    if (known.has(part.number)) throw new Error(`Part ${part.number} is there twice`);
    known.add(part.number);
  }
  for (let number = 1; number <= of; number++) if (!known.has(number)) throw new Error(`Only ${parts.length} parts: part ${number} of ${of} is missing`);
  const rounds = cases.map((test, i) => {
    const all = parts.flatMap((part) => part.rounds[i]!).sort((a, b) => a.seed - b.seed);
    if (all.length !== test.rounds || all.some(({ seed }, at) => seed !== test.firstSeed + at)) throw new Error(`The parts don't have all rounds of ${test.name}`);
    return all;
  });
  return { plan, cases, rounds };
}
