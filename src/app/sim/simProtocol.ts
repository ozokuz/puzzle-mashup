import type { BoardView } from "../../core/boardView";
import type { CpuLevel } from "../../core/cpu/levels";
import type { MatchEvent } from "../../core/events";
import type { TargetingChoice, TargetingInput } from "../../core/targeting";
import type { MatchPhase, MatchSetup } from "../../core/match";

export type SimCommand =
  /** `cpus` has one entry per seat: the level of the CPU that plays it, or null for a person. */
  | { type: "start"; setup: MatchSetup; seed: number; cpus: readonly (CpuLevel | null)[] }
  | { type: "buttons"; seat: number; held: number }
  /** Counts from the next frame on. */
  | { type: "target"; seat: number; choice: TargetingChoice }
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
  /** Online: play has stopped because nothing arrives from the other computer. */
  waiting?: boolean;
  /** Left out where nobody can choose. */
  targeting?: TargetingFrame;
}

/** Who aims at whom after a frame, by seat. */
export interface TargetingFrame {
  /** Who the next attack goes to, or -1. */
  targets: readonly number[];
  choices: readonly TargetingChoice[];
  /** Only for people's seats: whose garbage waits for them. Empty for the others. */
  attackers: readonly (readonly number[])[];
}

/** The simulation threw. Setup, seed, buttons and targeting choices are enough to replay it in a test. */
export interface SimCrash {
  type: "crash";
  message: string;
  recording: { setup: MatchSetup; seed: number; buttons: number[][]; garbage: []; targeting: TargetingInput[] };
}

export type SimMessage = SimFrame | SimCrash;

/** A round as a screen sees it, wherever it is decided. */
export interface RoundPlay {
  /** `onPaused` gets the seat that paused, or null when play goes on. */
  start(onFrame: (frame: SimFrame) => void, onPaused: (by: number | null) => void): void;
  setButtons(seat: number, held: number): void;
  /** What this seat's attacks go by from the next frame on. The choice must be one the seat can make. */
  chooseTarget(seat: number, choice: TargetingChoice): void;
  /** Takes effect, with a call of `onPaused`, at once or when the host agrees. */
  pause(by: number): void;
  resume(): void;
  stop(): void;
}
