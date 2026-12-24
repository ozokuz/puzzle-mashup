import type { BoardView } from "../core/boardView";
import type { CpuLevel } from "../core/cpu/levels";
import type { MatchEvent } from "../core/events";
import { hostSeat, type CpuChanges, type Lobby, type LobbySetup, type PlayerChoice, type SeatPlayer, type SetupChanges } from "../core/room/lobby";
import type { MatchSeries } from "../core/room/series";
import type { TargetingChoice } from "../core/targeting";
import type { RefusalReason } from "./protocol";

/** Who paused, when it was a host who has no seat. */
export const NO_SEAT = -1;

/** With the limit on, only the host's own seat may, or a host without one. Nobody who is out of the match may. */
export function mayPauseOnline({ lobby: { setup }, outOfMatch }: Pick<RoomState, "lobby" | "outOfMatch">, seat: number): boolean {
  if (outOfMatch.includes(seat)) return false;
  return !setup.hostOnlyPause || seat === (hostSeat(setup) ?? NO_SEAT);
}

/** The seat of one of the people at a computer, or null. */
export function seatOf({ seats }: LobbySetup, computer: number, localPlayer: number): number | null {
  const seat = seats.findIndex(({ player }) => player.kind === "person" && player.computer === computer && player.localPlayer === localPlayer);
  return seat < 0 ? null : seat;
}

/** The seats of the people at this computer, without those who are out of the match for good. */
export function seatsInMatch({ lobby: { setup }, computer, outOfMatch }: Pick<RoomState, "lobby" | "computer" | "outOfMatch">): number[] {
  return setup.seats.flatMap(({ player }, seat) => (player.kind === "person" && player.computer === computer && !outOfMatch.includes(seat) ? [seat] : []));
}

/** A guest is gone. For the host. */
export interface RoomNotice {
  /** They left, or they sent something that no working game sends. */
  what: "left" | "broke";
  /** The names their players had. */
  players: string[];
}

/** Why a guest is no longer in the room, or never was. */
export type LeaveReason = RefusalReason | "removed" | "hostLeft" | "hostLost" | "hostBroke";

/** A lost connection keeps everyone from playing. */
export interface Interruption {
  /** It lasted so long that only the host can resume, once everyone is back. */
  needsHost: boolean;
  /** Seconds until play goes on, or null while it waits for someone. */
  countdown: number | null;
}

/** Everything a screen shows of a room. Every computer has one, and parts of it are replaced, never changed. */
export interface RoomState {
  /** This one. The host's is `HOST_COMPUTER`. */
  computer: number;
  phase: "lobby" | "playing" | "roundOver" | "matchOver";
  lobby: Lobby;
  /** The latest match. Its last round counts from `roundOver` on. */
  series: MatchSeries | null;
  /** Counts every round played in the room. */
  round: number;
  /** The seat in the lobby that paused, `NO_SEAT` for a host without one, or null. */
  pausedBy: number | null;
  /** Play stands still while this or `pausedBy` is set. */
  interruption: Interruption | null;
  /** Guests' computers that have lost their connection. Their seats wait for them. */
  absent: readonly number[];
  /** Seats of those who were kicked from this match or have left it, lowest first. The series has them once their last round is over. */
  outOfMatch: readonly number[];
  /** This guest's own connection is gone, and it is trying to get back. The rest is as it was then. */
  cutOff: boolean;
  /** For the host: guests' computers that are here without a seat. */
  watching: number;
  /** How many of them joined during a match and get a seat when it is over. A guest knows only of itself. */
  waitingForSeat: number;
  notice: RoomNotice | null;
  /** How many calls of `act` here have been settled, the refused ones too. The state shows what came of them. */
  answered: number;
}

/** Seats may have moved up by the time an action arrives. `player` is who sat there when it was chosen. */
interface ForSeat {
  seat: number;
  player?: SeatPlayer;
}

export const isPaused = ({ pausedBy, interruption }: Pick<RoomState, "pausedBy" | "interruption">) => pausedBy !== null || interruption !== null;

/** After a round, or when somebody went between two. */
export const resultOf = (series: MatchSeries) => ({ phase: series.winners.length > 0 ? "matchOver" : "roundOver", series }) as const;

/** The seats whose computer has lost its connection, without those who are out of the match for good. */
export function absentSeats({ lobby, absent, outOfMatch }: Pick<RoomState, "lobby" | "absent" | "outOfMatch">): number[] {
  return lobby.setup.seats.flatMap(({ player }, seat) => (player.kind === "person" && absent.includes(player.computer) && !outOfMatch.includes(seat) ? [seat] : []));
}

/** Seats are the lobby's. A guest can act only for the people at their own computer. */
export type RoomAction =
  | { type: "choose"; seat: number | "shared"; player?: SeatPlayer; board: PlayerChoice }
  /** `setup` is the checksum of the setup that the person saw. Agreeing to an older one doesn't count, except for the host. */
  | ({ type: "ready"; ready: boolean; setup?: number } & ForSeat)
  /** `seat` is `NO_SEAT` for a host without one. */
  | { type: "pause"; seat: number; paused: boolean }
  /** One more person at this computer, or for the host a CPU of this level. */
  | { type: "addSeat"; level: CpuLevel | null }
  /** The host can remove anyone. A guest who removes their last player goes on watching. */
  | ({ type: "removeSeat" } & ForSeat)
  /** The rest is for the host. */
  | { type: "changeSetup"; changes: SetupChanges }
  | ({ type: "setCpu"; level: CpuLevel | null } & ForSeat)
  /** Adds CPUs like these, or removes the last ones, until there are this many. */
  | { type: "setCpuCount"; count: number; added: CpuChanges }
  /** Changes every CPU at once. */
  | { type: "changeCpus"; changes: CpuChanges }
  /** After a long interruption, once everyone is back. */
  | { type: "resume" }
  /** Takes an absent player out of the match. */
  | { type: "kick"; seat: number }
  /** Also a rematch. */
  | { type: "startMatch" }
  | { type: "nextRound" }
  | { type: "openLobby" };

/** Who aims at whom, by seat of the round. */
export interface RoomTargeting {
  targets: readonly number[];
  choices: readonly TargetingChoice[];
  /** Only for the people here: whose garbage waits for them. Empty for all others. */
  attackers: readonly (readonly number[])[];
}

/** One computer's side of a room. It needs a `tick` every sixtieth of a second while a round is on. */
export interface OnlineRoom {
  /** Null until the host lets this computer in. */
  readonly state: RoomState | null;
  /** Does nothing if the action doesn't fit the moment, such as readiness after the match has started. */
  act(action: RoomAction): void;
  /** `buttons` is asked once per frame for each person here who plays, by seat of the round. Returns whether a frame was played. */
  tick(buttons: (seat: number) => number): boolean;
  /** For someone here, by seat of the round. */
  chooseTarget(seat: number, choice: TargetingChoice): void;
  readonly frame: number;
  readonly isWaiting: boolean;
  /** Null where nobody can choose. */
  readonly targeting: RoomTargeting | null;
  /** `withOthers` says for which seats Swap's other boards are included. Left out, for all. */
  views(withOthers?: (seat: number) => boolean): BoardView[];
  takeEvents(): MatchEvent[];
  leave(): void;
}
