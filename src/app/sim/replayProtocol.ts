import type { RoundRecording } from "../../core/replay/recording";
import type { SimFrame } from "./simProtocol";

export const SPEEDS = [0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export type ReplayCommand =
  /** Shows the first frame and waits. `people` are the seats whose attackers the screen marks. */
  | { type: "open"; recording: RoundRecording; people: readonly number[] }
  | { type: "play" }
  | { type: "pause" }
  | { type: "speed"; speed: Speed }
  /** `id` comes back with the frame. A newer one takes the place of one that isn't there yet. */
  | { type: "seek"; frame: number; id: number }
  /** As for a live round. */
  | { type: "showOthers"; seats: readonly number[] };

export type ReplayMessage =
  | SimFrame
  /** The frame for this seek has just been sent. */
  | { type: "arrived"; id: number }
  /** There is nothing left to play. `finish` is null if the round isn't decided there, although it was when it was recorded. */
  | { type: "ended"; finish: number[][] | null }
  | { type: "crash"; message: string };
