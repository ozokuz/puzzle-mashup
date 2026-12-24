import type { CpuLevel } from "../../core/cpu/levels";
import type { BoardChoice, CpuChanges, Lobby, SetupChanges } from "../../core/room/lobby";

/** Who plays in a seat: someone here, a CPU, or someone on another computer. */
export type SeatChoice = "person" | "cpu" | "online";

/** What the lobby and results screens need, whether everyone is here or not. */
export interface Room {
  readonly lobby: Lobby;
  /** Whether this computer decides the setup. */
  readonly isHost: boolean;
  /** The host's own seat, or null if they only run the match. */
  readonly hostSeat: number | null;
  /** Whether seats can be added and removed here. */
  readonly canChangeSeats: boolean;
  /** What leaving for the title screen is called. */
  readonly leaveLabel: string;
  /** Which of this computer's players sits here, or null for a CPU or someone elsewhere. */
  localPlayer(seat: number): number | null;
  changeSetup(changes: SetupChanges): void;
  /** What one seat plays, or with "shared" what everyone does. */
  chooseBoard(seat: number | "shared", board: BoardChoice): void;
  setReady(seat: number, ready: boolean): void;
  /** `level` counts for a CPU. */
  setPlayer(seat: number, choice: SeatChoice, level: CpuLevel): void;
  /** Adds a CPU of this level, or with null a person here. */
  addSeat(level: CpuLevel | null): void;
  removeSeat(seat: number): void;
  /** Adds CPUs like these, or removes the last ones, until there are this many. */
  setCpuCount(count: number, added: CpuChanges): void;
  /** Changes every CPU at once. */
  changeCpus(changes: CpuChanges): void;
  /** Also a rematch. */
  startMatch(): void;
  openLobby(): void;
  /** Only for a room that others can join or have joined. */
  readonly online?: {
    /** How to join, for the host to pass on. */
    invitation: string | null;
    /** Something went wrong. Empty if nothing did. */
    warning: string;
  };
}
