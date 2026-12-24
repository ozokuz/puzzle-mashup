import type { BoardView } from "../../core/boardView";
import type { CpuLevel } from "../../core/cpu/levels";
import type { MatchEvent } from "../../core/events";
import type { TargetingChoice, TargetingInput } from "../../core/targeting";
import type { MatchPhase, MatchSetup } from "../../core/match";

export type SimCommand =
  /** There will be CPUs, so their threads can start. Sending it again does nothing. */
  | { type: "prepareCpus" }
  /** `cpus` has one entry per seat: the level of the CPU that plays it, or null for a person. */
  | { type: "start"; setup: MatchSetup; seed: number; cpus: readonly (CpuLevel | null)[] }
  /** One mask for each of the seat's boards, by that game's bindings. */
  | { type: "buttons"; seat: number; held: readonly number[] }
  /** The seats whose other boards are on the screen in Swap. Views of all others leave them out. */
  | { type: "showOthers"; seats: readonly number[] }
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
  /** Online: play has stopped because nothing arrives from another computer. */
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

/** Why a round stands still, as its screen says it. */
export interface RoundPause {
  title: string;
  /** What play waits for. Empty if nobody has to be told. */
  note: string;
  /** Whether somebody here can end it. */
  canResume: boolean;
  /** Seconds until play goes on by itself. While it runs, the boards are in full view. */
  countdown: number | null;
  /** Lost players whom somebody here can take out of the match. */
  kicks?: readonly { name: string; kick(): void }[];
}

/** A round as a screen sees it, wherever it is decided. */
export interface RoundPlay {
  /** `onPaused` hears of every change, and gets null when play goes on. */
  start(onFrame: (frame: SimFrame) => void, onPaused: (pause: RoundPause | null) => void): void;
  /** One mask for each of the seat's boards, by that game's bindings. */
  setButtons(seat: number, held: readonly number[]): void;
  /** Only in Swap: the seats whose other boards are on the screen. Until then frames have everyone's. */
  showOthers(seats: readonly number[]): void;
  /** What this seat's attacks go by from the next frame on. The choice must be one the seat can make. */
  chooseTarget(seat: number, choice: TargetingChoice): void;
  /** Takes effect, with a call of `onPaused`, at once or when the host agrees. */
  pause(by: number): void;
  resume(): void;
  stop(): void;
}
