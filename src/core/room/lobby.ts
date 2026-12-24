import { builtBoards, fusionBoards, type FusionBoardSetup, type GameBoardSetup } from "../board";
import { CPU_LEVELS, DEFAULT_CPU_LEVEL, type CpuLevel } from "../cpu/levels";
import { MATCH_TYPES, MAX_SEATS, type MatchSetup, type MatchType } from "../match";
import { checksumPlain, fields } from "../plainData";
import { DEFAULT_TUNING, readTuning, type MatchTuning } from "../tuning";
import { DEFAULT_SCORING, readScoring, scoringFor, type Scoring, type ScoringChoices } from "./series";

/** People who can play at one computer. */
export const MAX_LOCAL_PLAYERS = 8;
/** The number of the host's own computer. Guests' computers count from 1. */
export const HOST_COMPUTER = 0;
const MAX_COMPUTERS = 1000;

/** What a player picks: a game with its rule preset, or the games to combine in Fusion. */
export type GameChoice = Omit<GameBoardSetup, "start">;
export type FusionChoice = Omit<FusionBoardSetup, "start">;
export type BoardChoice = GameChoice | FusionChoice;

/** One choice for each match type, so that changing the match type and back loses nothing. */
export interface BoardChoices {
  versus: GameChoice;
  fusion: FusionChoice;
}

/** The match types that a lobby can offer: those with a choice above. */
export type LobbyMatchType = keyof BoardChoices;

export type Selection = "shared" | "perPlayer";

export type SeatPlayer =
  /** `localPlayer` counts from 0 on that person's own computer, and says whose device and profile they use. */
  | { kind: "person"; computer: number; localPlayer: number }
  | { kind: "cpu"; level: CpuLevel };

export interface SeatPlan {
  player: SeatPlayer;
  /** What this player picks for themselves. Kept for later while the choice is shared. */
  choices: BoardChoices;
}

/** Everything the host decides before a match. It is what gets saved, and changing any of it clears readiness. */
export interface LobbySetup {
  matchType: LobbyMatchType;
  selection: Selection;
  /** What everyone plays under shared selection. It belongs to the host, who may have no seat. */
  shared: BoardChoices;
  /** From none to `MAX_SEATS`. */
  seats: SeatPlan[];
  /** `scoringOf` says what comes of it for this many players. */
  scoring: ScoringChoices;
  hostOnlyPause: boolean;
  /** GDD 5.4: whoever loses the connection is eliminated, and play doesn't pause for them. */
  eliminateAbsent: boolean;
  tuning: MatchTuning;
}

/** What `changeSetup` can change. Seats have functions of their own. */
export type SetupChanges = Partial<Omit<LobbySetup, "seats" | "shared">>;

export interface LobbySeat {
  /** Who plays here, as seen from this computer. */
  player:
    | { kind: "local"; name: string }
    | { kind: "cpu"; level: CpuLevel; name: string }
    /** Someone on another computer. */
    | { kind: "remote"; name: string };
  /** CPUs always are. */
  ready: boolean;
}

/** Plain data that functions here replace and never change, so any computer can hold a copy. */
export interface Lobby {
  setup: LobbySetup;
  /** One for each of the setup's seats, in the same order. */
  seats: LobbySeat[];
}

const DEFAULT_CHOICES: BoardChoices = { versus: { gameMode: "tetra", rulePreset: "modern" }, fusion: fusionBoards()[0]! };
export const LOBBY_MATCH_TYPES = MATCH_TYPES.filter((type): type is LobbyMatchType => type in DEFAULT_CHOICES);
const personHere = (localPlayer: number): SeatPlayer => ({ kind: "person", computer: HOST_COMPUTER, localPlayer });

export const DEFAULT_LOBBY_SETUP: LobbySetup = {
  matchType: "versus",
  selection: "perPlayer",
  shared: DEFAULT_CHOICES,
  seats: [0, 1].map((localPlayer) => ({ player: personHere(localPlayer), choices: DEFAULT_CHOICES })),
  scoring: DEFAULT_SCORING,
  hostOnlyPause: false,
  eliminateAbsent: false,
  tuning: DEFAULT_TUNING,
};

/** `ownComputer` is the one that looks at the lobby. */
export function createLobby(setup: LobbySetup = DEFAULT_LOBBY_SETUP, ownComputer = HOST_COMPUTER): Lobby {
  return { setup, seats: setup.seats.map(({ player }, seat) => newSeat(player, seat, ownComputer)) };
}

function newSeat(player: SeatPlayer, seat: number, ownComputer = HOST_COMPUTER): LobbySeat {
  if (player.kind === "cpu") return named({ player: { ...player, name: "" }, ready: true }, seat);
  return named({ player: { kind: player.computer === ownComputer ? "local" : "remote", name: "" }, ready: false }, seat);
}

