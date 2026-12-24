// Thinks for CPU players, away from the thread that runs their match.
import { ThinkingThread, type ThinkingTask } from "../../core/cpu/cpuThreads";

const thread = new ThinkingThread((message) => postMessage(message));
onmessage = ({ data }: MessageEvent<ThinkingTask>) => thread.receive(data);
