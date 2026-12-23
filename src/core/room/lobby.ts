import { builtBoards, fusionBoards, type FusionBoardSetup, type GameBoardSetup } from "../board";
import { hasCpu } from "../cpu/cpuPlayer";
import { CPU_LEVELS, type CpuLevel } from "../cpu/levels";
import { MATCH_TYPES, type MatchSetup, type MatchType } from "../match";
import { checksumPlain } from "../plainData";
import { DEFAULT_TUNING, readTuning, type MatchTuning } from "../tuning";
import { DEFAULT_SCORING, type Scoring } from "./series";

/** Build steps 1 to 6 have two seats. */
const SEATS = 2;
/** The seat of the host, whose choice everyone gets under shared selection. */
export const HOST_SEAT = 0;
export const MAX_WINS = 9;

/** What a player picks: a game with its rule preset, or the games to combine in Fusion. */
export type GameChoice = Omit<GameBoardSetup, "start">;
export type FusionChoice = Omit<FusionBoardSetup, "start">;
export type BoardChoice = GameChoice | FusionChoice;

export type Selection = "shared" | "perPlayer";

/** Everything the host decides before a match. It is what gets saved, and changing any of it clears readiness. */
export interface LobbySetup {
  matchType: MatchType;
  selection: Selection;
  /** One per seat, for Versus. Under shared selection only the host's counts, and the others are kept for later. */
  boards: GameChoice[];
  /** The same for Fusion, so that changing the match type and back loses nothing. */
  fusionBoards: FusionChoice[];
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
  fusionBoards: Array.from({ length: SEATS }, () => fusionBoards()[0]!),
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
  const wanted = { ...lobby.setup, ...changes };
  const setup = mayHaveCpus(wanted) ? wanted : { ...wanted, cpus: wanted.cpus.map(() => null) };
  if (checksumPlain(setup) === checksumPlain(lobby.setup)) return lobby;
  const seats = lobby.seats.map((seat, i): LobbySeat => {
    // The match type has no CPUs, so a person takes over.
    if (seat.player.kind === "cpu" && !mayHaveCpus(setup)) return newSeat(null, i);
    return i === HOST_SEAT || seat.player.kind === "cpu" ? seat : { ...seat, ready: false };
  });
  return { setup, seats };
}

/** Whether CPUs can play this match type yet. */
export function mayHaveCpus({ matchType }: Pick<LobbySetup, "matchType">): boolean {
  return matchType !== "fusion" || hasCpu("fusion");
}

export function chooseBoard(lobby: Lobby, seat: number, choice: BoardChoice): Lobby {
  if (lobby.setup.selection === "shared" && seat !== HOST_SEAT) throw new Error("Under shared selection the host chooses");
  const { matchType, boards, fusionBoards } = lobby.setup;
  if ((choice.gameMode === "fusion") !== (matchType === "fusion")) throw new Error(`Not a choice in ${matchType}: ${choice.gameMode}`);
  if (choice.gameMode === "fusion") {
    const { gameMode, games } = choice;
    return changeSetup(lobby, { fusionBoards: fusionBoards.map((own, i) => (i === seat ? { gameMode, games: [...games] } : own)) });
  }
  const { gameMode, rulePreset } = choice;
  return changeSetup(lobby, { boards: boards.map((own, i) => (i === seat ? { gameMode, rulePreset } : own)) });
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
  const boards = setup.matchType === "fusion" ? setup.fusionBoards : setup.boards;
  return boards[setup.selection === "shared" ? HOST_SEAT : seat]!;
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
  const { selection, boards, fusionBoards: fusion, cpus, scoring, hostOnlyPause, tuning } = fields(raw);
  const { wins } = fields(scoring);
  const winsFit = Number.isInteger(wins) && Number(wins) >= 1 && Number(wins) <= MAX_WINS;
  const matchType = MATCH_TYPES.find((type) => type === fields(raw).matchType) ?? DEFAULT_LOBBY_SETUP.matchType;
  return {
    matchType,
    selection: selection === "shared" || selection === "perPlayer" ? selection : DEFAULT_LOBBY_SETUP.selection,
    boards: DEFAULT_LOBBY_SETUP.boards.map((fallback, i) => readBoard(Array.isArray(boards) ? boards[i] : null) ?? fallback),
    fusionBoards: DEFAULT_LOBBY_SETUP.fusionBoards.map((fallback, i) => readFusionBoard(Array.isArray(fusion) ? fusion[i] : null) ?? fallback),
    cpus: DEFAULT_LOBBY_SETUP.cpus.map((_, i) => CPU_LEVELS.find((level) => mayHaveCpus({ matchType }) && Array.isArray(cpus) && cpus[i] === level) ?? null),
    scoring: winsFit ? { mode: "firstTo", wins: Number(wins) } : DEFAULT_LOBBY_SETUP.scoring,
    hostOnlyPause: typeof hostOnlyPause === "boolean" ? hostOnlyPause : DEFAULT_LOBBY_SETUP.hostOnlyPause,
    tuning: readTuning(tuning),
  };
}

function readFusionBoard(raw: unknown): FusionChoice | undefined {
  const { games } = fields(raw);
  return fusionBoards().find((built) => Array.isArray(games) && built.games.length === games.length && built.games.every((game, i) => game === games[i]));
}

function readBoard(raw: unknown): GameChoice | undefined {
  const { gameMode, rulePreset } = fields(raw);
  return builtBoards().find((built) => built.gameMode === gameMode && built.rulePreset === rulePreset);
}

function fields(raw: unknown): Record<string, unknown> {
  return (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
}
