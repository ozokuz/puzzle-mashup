// Thinks for CPU players, away from the thread that runs their match.
import { ThinkingThread, type ThinkingTask } from "../../core/cpu/cpuThreads";

/** A message to itself comes after all those that are there already. */
const { port1, port2 } = new MessageChannel();
const runs: (() => void)[] = [];
port1.onmessage = () => runs.shift()!();

const thread = new ThinkingThread((message) => postMessage(message), (run) => {
  runs.push(run);
  port2.postMessage(null);
});
onmessage = ({ data }: MessageEvent<ThinkingTask>) => thread.receive(data);
