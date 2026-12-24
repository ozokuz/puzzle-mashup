import type { CpuThreads, ThinkingMessage, ThreadLink } from "../../core/cpu/cpuThreads";

/** Enough even when 99 CPUs at the highest level begin to think on the same frame, as at every swap. `swapBurst.test.ts` counts with it. */
export const MOST_THREADS = 8;

/** The longest that a round waits for the threads of its CPUs to warm up. Later it starts without them. */
const WARM_UP_MS = 1500;

export function warmedUp(threads: CpuThreads): Promise<unknown> {
  return Promise.race([threads.ready, new Promise((late) => setTimeout(late, WARM_UP_MS))]);
}

/** Workers that think for CPUs. Call it once from the worker that runs the match, and keep them. */
export function startCpuThreads(): ThreadLink[] {
  // The simulation, the UI and drawing need threads too.
  const count = Math.max(1, Math.min(MOST_THREADS, Math.floor(navigator.hardwareConcurrency / 2) - 1));
  return Array.from({ length: count }, () => {
    const worker = new Worker("cpuWorker.js", { type: "module" });
    const link: ThreadLink = { post: (task) => worker.postMessage(task), onMessage: () => {} };
    worker.onmessage = ({ data }: MessageEvent<ThinkingMessage>) => link.onMessage(data);
    // Play goes on without it: what it doesn't answer is thought in the simulation.
    worker.onerror = (event) => console.error(`A thread for CPU players failed: ${event.message}`);
    return link;
  });
}
