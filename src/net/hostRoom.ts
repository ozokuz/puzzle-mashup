import type { BoardView } from "../core/boardView";
import { boardModule } from "../core/board";
import { createSeatCpu, type Cpu } from "../core/cpu/cpuPlayer";
import type { MatchEvent } from "../core/events";
import {
  addSeat, canAddSeat, canStart, cpuLevels, createLobby, HOST_COMPUTER, matchSetupOf, removeSeat, scoringOf, type BoardChoice, type Lobby, type LobbySetup,
  type PlayerChoice, type SeatPlayer,
} from "../core/room/lobby";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../core/room/series";
import { readSwapChoice } from "../core/room/swapChoice";
import type { TargetingChoice } from "../core/targeting";
import type { Link } from "./link";
import { applyLobbyAction, isLobbyAction, type LobbyAction } from "./lobbyActions";
import { OnlineRound } from "./onlineRound";
import { MAX_GUESTS, PROTOCOL_VERSION, readGuestMessage, writeMessage, type GuestMessage, type HostMessage, type RefusalReason } from "./protocol";
import { mayPauseOnline, seatOf, type OnlineRoom, type RoomAction, type RoomNotice, type RoomState, type RoomTargeting } from "./room";

export interface HostRoomOptions {
  setup: LobbySetup;
  /** What a guest must know to come in. */
  code: string;
  randomSeed(): number;
  onState(state: RoomState): void;
}

const computerOf = (player: SeatPlayer) => (player.kind === "person" ? player.computer : HOST_COMPUTER);

/** The room itself. It decides everything that all computers must agree on. */
export class HostRoom implements OnlineRoom {
  state: RoomState;
  /** By the number of their computer. */
  private readonly guests = new Map<number, Link>();
  /** Connected, but not in the room yet. */
  private readonly callers = new Set<Link>();
  /** The guest whose request is being handled and not answered yet. */
  private asking: number | null = null;
  private play: OnlineRound | null = null;
  /** By seat of the round. */
  private cpus = new Map<number, Cpu>();

  constructor(private readonly options: HostRoomOptions) {
    const { setup } = options;
    // Nobody else is here yet.
    const seats = setup.seats.filter(({ player }) => computerOf(player) === HOST_COMPUTER);
    this.state = {
      computer: HOST_COMPUTER, phase: "lobby", lobby: createLobby({ ...setup, seats }), series: null, round: 0, pausedBy: null, notice: null, answered: 0,
    };
  }

  /** Somebody connected. They are in once their first message has the right version and code. */
  accept(link: Link): void {
    this.callers.add(link);
    link.onMessage = (text) => this.receive(link, readGuestMessage(text));
    link.onClose = (lost) => {
      this.callers.delete(link);
      const computer = this.computerAt(link);
      if (computer !== null) this.loseGuest(computer, lost ? "lost" : "left");
    };
  }

  private computerAt(link: Link): number | null {
    for (const [computer, own] of this.guests) if (own === link) return computer;
    return null;
  }

  private receive(link: Link, message: GuestMessage | null): void {
    const computer = this.computerAt(link);
    if (computer !== null) {
      if (message && this.receiveFromGuest(computer, message)) return;
      link.close();
      this.loseGuest(computer, "broke");
    } else if (this.callers.has(link)) {
      if (message?.type === "hello") this.greet(link, message);
      else this.hangUp(link);
    }
  }

  private hangUp(caller: Link): void {
    this.callers.delete(caller);
    caller.close();
  }

  private greet(link: Link, { version, code }: Extract<GuestMessage, { type: "hello" }>): void {
    const refuse = (reason: RefusalReason) => {
      link.send(writeMessage({ type: "refused", reason }));
      this.hangUp(link);
    };
    const { lobby, phase } = this.state;
    if (version !== PROTOCOL_VERSION) return refuse("version");
    if (code.trim().toUpperCase() !== this.options.code) return refuse("code");
    if (phase !== "lobby") return refuse("playing");
    if (this.guests.size >= MAX_GUESTS || !canAddSeat(lobby, "cpu")) return refuse("full");
    this.callers.delete(link);
    let computer = HOST_COMPUTER + 1;
    while (this.guests.has(computer)) computer++;
    this.guests.set(computer, link);
    link.send(writeMessage({ type: "welcome", computer }));
    this.change({ notice: null });
    this.setLobby(addSeat(lobby, null, computer));
  }

