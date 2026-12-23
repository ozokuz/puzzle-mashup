import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

/**
 * Has worker threads answer every task. `onAnswer` gets the answers as they come, in any order. The bundled
 * tool runs itself again as the worker, so it must call `serveTasks` first.
 */
export async function runTasks<Task, Answer>(
  tasks: readonly Task[], setup: unknown, workers: number, onAnswer: (index: number, answer: Answer) => void,
): Promise<void> {
  const all: Worker[] = [];
  let next = 0;
  try {
    await Promise.all(
      Array.from({ length: Math.min(workers, tasks.length) }, () => {
        const worker = new Worker(import.meta.filename, { workerData: setup });
        all.push(worker);
        return new Promise<void>((resolve, reject) => {
          const giveTask = () => {
            const index = next++;
            if (index < tasks.length) worker.postMessage({ index, task: tasks[index] });
            else resolve();
          };
          worker.on("message", ({ index, answer }: { index: number; answer: Answer }) => {
            try {
              onAnswer(index, answer);
              giveTask();
            } catch (error) {
              reject(error);
            }
          });
          worker.on("error", reject);
          giveTask();
        });
      }),
    );
  } finally {
    await Promise.all(all.map((worker) => worker.terminate()));
  }
}

/** The worker's side. Returns false on the main thread, which then carries on as the program. */
export function serveTasks<Setup, Task>(answer: (setup: Setup, task: Task) => unknown): boolean {
  if (isMainThread) return false;
  parentPort!.on("message", ({ index, task }: { index: number; task: Task }) => {
    parentPort!.postMessage({ index, answer: answer(workerData as Setup, task) });
  });
  return true;
}
