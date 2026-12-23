import { builtBoards, type BoardSetup } from "../board";
import { CPU_LEVELS, type CpuLevel } from "../cpu/levels";
import type { GameMode, RulePreset } from "../gameModes";
import type { MatchSetup } from "../match";
import { checksumPlain } from "../plainData";
import { DEFAULT_TUNING, readTuning, type MatchTuning } from "../tuning";
import { DEFAULT_SCORING, type Scoring } from "./series";

/** Build steps 1 to 6 have two seats. */
const SEATS = 2;
/** The seat of the host, whose choice everyone gets under shared selection. */
export const HOST_SEAT = 0;
export const MAX_WINS = 9;

export interface BoardChoice {
  gameMode: GameMode;
  rulePreset: RulePreset;
}

export type Selection = "shared" | "perPlayer";

/** Everything the host decides before a match. It is what gets saved, and changing any of it clears readiness. */
export interface LobbySetup {
  matchType: "versus";
  selection: Selection;
  /** One per seat. Under shared selection only the host's counts, and the others are kept for later. */
  boards: BoardChoice[];
  /** One per seat: the level of the CPU that plays there, or null for a person. */
  cpus: (CpuLevel | null)[];
  scoring: Scoring;
  hostOnlyPause: boolean;
  tuning: MatchTuning;
}

export interface LobbySeat {
  /** Who plays here. Other kinds of player get their own `kind`. */
  player:
    | { kind: "local"; name: string }
    | { kind: "cpu"; level: CpuLevel; name: string }
    /** Someone on another computer, or the free seat that waits for them. */
    | { kind: "remote"; name: string }
    | { kind: "open"; name: string };
  /** CPUs always are. */
  ready: boolean;
}

/** Plain data that functions here replace and never change, so any computer can hold a copy. */
export interface Lobby {
  setup: LobbySetup;
  seats: LobbySeat[];
}

export const DEFAULT_LOBBY_SETUP: LobbySetup = {
  matchType: "versus",
  selection: "perPlayer",
  boards: Array.from({ length: SEATS }, () => ({ gameMode: "tetra", rulePreset: "modern" })),
  cpus: Array.from({ length: SEATS }, () => null),
  scoring: DEFAULT_SCORING,
  hostOnlyPause: false,
  tuning: DEFAULT_TUNING,
};

export function createLobby(setup: LobbySetup = DEFAULT_LOBBY_SETUP): Lobby {
  return { setup, seats: setup.cpus.map((level, seat) => newSeat(level, seat)) };
}

function newSeat(level: CpuLevel | null, seat: number): LobbySeat {
  if (level === null) return { player: { kind: "local", name: `Player ${seat + 1}` }, ready: false };
  return { player: { kind: "cpu", level, name: `CPU ${seat + 1} (level ${level})` }, ready: true };
}

/** Clears guests' readiness if anything really changed (GDD 5.1). The host keeps theirs. */
export function changeSetup(lobby: Lobby, changes: Partial<LobbySetup>): Lobby {
  const setup = { ...lobby.setup, ...changes };
  if (checksumPlain(setup) === checksumPlain(lobby.setup)) return lobby;
  return { setup, seats: lobby.seats.map((seat, i) => (i === HOST_SEAT || seat.player.kind === "cpu" ? seat : { ...seat, ready: false })) };
}

export function chooseBoard(lobby: Lobby, seat: number, { gameMode, rulePreset }: BoardChoice): Lobby {
  if (lobby.setup.selection === "shared" && seat !== HOST_SEAT) throw new Error("Under shared selection the host chooses");
  return changeSetup(lobby, { boards: lobby.setup.boards.map((own, i) => (i === seat ? { gameMode, rulePreset } : own)) });
}

/** Gives a seat to a CPU of this level, or back to a person. */
export function setCpu(lobby: Lobby, seat: number, level: CpuLevel | null): Lobby {
  if (lobby.setup.cpus[seat] === level) return lobby;
  const changed = changeSetup(lobby, { cpus: lobby.setup.cpus.map((own, i) => (i === seat ? level : own)) });
  return { ...changed, seats: changed.seats.map((own, i) => (i === seat ? newSeat(level, seat) : own)) };
}

/** Frees a seat for someone on another computer, or gives it to whoever joined. Nobody new is ready. */
export function setOnlineSeat(lobby: Lobby, seat: number, kind: "open" | "remote"): Lobby {
  const name = `Player ${seat + 1}`;
  return { ...lobby, seats: lobby.seats.map((own, i) => (i === seat ? { player: { kind, name }, ready: false } : own)) };
}

/** What a seat will play. */
export function boardOf({ setup }: Lobby, seat: number): BoardChoice {
  return setup.boards[setup.selection === "shared" ? HOST_SEAT : seat]!;
}

export function setReady(lobby: Lobby, seat: number, ready: boolean): Lobby {
  return { ...lobby, seats: lobby.seats.map((own, i) => (i === seat ? { ...own, ready } : own)) };
}

export function canStart(lobby: Lobby): boolean {
  return lobby.seats.every((seat) => seat.ready);
}

/** With a CPU in the host's seat, the host isn't tied to one, so the limit falls away. */
export function mayPause({ setup }: Lobby, seat: number): boolean {
  return !setup.hostOnlyPause || seat === HOST_SEAT || setup.cpus[HOST_SEAT] !== null;
}

/** Online the host is a person even when a CPU plays in their seat, so the limit always holds. */
export function mayPauseOnline({ setup }: Lobby, seat: number): boolean {
  return !setup.hostOnlyPause || seat === HOST_SEAT;
}

export function matchSetupOf(lobby: Lobby): MatchSetup {
  const { matchType, tuning } = lobby.setup;
  return { matchType, seats: lobby.seats.map((_, i) => ({ board: { ...boardOf(lobby, i) } })), tuning };
}

/** Reads a saved setup from untrusted JSON. Anything missing, wrong or no longer playable falls back to its default. */
export function readLobbySetup(raw: unknown): LobbySetup {
  const { selection, boards, cpus, scoring, hostOnlyPause, tuning } = fields(raw);
  const { wins } = fields(scoring);
  const winsFit = Number.isInteger(wins) && Number(wins) >= 1 && Number(wins) <= MAX_WINS;
  return {
    matchType: "versus",
    selection: selection === "shared" || selection === "perPlayer" ? selection : DEFAULT_LOBBY_SETUP.selection,
    boards: DEFAULT_LOBBY_SETUP.boards.map((fallback, i) => readBoard(Array.isArray(boards) ? boards[i] : null) ?? fallback),
    cpus: DEFAULT_LOBBY_SETUP.cpus.map((_, i) => CPU_LEVELS.find((level) => Array.isArray(cpus) && cpus[i] === level) ?? null),
    scoring: winsFit ? { mode: "firstTo", wins: Number(wins) } : DEFAULT_LOBBY_SETUP.scoring,
    hostOnlyPause: typeof hostOnlyPause === "boolean" ? hostOnlyPause : DEFAULT_LOBBY_SETUP.hostOnlyPause,
    tuning: readTuning(tuning),
  };
}

function readBoard(raw: unknown): BoardSetup | undefined {
  const { gameMode, rulePreset } = fields(raw);
  return builtBoards().find((built) => built.gameMode === gameMode && built.rulePreset === rulePreset);
}

function fields(raw: unknown): Record<string, unknown> {
  return (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
}
