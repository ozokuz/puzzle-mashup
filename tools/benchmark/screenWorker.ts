// Plays the benchmark round at 60 frames per second and posts views, as the app's simulation worker does.
import type { BoardView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";
import { FRAMES_PER_SECOND } from "../../src/core/match";
import { CpuThreads } from "../../src/core/cpu/cpuThreads";
import { startCpuThreads } from "../../src/app/sim/cpuThreads";
import { recordBenchmark, type LineupName } from "./lineups";
import { simulateLive, TimedLive, type LiveLevel } from "./live";
import type { SimulationResult } from "./results";
import { TimedReplay } from "./simulate";

export interface ScreenJob {
  lineup: LineupName;
  boards: number;
  seed: number;
  frames: number;
  /** Plays live CPUs instead of a recording. */
  level?: LiveLevel;
}
export type ScreenMessage =
  | { type: "ready" }
  | { type: "views"; views: BoardView[]; events: readonly MatchEvent[]; frame: number }
  | { type: "done"; result: SimulationResult };

const FRAME_MS = 1000 / FRAMES_PER_SECOND;
const send = (message: ScreenMessage) => postMessage(message);

let replay: TimedReplay | TimedLive;

onmessage = ({ data }: MessageEvent<ScreenJob | "go">) => {
  if (data !== "go") {
    // Recording or playing here also warms up the JIT compiler.
    if (data.level === undefined) replay = new TimedReplay(recordBenchmark(data.lineup, data.boards, data.seed, data.frames));
    else {
      const job = { ...data, level: data.level };
      simulateLive({ ...job, seed: data.seed + 1000, frames: 300 });
      const threads = new CpuThreads(startCpuThreads());
      replay = new TimedLive(job, threads);
      void threads.ready.then(() => send({ type: "ready" }));
      return;
    }
    send({ type: "ready" });
    return;
  }
  let nextFrameAt = performance.now();
  const missedFrames: number[] = [];
  let frame = 0;
  const run = () => {
    while (nextFrameAt <= performance.now() && !replay.finished) {
      const views = replay.frame();
      send({ type: "views", views, events: replay.events, frame: replay.match.roundFrame });
      nextFrameAt += FRAME_MS;
      if (performance.now() > nextFrameAt) missedFrames.push(frame);
      frame++;
    }
    if (replay.finished) send({ type: "done", result: { ...replay.result(), missedFrames } });
    else setTimeout(run, nextFrameAt - performance.now());
  };
  run();
};
