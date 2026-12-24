import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runTasks, serveTasks } from "../workers";
import { playRound, type PlaytestCase } from "./playRound";
import type { ReportedRound } from "./report";

/** One round of a case, by the case's place in the list. */
export interface RoundTask {
  test: number;
  seed: number;
}

interface Setup {
  playtestCases: PlaytestCase[];
  recordings: string;
}

/** Every round of every case, in the order in which reports list them. */
export function roundTasks(cases: readonly PlaytestCase[]): RoundTask[] {
  return cases.flatMap((c, test) => Array.from({ length: c.rounds }, (_, i) => ({ test, seed: c.firstSeed + i })));
}

/**
 * Plays every round of every case, or only `tasks`, on worker threads. Results come back in seed order, so the
 * number of workers never changes a report. Inputs of rounds with a problem go to `recordings`.
 */
export async function playAll(cases: PlaytestCase[], recordings: string, workers: number, tasks: readonly RoundTask[] = roundTasks(cases)): Promise<ReportedRound[][]> {
  const results: ReportedRound[][] = cases.map(() => []);
  const setup: Setup = { playtestCases: cases, recordings };
  await runTasks<RoundTask, ReportedRound>(tasks, setup, workers, (index, round) => results[tasks[index]!.test]!.push(round));
  for (const rounds of results) rounds.sort((a, b) => a.seed - b.seed);
  return results;
}

/** The worker's side. Returns false on the main thread, which then carries on as the program. */
export function serveRounds(): boolean {
  return serveTasks(({ playtestCases, recordings }: Setup, task: RoundTask): ReportedRound => {
    const test = playtestCases[task.test]!;
    const started = performance.now();
    const { problem, ...round } = playRound(test, task.seed);
    const reported: ReportedRound = { ...round, took: Math.round(performance.now() - started) / 1000 };
    if (problem) {
      mkdirSync(recordings, { recursive: true });
      const file = join(recordings, `${test.name.replace(/[^\w]+/g, "-")}-seed-${task.seed}.json`);
      writeFileSync(file, JSON.stringify(problem.recording));
      reported.problem = { message: problem.message, file };
    }
    return reported;
  });
}
