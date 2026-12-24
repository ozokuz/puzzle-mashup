import type { BoardView } from "../core/boardView";
import type { MatchEvent } from "../core/events";
import type { BoardChoice, Lobby, SetupChanges } from "../core/room/lobby";
import type { MatchSeries } from "../core/room/series";
import type { CpuLevel } from "../core/cpu/levels";
import type { RefusalReason } from "./protocol";

/** An online room has two seats, until #33: one for the host's computer, where a CPU can play, and one for the guest. */
export const HOST_SEAT = 0;
export const GUEST_SEAT = 1;
export const GUEST_COMPUTER = 1;

/** The host is a person even when a CPU plays in their seat, so the limit always holds. */
export function mayPauseOnline({ setup }: Lobby, seat: number): boolean {
  return !setup.hostOnlyPause || seat === HOST_SEAT;
}

/** Something the host should hear about in the lobby. */
export type RoomNotice = "guestLeft" | "guestLost" | "guestBroke";

/** Why a guest is no longer in the room, or never was. */
export type LeaveReason = RefusalReason | "hostLeft" | "hostLost" | "hostBroke";

/** Everything a screen shows of a room. Both computers have one, and parts of it are replaced, never changed. */
export interface RoomState {
  ownSeat: number;
  phase: "lobby" | "playing" | "roundOver" | "matchOver";
  lobby: Lobby;
  /** The latest match. Its last round counts from `roundOver` on. */
  series: MatchSeries | null;
  /** Counts every round played in the room. */
  round: number;
  /** The seat that paused, or null. */
  pausedBy: number | null;
  notice: RoomNotice | null;
}

export type RoomAction =
  | { type: "choose"; board: BoardChoice }
  | { type: "ready"; ready: boolean }
  | { type: "pause"; paused: boolean }
  /** The rest is for the host. */
  | { type: "changeSetup"; changes: SetupChanges }
  | { type: "setCpu"; level: CpuLevel | null }
  /** Also a rematch. */
  | { type: "startMatch" }
  | { type: "nextRound" }
  | { type: "openLobby" };

/** One computer's side of a room. It needs a `tick` every sixtieth of a second while a round is on. */
export interface OnlineRoom {
  /** Null until the host lets this computer in. */
  readonly state: RoomState | null;
  /** Does nothing if the action doesn't fit the moment, such as readiness after the match has started. */
  act(action: RoomAction): void;
  /** `buttons` is asked once for each frame that the person here plays. Returns whether one was played. */
  tick(buttons: () => number): boolean;
  readonly frame: number;
  readonly isWaiting: boolean;
  views(): BoardView[];
  takeEvents(): MatchEvent[];
  leave(): void;
}