/** Players are named after their place in the list. */
function named({ player, ready }: LobbySeat, seat: number): LobbySeat {
  const name = player.kind === "cpu" ? `CPU ${seat + 1} (level ${player.level})` : `Player ${seat + 1}`;
  return { player: { ...player, name }, ready };
}

/** The seat of the host, who is the first player at their own computer. Null if they only run the match. */
export function hostSeat({ seats }: LobbySetup): number | null {
  const seat = seats.findIndex(({ player }) => player.kind === "person" && player.computer === HOST_COMPUTER && player.localPlayer === 0);
  return seat < 0 ? null : seat;
}

/** The level of the CPU that plays in each seat, or null for a person. */
export function cpuLevels({ seats }: LobbySetup): (CpuLevel | null)[] {
  return seats.map(({ player }) => (player.kind === "cpu" ? player.level : null));
}

/** The first local player of a computer who has no seat yet, or null if it can't have more. */
export function freeLocalPlayer({ seats }: Pick<LobbySetup, "seats">, computer = HOST_COMPUTER): number | null {
  const taken = seats.flatMap(({ player }) => (player.kind === "person" && player.computer === computer ? [player.localPlayer] : []));
  const free = Array.from({ length: MAX_LOCAL_PLAYERS }, (_, i) => i).find((i) => !taken.includes(i));
  return free ?? null;
}

/** Clears guests' readiness if anything really changed (GDD 5.1). The host keeps theirs. */
export function changeSetup(lobby: Lobby, changes: SetupChanges): Lobby {
  return withSetup(lobby, { ...lobby.setup, ...changes });
}

/** `seats` are those of the new setup, before anyone loses their readiness. */
function withSetup(lobby: Lobby, setup: LobbySetup, seats = lobby.seats): Lobby {
  if (checksumPlain(setup) === checksumPlain(lobby.setup)) return lobby;
  const host = hostSeat(setup);
  return { setup, seats: seats.map((seat, i): LobbySeat => (i === host || seat.player.kind === "cpu" ? seat : { ...seat, ready: false })) };
}

/** The same choices, with this one for its own match type. */
function withBoard(choices: BoardChoices, choice: BoardChoice | undefined): BoardChoices {
  if (!choice) return choices;
  return choice.gameMode === "fusion"
    ? { ...choices, fusion: { gameMode: choice.gameMode, games: [...choice.games] } }
    : { ...choices, versus: { gameMode: choice.gameMode, rulePreset: choice.rulePreset } };
}

/** What one seat plays, or with "shared" what everyone does. */
export function chooseBoard(lobby: Lobby, seat: number | "shared", choice: BoardChoice): Lobby {
  const { setup } = lobby;
  if (setup.selection === "shared" && seat !== "shared") throw new Error("Under shared selection the host chooses");
  if ((choice.gameMode === "fusion") !== (setup.matchType === "fusion")) throw new Error(`Not a choice in ${setup.matchType}: ${choice.gameMode}`);
  if (seat === "shared") return withSetup(lobby, { ...setup, shared: withBoard(setup.shared, choice) });
  return withSetup(lobby, { ...setup, seats: setup.seats.map((own, i) => (i === seat ? { ...own, choices: withBoard(own.choices, choice) } : own)) });
}

/** The player for a CPU's level, or for null a person at this computer. Null if there is no room for one more. */
function playerFor(setup: Pick<LobbySetup, "seats">, level: CpuLevel | null, computer = HOST_COMPUTER): SeatPlayer | null {
  if (level !== null) return { kind: "cpu", level };
  const localPlayer = freeLocalPlayer(setup, computer);
  return localPlayer === null ? null : { kind: "person", computer, localPlayer };
}

/** Whether another CPU, or another person at a computer, fits in. */
export function canAddSeat({ setup }: Lobby, kind: "cpu" | "person", computer = HOST_COMPUTER): boolean {
  return setup.seats.length < MAX_SEATS && (kind === "cpu" || freeLocalPlayer(setup, computer) !== null);
}

/** Adds a CPU of this level at the end, or with null a person. Does nothing without room for one. */
export function addSeat(lobby: Lobby, level: CpuLevel | null, computer = HOST_COMPUTER): Lobby {
  const { setup, seats } = lobby;
  const player = playerFor(setup, level, computer);
  if (!player || setup.seats.length >= MAX_SEATS) return lobby;
  return withSetup(lobby, { ...setup, seats: [...setup.seats, { player, choices: DEFAULT_CHOICES }] }, [...seats, newSeat(player, seats.length)]);
}

