// Plays the benchmark round at 60 frames per second and posts views, as the app's simulation worker does.
import type { BoardView } from "../../src/core/boardView";
import { FRAMES_PER_SECOND } from "../../src/core/match";
import { recordBenchmark, type LineupName } from "./lineups";
import type { SimulationResult } from "./results";
import { TimedReplay } from "./simulate";

export interface ScreenJob {
  lineup: LineupName;
  boards: number;
  seed: number;
  frames: number;
}
export type ScreenMessage =
  | { type: "ready" }
  | { type: "views"; views: BoardView[] }
  | { type: "done"; result: SimulationResult };

const FRAME_MS = 1000 / FRAMES_PER_SECOND;
const send = (message: ScreenMessage) => postMessage(message);

let replay: TimedReplay;

onmessage = ({ data }: MessageEvent<ScreenJob | "go">) => {
  if (data !== "go") {
    // Recording it here also warms up the JIT compiler.
    replay = new TimedReplay(recordBenchmark(data.lineup, data.boards, data.seed, data.frames));
    send({ type: "ready" });
    return;
  }
  let nextFrameAt = performance.now();
  const run = () => {
    while (nextFrameAt <= performance.now() && !replay.finished) {
      send({ type: "views", views: replay.frame() });
      nextFrameAt += FRAME_MS;
    }
    if (replay.finished) send({ type: "done", result: replay.result() });
    else setTimeout(run, nextFrameAt - performance.now());
  };
  run();
};
