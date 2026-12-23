import type { BoardView } from "../../core/boardView";
import type { CpuLevel } from "../../core/cpu/levels";
import type { MatchEvent } from "../../core/events";
import type { MatchPhase, MatchSetup } from "../../core/match";

export type SimCommand =
  /** `cpus` has one entry per seat: the level of the CPU that plays it, or null for a person. */
  | { type: "start"; setup: MatchSetup; seed: number; cpus: readonly (CpuLevel | null)[] }
  | { type: "buttons"; seat: number; held: number }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "stop" };

/** Where the match stands after the newest frame, plus every event since the last message. */
export interface SimFrame {
  type: "frame";
  frame: number;
  phase: MatchPhase;
  views: BoardView[];
  events: MatchEvent[];
}

/** The simulation threw. Setup, seed and buttons are enough to replay it in a test. */
export interface SimCrash {
  type: "crash";
  message: string;
  recording: { setup: MatchSetup; seed: number; buttons: number[][]; garbage: [] };
}

export type SimMessage = SimFrame | SimCrash;
