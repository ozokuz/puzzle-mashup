import type { LobbySetup } from "../../core/room/lobby";
import type { TargetingChoice } from "../../core/targeting";
import type { LeaveReason, RoomAction, RoomState } from "../../net/room";
import type { SimFrame } from "./simProtocol";

export type RoomCommand =
  | { type: "host"; setup: LobbySetup; code: string }
  | { type: "join"; code: string; watches: boolean }
  /** A new connection, whose port is in the message's `ports`. */
  | { type: "link" }
  | { type: "act"; action: RoomAction }
  /** What someone at this computer holds, by seat of the round. */
  | { type: "buttons"; seat: number; held: number }
  /** Counts from the next frame on. */
  | { type: "target"; seat: number; choice: TargetingChoice }
  | { type: "leave" };

export type RoomMessage =
  | { type: "state"; state: RoomState }
  | SimFrame
  /** A guest's connection broke. Wants a new `link`. */
  | { type: "cutOff" }
  | { type: "ended"; reason: LeaveReason }
  | { type: "crash"; message: string };
