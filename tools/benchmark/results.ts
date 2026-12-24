import { percentile } from "../playtest/stats";

/** GDD 9.3. */
export const REFERENCE_CPU = "i7-13700H";
export const SIMULATION_TARGET_MS = 4;
export const DRAWING_TARGET_FPS = 60;

export interface Timing {
  mean: number;
  median: number;
  p99: number;
  longest: number;
}

export function timing(samples: readonly number[]): Timing {
  const sorted = [...samples].sort((a, b) => a - b);
  const round = (ms: number) => Math.round(ms * 1000) / 1000;
  return {
    mean: round(sorted.reduce((sum, ms) => sum + ms, 0) / Math.max(1, sorted.length)),
    median: round(percentile(sorted, 0.5)),
    p99: round(percentile(sorted, 0.99)),
    longest: round(sorted.at(-1) ?? 0),
  };
}

export interface SimulationResult {
  frames: number;
  /** One `Match.step` for all boards. This is what the target is about. */
  step: Timing;
  /** Building every board's view, which the app also does each frame. */
  views: Timing;
  /** Boards not topped out at the end. */
  boardsAlive: number;
  /** Only with live CPUs. */
  live?: {
    /** The CPUs' share of the simulation's thread: their inputs, their views, and thinking that no other thread had done in time. */
    thinking: Timing;
    /** All of a frame's work on that thread. */
    whole: Timing;
    rounds: number;
    attacks: number;
    /** Searches given to other threads, and those that the simulation had to do because the answer was late. */
    asked: number;
    late: number;
    /** The late ones by the second of the measurement. */
    latePerSecond: number[];
  };
  /** Only at 60 frames per second: the frames that weren't done when the next one was due. */
  missedFrames?: number[];
}

export interface ScreenResult {
  gpu: string;
  width: number;
  height: number;
  pixelRatio: number;
  window: "real" | "headless";
  seconds: number;
  fps: number;
  /** Time between pictures. */
  interval: Timing;
  /** Share of pictures shown over 25 ms after the last: at least one missed refresh at 60 Hz. */
  lateShare: number;
  /** CPU time to draw one picture. */
  draw: Timing;
  /** CPU and GPU together, waiting for the GPU to finish: how much room is left. */
  drawAndFinish: Timing;
  /** The same in the app's worker, while drawing. */
  simulation: SimulationResult;
}

export type Verdict = "met" | "missed" | "unverified";

/** Only the reference machine can meet or miss a target. */
export function simulationVerdict(cpu: string, result: SimulationResult): Verdict {
  if (!cpu.includes(REFERENCE_CPU)) return "unverified";
  return result.step.p99 < SIMULATION_TARGET_MS ? "met" : "missed";
}

/** Drawing also needs a real GPU. */
export function screenVerdict(cpu: string, result: ScreenResult): Verdict {
  if (!cpu.includes(REFERENCE_CPU) || !isRealGpu(result.gpu)) return "unverified";
  // Half a frame of slack for where the measurement starts and stops.
  return result.fps >= DRAWING_TARGET_FPS - 0.5 && result.lateShare <= 0.01 ? "met" : "missed";
}

export function isRealGpu(renderer: string): boolean {
  return renderer !== "" && !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
}
