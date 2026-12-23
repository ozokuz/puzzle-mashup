import type { LobbySetup } from "../../core/room/lobby";
import type { LeaveReason, RoomAction, RoomState } from "../../net/room";
import type { SimFrame } from "./simProtocol";

export type RoomCommand =
  | { type: "host"; setup: LobbySetup; code: string }
  | { type: "join"; code: string }
  /** A new connection, whose port is in the message's `ports`. */
  | { type: "link" }
  | { type: "act"; action: RoomAction }
  /** What the person at this computer holds. */
  | { type: "buttons"; held: number }
  | { type: "leave" };

export type RoomMessage =
  | { type: "state"; state: RoomState }
  | SimFrame
  | { type: "ended"; reason: LeaveReason }
  | { type: "crash"; message: string };
