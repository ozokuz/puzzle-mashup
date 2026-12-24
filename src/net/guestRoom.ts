import type { BoardView } from "../core/boardView";
import type { MatchEvent } from "../core/events";
import { checksumPlain } from "../core/plainData";
import { createLobby, HOST_COMPUTER, matchSetupOf, readLobbySetup, scoringOf, setReady, type Lobby } from "../core/room/lobby";
import { createSeries, currentRound, readSeries, recordRound, type MatchSeries } from "../core/room/series";
import type { TargetingChoice } from "../core/targeting";
import type { Link } from "./link";
import { OnlineRound } from "./onlineRound";
import { PROTOCOL_VERSION, readHostMessage, writeMessage, type GuestMessage, type HostMessage } from "./protocol";
import { isPaused, mayPauseOnline, type Interruption, type LeaveReason, type OnlineRoom, type RoomAction, type RoomState, type RoomTargeting } from "./room";

export interface GuestRoomOptions {
  /** An open connection to the host. */
  link: Link;
  code: string;
  onState(state: RoomState): void;
  /** The guest is out, for a reason that isn't their own choice. */
  onEnd(reason: LeaveReason): void;
  /** The connection broke, or a new one did before the guest was back. Wants `reconnect` with another one. */
  onCutOff(): void;
  /** Only tests pretend to have another version. */
  version?: number;
}

/** A guest's copy of a room. It asks, and changes nothing until the host has answered. */
export class GuestRoom implements OnlineRoom {
  state: RoomState | null = null;
  /** The number that the host gave this computer. */
  private computer: number | null = null;
  /** Proves to the host that this is the same computer as before. Nobody else ever gets it, not even the screens here. */
  private token: string | null = null;
  /** Null while the connection is gone. */
  private link: Link | null = null;
  /** Whether the host has answered on this connection. */
  private isWelcome = false;
  private play: OnlineRound | null = null;
  /** A round that is on, until all of its boards have arrived. */
  private entering: { state: RoomState; play: OnlineRound } | null = null;
  private ended = false;

  constructor(private readonly options: GuestRoomOptions) {
    this.connect(options.link);
  }

  /** A new connection after `onCutOff`. */
  reconnect(link: Link): void {
    if (this.ended || this.link) link.close();
    else this.connect(link);
  }

  private connect(link: Link): void {
    const { code, version = PROTOCOL_VERSION } = this.options;
    this.link = link;
    this.isWelcome = false;
    link.onMessage = (text) => {
      if (this.ended || this.link !== link) return;
      const message = readHostMessage(text);
      if (message && this.receive(message)) return;
      link.close();
      this.end("hostBroke");
    };
    link.onClose = (lost) => {
      if (this.ended || this.link !== link) return;
      this.link = null;
      if (lost && this.token !== null) this.cutOff();
      else this.end(lost ? "hostLost" : "hostLeft");
    };
    this.send({ type: "hello", version, code, token: this.token });
  }

  /** The boards stand still until the host has let this computer back in. */
  private cutOff(): void {
    this.entering = null;
    if (this.play) this.play.paused = true;
    if (this.state && !this.state.cutOff) this.change({ ...this.state, cutOff: true });
    this.options.onCutOff();
  }

  private send(message: GuestMessage): void {
    this.link?.send(writeMessage(message));
  }

  private end(reason: LeaveReason): void {
    if (this.ended) return;
    this.ended = true;
    this.play = null;
    this.options.onEnd(reason);
  }

  private change(state: RoomState): void {
    this.state = state;
    this.options.onState(state);
  }

  private receive(message: HostMessage): boolean {
    if (message.type === "refused" || message.type === "removed") {
      this.end(message.type === "removed" ? "removed" : message.reason);
      return true;
    }
    if (message.type === "welcome") {
      if (this.isWelcome || (this.computer !== null && this.computer !== message.computer)) return false;
      this.isWelcome = true;
      this.computer = message.computer;
      this.token = message.token;
      return true;
    }
    const { state, computer } = this;
    if (computer === null || !this.isWelcome) return false;
    if (message.type === "match") return this.enter(message, computer);
    if (this.entering) return this.takeBoard(this.entering, message);
    if (message.type === "lobby") {
      const lobby = withReady(createLobby(readLobbySetup(message.setup), computer), message.ready);
      if (!lobby) return false;
      this.play = null;
      const { series = null, round = 0, absent = [] } = state ?? {};
      this.change({ computer, phase: "lobby", lobby, series, round, pausedBy: null, interruption: null, absent, cutOff: false, notice: null });
      return true;
    }
    // Nothing else can come before the lobby or the match.
    if (!state || state.cutOff) return false;
    if (message.type === "absent") {
      this.change({ ...state, absent: message.computers });
      return true;
    }
    if (message.type === "ready") {
      const lobby = state.phase === "lobby" ? withReady(state.lobby, message.ready) : null;
      if (lobby) this.change({ ...state, lobby });
      return lobby !== null;
    }
    if (message.type === "round") return this.startRound(state, message);
    if (message.round !== state.round || !this.play) return false;
    if (message.type === "paused") {
      if (state.phase !== "playing") return false;
      const { pausedBy, interruption } = pauseIn(message);
      this.play.paused = isPaused({ pausedBy, interruption });
      this.change({ ...state, pausedBy, interruption });
      return true;
    }
    if (message.type === "roundOver" && state.phase !== "playing") return false;
    if (!this.play.receive(message)) return false;
    if (message.type === "roundOver") {
      const series = recordRound(state.series!, message.finish);
      this.change({ ...state, phase: series.winners.length > 0 ? "matchOver" : "roundOver", series, pausedBy: null, interruption: null });
    }
    return true;
  }

