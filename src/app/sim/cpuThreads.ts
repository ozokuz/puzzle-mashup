import type { ThinkingMessage, ThreadLink } from "../../core/cpu/cpuThreads";

/** Enough even when 99 CPUs at the highest level get their first pieces on the same frame. */
const MOST_THREADS = 6;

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
