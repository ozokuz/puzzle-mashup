import type { Handling } from "../../core/handling";
import type { LobbySetup } from "../../core/room/lobby";
import type { TargetingChoice } from "../../core/targeting";
import type { LeaveReason, PlayedMatch, RoomAction, RoomState } from "../../net/room";
import type { SimFrame } from "./simProtocol";

export type RoomCommand =
  | { type: "host"; setup: LobbySetup; code: string }
  | { type: "join"; code: string; watches: boolean }
  /** A new connection, whose port is in the message's `ports`. */
  | { type: "link" }
  | { type: "act"; action: RoomAction }
  /** Of the people at this computer. Also comes before there is a room. */
  | { type: "handling"; handling: readonly Handling[] }
  /** What someone at this computer holds, by seat of the round, with one mask for each of their boards. */
  | { type: "buttons"; seat: number; held: readonly number[] }
  /** The seats whose other boards are on the screen in Swap. */
  | { type: "showOthers"; seats: readonly number[] }
  /** Counts from the next frame on. */
  | { type: "target"; seat: number; choice: TargetingChoice }
  | { type: "leave" };

export type RoomMessage =
  | { type: "state"; state: RoomState }
  | SimFrame
  /** A match is over, and all of its rounds are here. */
  | { type: "replay"; match: PlayedMatch }
  /** A guest's connection broke. Wants a new `link`. */
  | { type: "cutOff" }
  | { type: "ended"; reason: LeaveReason }
  | { type: "crash"; message: string };
