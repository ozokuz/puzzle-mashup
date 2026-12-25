import type { CpuLevel } from "../../core/cpu/levels";
import type { CpuChanges, Lobby, PlayerChoice, SetupChanges } from "../../core/room/lobby";

/** Who plays in one of the host's seats: someone at their computer or a CPU. */
export type SeatChoice = "person" | "cpu";

export interface Invitation {
  /** Or how opening the room is going, while there is no code yet. */
  address: string;
  code: string;
}

/** What the lobby and results screens need, whether everyone is here or not. */
export interface Room {
  readonly lobby: Lobby;
  /** Whether this computer decides the setup. */
  readonly isHost: boolean;
  /** The host's own seat, or null if they only run the match. */
  readonly hostSeat: number | null;
  /** The number of this computer in the room. */
  readonly computer: number;
  /** What leaving for the title screen is called. */
  readonly leaveLabel: string;
  /** Which of this computer's players sits here, or null for a CPU or someone elsewhere. */
  localPlayer(seat: number): number | null;
  changeSetup(changes: SetupChanges): void;
  /** What one seat plays, or with "shared" what everyone does. */
  chooseBoard(seat: number | "shared", board: PlayerChoice): void;
  setReady(seat: number, ready: boolean): void;
  /** `level` counts for a CPU. */
  setPlayer(seat: number, choice: SeatChoice, level: CpuLevel): void;
  /** Adds a person here with null, or for the host a CPU of this level. */
  addSeat(level: CpuLevel | null): void;
  removeSeat(seat: number): void;
  /** Adds CPUs like these, or removes the last ones, until there are this many. */
  setCpuCount(count: number, added: CpuChanges): void;
  /** Changes every CPU at once. */
  changeCpus(changes: CpuChanges): void;
  /** Whoever plays here has lost the connection, and can come back. */
  isAbsent(seat: number): boolean;
  /** For the host: how many computers are here without a seat. */
  readonly watching: number;
  /** How many of them get a seat when the match is over. A guest knows only of itself. */
  readonly waitingForSeat: number;
  /** Whether this computer may take out whoever has this seat. */
  canRemove(seat: number): boolean;
  /** Also a rematch. */
  startMatch(): void;
  openLobby(): void;
  /** Only for a room that others can join or have joined. */
  readonly online?: {
    /** How to join, for the host to pass on. */
    invitation: Invitation | null;
    /** What a search on the local network calls the room, for the host. Empty until it is open. */
    name: string;
    /** Something went wrong. Empty if nothing did. */
    warning: string;
  };
}
