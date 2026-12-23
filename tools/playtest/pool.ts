import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { playRound, type PlaytestCase } from "./playRound";
import type { ReportedRound } from "./report";

interface Task {
  test: number;
  seed: number;
}

interface Setup {
  playtestCases: PlaytestCase[];
  recordings: string;
}

/**
 * Plays every round of every case on worker threads. Results come back in seed order, so the
 * number of workers never changes a report. Inputs of rounds with a problem go to `recordings`.
 */
export async function playAll(cases: PlaytestCase[], recordings: string, workers: number): Promise<ReportedRound[][]> {
  const tasks: Task[] = cases.flatMap((c, test) =>
    Array.from({ length: c.rounds }, (_, i) => ({ test, seed: c.firstSeed + i })),
  );
  const results: ReportedRound[][] = cases.map(() => []);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(workers, tasks.length) }, () => {
      const workerData: Setup = { playtestCases: cases, recordings };
      // The bundle runs itself again as the worker; see `serveRounds`.
      const worker = new Worker(import.meta.filename, { workerData });
      return new Promise<void>((resolve, reject) => {
        const giveTask = () => {
          const task = tasks[next++];
          if (task) worker.postMessage(task);
          else void worker.terminate().then(() => resolve());
        };
        worker.on("message", ({ task, round }: { task: Task; round: ReportedRound }) => {
          results[task.test]!.push(round);
          giveTask();
        });
        worker.on("error", reject);
        giveTask();
      });
    }),
  );
  for (const rounds of results) rounds.sort((a, b) => a.seed - b.seed);
  return results;
}

/** The worker's side. Returns false on the main thread, which then carries on as the program. */
export function serveRounds(): boolean {
  if (isMainThread) return false;
  const { playtestCases, recordings } = workerData as Setup;
  parentPort!.on("message", (task: Task) => {
    const test = playtestCases[task.test]!;
    const { problem, ...round } = playRound(test, task.seed);
    const reported: ReportedRound = round;
    if (problem) {
      mkdirSync(recordings, { recursive: true });
      const file = join(recordings, `${test.name.replace(/[^\w]+/g, "-")}-seed-${task.seed}.json`);
      writeFileSync(file, JSON.stringify(problem.recording));
      reported.problem = { message: problem.message, file };
    }
    parentPort!.postMessage({ task, round: reported });
  });
  return true;
}
