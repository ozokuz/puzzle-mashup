import type { CpuLevel } from "../../core/cpu/levels";
import type { BoardChoice, Lobby, LobbySetup } from "../../core/room/lobby";
import type { SeatControls } from "../input/seatControls";

/** Who plays in a seat: someone here, a CPU, or someone on another computer. */
export type SeatChoice = "person" | "cpu" | "online";

/** What the lobby and results screens need, whether everyone is here or not. */
export interface Room {
  readonly lobby: Lobby;
  /** Whether this computer decides the setup. */
  readonly isHost: boolean;
  /** What leaving for the title screen is called. */
  readonly leaveLabel: string;
  /** One per seat. */
  controls(): SeatControls[];
  /** Which of this computer's players sits here, or null for someone elsewhere. A CPU's seat has one too. */
  localPlayer(seat: number): number | null;
  changeSetup(changes: Partial<LobbySetup>): void;
  chooseBoard(seat: number, board: BoardChoice): void;
  setReady(seat: number, ready: boolean): void;
  /** `level` counts for a CPU. */
  setPlayer(seat: number, choice: SeatChoice, level: CpuLevel): void;
  /** Also a rematch. */
  startMatch(): void;
  openLobby(): void;
  /** Only for a room that others can join or have joined. */
  readonly online?: {
    /** How to join, for the host to pass on. */
    invitation: string | null;
    /** What a search on the local network calls the room, for the host. Empty until it is open. */
    name: string;
    /** Something went wrong. Empty if nothing did. */
    warning: string;
  };
}