export function removeSeat(lobby: Lobby, seat: number): Lobby {
  const others = <T>(all: T[]) => all.filter((_, i) => i !== seat);
  return withSetup(lobby, { ...lobby.setup, seats: others(lobby.setup.seats) }, others(lobby.seats).map(named));
}

/** What many CPUs get at once. They take turns over `boards`. */
export interface CpuChanges {
  level?: CpuLevel;
  boards?: readonly BoardChoice[];
}

/** How many CPUs fit in beside the people. */
export function mostCpus({ setup }: Lobby): number {
  return MAX_SEATS - setup.seats.filter(({ player }) => player.kind === "person").length;
}

/** Adds CPUs at the end, or removes the last ones, until there are this many or no room is left. The others stay as they are. */
export function setCpuCount(lobby: Lobby, count: number, { level = DEFAULT_CPU_LEVEL, boards = [] }: CpuChanges = {}): Lobby {
  const { setup, seats } = lobby;
  const cpus = cpuLevels(setup).flatMap((own, seat) => (own === null ? [] : [seat]));
  const wanted = Math.max(0, Math.min(count, mostCpus(lobby)));
  if (wanted < cpus.length) {
    const gone = new Set(cpus.slice(wanted));
    const stays = (_: unknown, seat: number) => !gone.has(seat);
    return withSetup(lobby, { ...setup, seats: setup.seats.filter(stays) }, seats.filter(stays).map(named));
  }
  const player: SeatPlayer = { kind: "cpu", level };
  const added = Array.from({ length: wanted - cpus.length }, (_, i): SeatPlan => ({ player, choices: withBoard(DEFAULT_CHOICES, boards[(cpus.length + i) % boards.length]) }));
  return withSetup(lobby, { ...setup, seats: [...setup.seats, ...added] }, [...seats, ...added.map((_, i) => newSeat(player, seats.length + i))]);
}

/** Changes every CPU at once. */
export function changeCpus(lobby: Lobby, { level, boards = [] }: CpuChanges): Lobby {
  let cpus = 0;
  const plans = lobby.setup.seats.map((own): SeatPlan => {
    if (own.player.kind !== "cpu") return own;
    return { player: { kind: "cpu", level: level ?? own.player.level }, choices: withBoard(own.choices, boards[cpus++ % boards.length]) };
  });
  const seats = lobby.seats.map((own, seat) => (plans[seat]!.player.kind === "cpu" ? newSeat(plans[seat]!.player, seat) : own));
  return withSetup(lobby, { ...lobby.setup, seats: plans }, seats);
}

/** Gives a seat to a CPU of this level, or back to a person at the host's computer. */
export function setCpu(lobby: Lobby, seat: number, level: CpuLevel | null): Lobby {
  const { setup, seats } = lobby;
  if (cpuLevels(setup)[seat] === level) return lobby;
  const player = playerFor(setup, level);
  if (!player) return lobby;
  return withSetup(
    lobby,
    { ...setup, seats: setup.seats.map((own, i) => (i === seat ? { ...own, player } : own)) },
    seats.map((own, i) => (i === seat ? newSeat(player, seat) : own)),
  );
}

/** What everyone plays under shared selection. */
export function sharedBoard({ setup }: Lobby): BoardChoice {
  return setup.shared[setup.matchType];
}

/** What a seat will play. */
export function boardOf({ setup }: Lobby, seat: number): BoardChoice {
  return (setup.selection === "shared" ? setup.shared : setup.seats[seat]!.choices)[setup.matchType];
}

export function setReady(lobby: Lobby, seat: number, ready: boolean): Lobby {
  return { ...lobby, seats: lobby.seats.map((own, i) => (i === seat ? { ...own, ready } : own)) };
}

/** A match needs an opponent, so it starts with two players or more. */
export const MIN_SEATS = 2;

export function canStart(lobby: Lobby): boolean {
  return lobby.seats.length >= MIN_SEATS && lobby.seats.every((seat) => seat.ready);
}

/** For players at the host's computer. A host without a seat isn't tied to one, so the limit falls away. */
export function mayPause({ setup }: Lobby, seat: number): boolean {
  const host = hostSeat(setup);
  return !setup.hostOnlyPause || host === null || seat === host;
}

/** `players` are the seats that play, from `currentRound`. The round's own seats count within them. Left out, everyone plays. */
export function matchSetupOf(lobby: Lobby, players: readonly number[] = lobby.seats.map((_, seat) => seat)): MatchSetup {
  const { matchType, tuning } = lobby.setup;
  return { matchType, seats: players.map((seat) => ({ board: { ...boardOf(lobby, seat) } })), tuning };
}

/** How the match will be decided, with the defaults for this many players. */
export function scoringOf({ scoring, seats }: LobbySetup): Scoring {
  return scoringFor(scoring, seats.length);
}