  /** The host lets this computer into a round that is on, or back into it. Every board follows. */
  private enter(message: Extract<HostMessage, { type: "match" }>, computer: number): boolean {
    const { state, play } = this;
    if (this.entering || (state && !state.cutOff)) return false;
    const { round, absent } = message;
    const lobby = withReady(createLobby(readLobbySetup(message.setup), computer), message.ready);
    const series = lobby && readSeries(message.series, lobby.seats.length);
    if (!series || series.winners.length > 0) return false;
    // In the same round, what was played here just before the break still counts.
    const isSame = play !== null && state?.round === round;
    const entered = isSame ? play : this.newRound(lobby, series, round, computer);
    entered.awaitBoards();
    this.entering = { play: entered, state: { computer, phase: "playing", lobby, series, round, ...pauseIn(message), absent, cutOff: false, notice: null } };
    return true;
  }

  private takeBoard({ state, play }: { state: RoomState; play: OnlineRound }, message: HostMessage): boolean {
    if ((message.type !== "state" && message.type !== "play") || message.round !== state.round || !play.receive(message)) return false;
    if (play.isArriving) return true;
    this.entering = null;
    this.play = play;
    play.paused = isPaused(state);
    this.change(state);
    return true;
  }

  private newRound(lobby: Lobby, series: MatchSeries, round: number, computer: number): OnlineRound {
    const { seed, players } = currentRound(series);
    const owners = players.map((seat) => {
      const { player } = lobby.setup.seats[seat]!;
      return player.kind === "person" ? player.computer : HOST_COMPUTER;
    });
    return new OnlineRound({
      setup: matchSetupOf(lobby, players), seed, round, owners, computer,
      send: (sent) => this.send(sent as GuestMessage), // only the host sends the other kinds
    });
  }

  private startRound(state: RoomState, { round, matchSeed, number }: Extract<HostMessage, { type: "round" }>): boolean {
    const { lobby, computer } = state;
    const series: MatchSeries | null = number === 1 ? createSeries(lobby.seats.length, scoringOf(lobby.setup), matchSeed) : state.series;
    if (state.phase === "playing" || round <= state.round || !series || series.winners.length > 0) return false;
    const { players, number: next } = currentRound(series);
    if (next !== number || series.seed !== matchSeed || players.length === 0) return false;
    this.play = this.newRound(lobby, series, round, computer);
    this.change({ ...state, phase: "playing", series, round, pausedBy: null, interruption: null });
    return true;
  }

  act(action: RoomAction): void {
    const { state } = this;
    if (!state || this.ended || state.cutOff) return;
    const { lobby, phase } = state;
    if (action.type === "addSeat") {
      if (phase === "lobby" && action.level === null) this.send({ type: "addPlayer" });
      return;
    }
    // Everything else is for a person here, by the number they have on this computer.
    if (!("seat" in action) || typeof action.seat !== "number") return;
    const own = lobby.setup.seats[action.seat]?.player;
    if (own?.kind !== "person" || own.computer !== state.computer) return;
    const player = own.localPlayer;
    if (action.type === "pause") {
      if (!this.play || this.play.winners || !mayPauseOnline(lobby, action.seat)) return;
      this.send({ type: "pause", player, paused: action.paused });
      // The boards here stop at once. They go on only when the host says so.
      if (!action.paused) return;
      this.play.paused = true;
      this.change({ ...state, pausedBy: action.seat });
    } else if (phase !== "lobby") {
      return;
    } else if (action.type === "removeSeat") {
      this.send({ type: "removePlayer", player });
    } else if (action.type === "ready") {
      this.send({ type: "ready", player, ready: action.ready, setup: checksumPlain(lobby.setup) });
    } else if (action.type === "choose") {
      const { board } = action;
      if (board.gameMode === "fusion") this.send({ type: "chooseFusion", player, games: board.games });
      else this.send({ type: "choose", player, gameMode: board.gameMode, rulePreset: board.rulePreset });
    }
  }

  tick(buttons: (seat: number) => number): boolean {
    return this.play?.tick(buttons) ?? false;
  }

  chooseTarget(seat: number, choice: TargetingChoice): void {
    this.play?.chooseTarget(seat, choice);
  }

  get frame(): number {
    return this.play?.frame ?? 0;
  }

  get isWaiting(): boolean {
    return this.play?.isWaiting ?? false;
  }

  get targeting(): RoomTargeting | null {
    return this.play?.targetingFor(() => true) ?? null;
  }

  views(): BoardView[] {
    return this.play?.views() ?? [];
  }

  takeEvents(): MatchEvent[] {
    return this.play?.takeEvents() ?? [];
  }

  leave(): void {
    if (this.ended) return;
    this.ended = true;
    this.play = null;
    this.link?.close();
  }
}

function pauseIn(message: Extract<HostMessage, { type: "match" | "paused" }>): { pausedBy: number | null; interruption: Interruption | null } {
  const { pausedBy, interrupted, needsHost, countdown } = message;
  return { pausedBy, interruption: interrupted ? { needsHost, countdown } : null };
}

/** Null if it isn't one answer per seat. */
function withReady(lobby: Lobby, ready: readonly boolean[]): Lobby | null {
  return lobby.seats.length === ready.length ? ready.reduce((all, own, seat) => setReady(all, seat, own), lobby) : null;
}