  /** A guest who is gone ends the match, until #34 brings the disconnect rules. */
  private loseGuest(computer: number, what: RoomNotice["what"]): void {
    const { lobby, phase } = this.state;
    const theirs = lobby.setup.seats.flatMap(({ player }, seat) => (computerOf(player) === computer ? [seat] : []));
    const notice = { what, players: theirs.map((seat) => lobby.seats[seat]!.player.name) };
    this.guests.delete(computer);
    const without = theirs.reduceRight(removeSeat, lobby);
    if (phase !== "lobby") return this.toLobby(without.setup, notice);
    this.change({ notice });
    this.setLobby(without);
  }

  private send(message: HostMessage): void {
    if (this.guests.size === 0) return;
    const text = writeMessage(message);
    for (const [computer, link] of this.guests) {
      const isAnswer = computer === this.asking && "answered" in message;
      if (isAnswer) this.asking = null;
      link.send(isAnswer ? writeMessage({ ...message, answered: true }) : text);
    }
  }

  private change(changes: Partial<RoomState>): void {
    this.state = { ...this.state, ...changes };
    this.options.onState(this.state);
  }

  /** Tells the guests, too. A full lobby's setup is long, so it is sent only when it has changed. */
  private setLobby(lobby: Lobby): void {
    const before = this.state.lobby;
    if (lobby === before) return;
    this.change({ lobby });
    const ready = lobby.seats.map((seat) => seat.ready);
    this.send(lobby.setup === before.setup ? { type: "ready", ready, answered: false } : { type: "lobby", setup: lobby.setup, ready, answered: false });
  }

  /** Nobody is ready there. */
  private toLobby(setup = this.state.lobby.setup, notice: RoomNotice | null = null): void {
    this.play = null;
    const lobby = createLobby(setup);
    this.change({ phase: "lobby", lobby, pausedBy: null, notice });
    this.send({ type: "lobby", setup, ready: lobby.seats.map((seat) => seat.ready), answered: false });
  }

  /** False for a message that no working guest sends. One that merely came too late is ignored. */
  private receiveFromGuest(computer: number, message: GuestMessage): boolean {
    const { phase, lobby, round } = this.state;
    if (message.type === "hello") return false;
    if (message.type === "play" || message.type === "outOfStep") {
      if (message.round !== round) return message.round < round;
      if (!this.play) return true;
      if (!this.play.receive(message, computer)) return false;
      this.checkOver();
      return true;
    }
    if (message.type === "pause") {
      const seat = seatOf(lobby.setup, computer, message.player);
      if (seat !== null && mayPauseOnline(lobby, seat)) this.setPaused(message.paused, seat);
      return true;
    }
    const action = lobbyActionOf(message, computer);
    if (!action) return false;
    this.asking = computer;
    if (phase === "lobby") this.setLobby(applyLobbyAction(lobby, action, computer));
    if (this.asking !== null) this.guests.get(computer)?.send(writeMessage({ type: "unchanged" }));
    this.asking = null;
    return true;
  }

  act(action: RoomAction): void {
    // Whatever comes of it is told together with this.
    const settled = { ...this.state, answered: this.state.answered + 1 };
    this.state = settled;
    this.handle(action);
    if (this.state === settled) this.options.onState(settled);
  }

  private handle(action: RoomAction): void {
    const { phase, lobby, series } = this.state;
    if (action.type === "pause") {
      if (mayPauseOnline(lobby, action.seat)) this.setPaused(action.paused, action.seat);
    } else if (phase === "lobby") {
      if (action.type === "startMatch") {
        if (canStart(lobby)) this.startMatch();
      } else if (isLobbyAction(action)) {
        const after = applyLobbyAction(lobby, action, HOST_COMPUTER);
        this.dismiss(after);
        this.setLobby(after);
      }
    } else if (phase === "roundOver") {
      if (action.type === "nextRound") this.startRound(series!);
    } else if (phase === "matchOver") {
      if (action.type === "startMatch") this.startMatch();
      else if (action.type === "openLobby") this.toLobby();
    }
  }

  /** A guest whose last player the host has removed is out of the room. */
  private dismiss({ setup }: Lobby): void {
    for (const [computer, link] of this.guests) {
      if (setup.seats.some(({ player }) => computerOf(player) === computer)) continue;
      this.guests.delete(computer);
      link.send(writeMessage({ type: "removed" }));
      link.close();
    }
  }