/** The setup to remember. The next room starts without guests. */
export function rememberedSetup(setup: LobbySetup): LobbySetup {
  return { ...setup, seats: setup.seats.filter(({ player }) => player.kind === "cpu" || player.computer === HOST_COMPUTER) };
}

/** Gives each seat without a player to another person at the host's computer, and leaves out those who don't fit there. */
function fillSeats(seats: readonly { player: SeatPlayer | null; choices: BoardChoices }[]): SeatPlan[] {
  const filled = [...seats];
  const taken = () => ({ seats: filled.filter((own): own is SeatPlan => own.player !== null) });
  filled.forEach((own, i) => {
    if (!own.player) filled[i] = { ...own, player: playerFor(taken(), null) };
  });
  return taken().seats;
}

/**
 * Reads a setup from untrusted JSON. Anything missing, wrong or no longer playable falls back to its default.
 * It also reads the form from before a lobby could have more than two seats.
 */
export function readLobbySetup(raw: unknown): LobbySetup {
  const { matchType, selection, scoring, hostOnlyPause, eliminateAbsent, tuning } = fields(raw);
  const { shared, seats } = fields(raw).seats === undefined ? fromTwoSeats(fields(raw)) : fields(raw);
  return {
    matchType: LOBBY_MATCH_TYPES.find((type) => type === matchType) ?? DEFAULT_LOBBY_SETUP.matchType,
    selection: selection === "shared" || selection === "perPlayer" ? selection : DEFAULT_LOBBY_SETUP.selection,
    shared: readChoices(shared),
    seats: Array.isArray(seats) ? readSeats(seats) : DEFAULT_LOBBY_SETUP.seats,
    scoring: readScoring(scoring),
    hostOnlyPause: typeof hostOnlyPause === "boolean" ? hostOnlyPause : DEFAULT_LOBBY_SETUP.hostOnlyPause,
    eliminateAbsent: typeof eliminateAbsent === "boolean" ? eliminateAbsent : DEFAULT_LOBBY_SETUP.eliminateAbsent,
    tuning: readTuning(tuning),
  };
}

/** Until build step 7 there were always two seats, in three lists, and the first seat's choice was the shared one. */
function fromTwoSeats({ boards, fusionBoards: fusion, cpus }: Record<string, unknown>): { shared: unknown; seats: unknown[] } {
  const at = (list: unknown, i: number): unknown => (Array.isArray(list) ? list[i] : undefined);
  const seats = [0, 1].map((seat) => ({
    player: CPU_LEVELS.some((level) => level === at(cpus, seat)) ? { kind: "cpu", level: at(cpus, seat) } : personHere(seat),
    choices: { versus: at(boards, seat), fusion: at(fusion, seat) },
  }));
  return { shared: seats[0]!.choices, seats };
}

/** Someone who can't be read, or who has a seat already, becomes another person at the host's computer. */
function readSeats(raw: unknown[]): SeatPlan[] {
  const people = new Set<string>();
  return fillSeats(raw.slice(0, MAX_SEATS).map((entry) => {
    const player = readPlayer(fields(entry).player);
    const person = player?.kind === "person" ? `${player.computer} ${player.localPlayer}` : null;
    const isTwice = person !== null && people.has(person);
    if (person !== null) people.add(person);
    return { player: isTwice ? null : player, choices: readChoices(fields(entry).choices) };
  }));
}

function readPlayer(raw: unknown): SeatPlayer | null {
  const { kind, level, computer, localPlayer } = fields(raw);
  const fits = (value: unknown, below: number) => Number.isInteger(value) && Number(value) >= 0 && Number(value) < below;
  if (kind === "person" && fits(computer, MAX_COMPUTERS) && fits(localPlayer, MAX_LOCAL_PLAYERS)) {
    return { kind, computer: Number(computer), localPlayer: Number(localPlayer) };
  }
  const known = CPU_LEVELS.find((own) => own === level);
  return kind === "cpu" && known ? { kind, level: known } : null;
}

function readChoices(raw: unknown): BoardChoices {
  const { versus, fusion } = fields(raw);
  return { versus: readBoard(versus) ?? DEFAULT_CHOICES.versus, fusion: readFusionBoard(fusion) ?? DEFAULT_CHOICES.fusion };
}

function readFusionBoard(raw: unknown): FusionChoice | undefined {
  const { games } = fields(raw);
  return fusionBoards().find((built) => Array.isArray(games) && built.games.length === games.length && built.games.every((game, i) => game === games[i]));
}

function readBoard(raw: unknown): GameChoice | undefined {
  const { gameMode, rulePreset } = fields(raw);
  return builtBoards().find((built) => built.gameMode === gameMode && built.rulePreset === rulePreset);
}