  private startMatch(): void {
    const { lobby } = this.state;
    this.startRound(createSeries(lobby.seats.length, scoringOf(lobby.setup), this.options.randomSeed()));
  }

  private startRound(series: MatchSeries): void {
    const { lobby } = this.state;
    const { number, seed, players } = currentRound(series);
    const round = this.state.round + 1;
    const setup = matchSetupOf(lobby, players);
    const levels = cpuLevels(lobby.setup);
    this.cpus = new Map(
      players.flatMap((seat, i): [number, Cpu][] => {
        const level = levels[seat] ?? null;
        return level === null ? [] : [[i, createSeatCpu(setup.seats[i]!, level, seed, i)]];
      }),
    );
    this.play = new OnlineRound({
      setup, seed, round, owners: players.map((seat) => computerOf(lobby.setup.seats[seat]!.player)), computer: HOST_COMPUTER, guests: [...this.guests.keys()],
      send: (message, to) => this.guests.get(to)?.send(writeMessage(message)),
    });
    this.send({ type: "round", round, matchSeed: series.seed, number });
    this.change({ phase: "playing", series, round, pausedBy: null });
  }

  private setPaused(paused: boolean, by: number): void {
    if (this.state.phase !== "playing" || !this.play || this.play.paused === paused) return;
    this.play.paused = paused;
    this.send({ type: "paused", round: this.state.round, paused, by });
    this.change({ pausedBy: paused ? by : null });
  }

  private checkOver(): void {
    if (this.state.phase !== "playing" || !this.play?.winners) return;
    const series = recordRound(this.state.series!, this.play.result);
    this.change({ phase: series.winners.length > 0 ? "matchOver" : "roundOver", series, pausedBy: null });
  }

  tick(buttons: (seat: number) => number): boolean {
    const { play, cpus } = this;
    if (!play) return false;
    const played = play.tick((seat) => cpus.get(seat)?.buttons(play.view(seat)) ?? buttons(seat));
    this.checkOver();
    return played;
  }

  chooseTarget(seat: number, choice: TargetingChoice): void {
    if (!this.cpus.has(seat)) this.play?.chooseTarget(seat, choice);
  }

  get frame(): number {
    return this.play?.frame ?? 0;
  }

  get isWaiting(): boolean {
    return this.play?.isWaiting ?? false;
  }

  get targeting(): RoomTargeting | null {
    return this.play?.targetingFor((seat) => !this.cpus.has(seat)) ?? null;
  }

  views(withOthers?: (seat: number) => boolean): BoardView[] {
    return this.play?.views(withOthers) ?? [];
  }

  takeEvents(): MatchEvent[] {
    return this.play?.takeEvents() ?? [];
  }

  /** Closes the room for everyone. */
  leave(): void {
    for (const link of [...this.callers, ...this.guests.values()]) link.close();
    this.callers.clear();
    this.guests.clear();
    this.play = null;
  }
}

/** What a guest asks for. Null if there is no such board, or if the message isn't about the lobby. */
function lobbyActionOf(message: GuestMessage, computer: number): LobbyAction | null {
  if (message.type === "addPlayer") return { type: "addSeat", level: null };
  if (!("player" in message) || message.type === "pause") return null;
  // The person decides where that is by now. They may even be gone.
  const whose = { seat: -1, player: { kind: "person", computer, localPlayer: message.player } } as const;
  if (message.type === "removePlayer") return { type: "removeSeat", ...whose };
  if (message.type === "ready") return { type: "ready", ...whose, ready: message.ready, setup: message.setup };
  const board = choiceIn(message);
  return board && { type: "choose", ...whose, board };
}

function choiceIn(message: Extract<GuestMessage, { type: `choose${string}` }>): PlayerChoice | null {
  if (message.type === "chooseSwap") return readSwapChoice({ boards: message.boards.map(([gameMode, rulePreset]) => ({ gameMode, rulePreset })) }) ?? null;
  const board: BoardChoice =
    message.type === "choose" ? { gameMode: message.gameMode, rulePreset: message.rulePreset } : { gameMode: "fusion", games: message.games };
  try {
    boardModule(board);
    return board;
  } catch {
    return null;
  }
}
