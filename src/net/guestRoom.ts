import type { BoardView } from "../core/boardView";
import type { MatchEvent } from "../core/events";
import { checksumPlain } from "../core/plainData";
import { createLobby, HOST_COMPUTER, matchSetupOf, readLobbySetup, scoringOf, setReady, type Lobby } from "../core/room/lobby";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../core/room/series";
import type { TargetingChoice } from "../core/targeting";
import type { Link } from "./link";
import { OnlineRound } from "./onlineRound";
import { PROTOCOL_VERSION, readHostMessage, writeMessage, type GuestMessage, type HostMessage } from "./protocol";
import { mayPauseOnline, type LeaveReason, type OnlineRoom, type RoomAction, type RoomState, type RoomTargeting } from "./room";

export interface GuestRoomOptions {
  /** An open connection to the host. */
  link: Link;
  code: string;
  onState(state: RoomState): void;
  /** The guest is out, for a reason that isn't their own choice. */
  onEnd(reason: LeaveReason): void;
  /** Only tests pretend to have another version. */
  version?: number;
}

/** A guest's copy of a room. It asks, and changes nothing until the host has answered. */
export class GuestRoom implements OnlineRoom {
  state: RoomState | null = null;
  /** The number that the host gave this computer. */
  private computer: number | null = null;
  private play: OnlineRound | null = null;
  private ended = false;
  /** For each request that the host hasn't answered: how many calls of `act` its answer settles. */
  private readonly asked: number[] = [];

  constructor(private readonly options: GuestRoomOptions) {
    const { link, code, version = PROTOCOL_VERSION } = options;
    link.onMessage = (text) => {
      if (this.ended) return;
      const message = readHostMessage(text);
      if (message && this.receive(message)) return;
      link.close();
      this.end("hostBroke");
    };
    link.onClose = (lost) => this.end(lost ? "hostLost" : "hostLeft");
    this.send({ type: "hello", version, code });
  }

  private send(message: GuestMessage): void {
    this.options.link.send(writeMessage(message));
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
      if (this.computer !== null) return false;
      this.computer = message.computer;
      return true;
    }
    const { state, computer } = this;
    if (computer === null) return false;
    if (message.type === "unchanged" || ("answered" in message && message.answered)) {
      const settled = this.asked.shift() ?? 0;
      if (!state) return false;
      if (message.type === "unchanged") {
        this.change({ ...state, answered: state.answered + settled });
        return true;
      }
      return this.showLobby({ ...state, answered: state.answered + settled }, message);
    }
    if (message.type === "lobby" || message.type === "ready") return this.showLobby(state, message);
    if (!state) return false;
    if (message.type === "round") return this.startRound(state, message);
    if (message.round !== state.round || !this.play) return false;
    if (message.type === "paused") {
      this.play.paused = message.paused;
      this.change({ ...state, pausedBy: message.paused ? message.by : null });
      return true;
    }
    if (message.type === "roundOver" && state.phase !== "playing") return false;
    if (!this.play.receive(message)) return false;
    if (message.type === "roundOver") {
      const series = recordRound(state.series!, message.finish);
      this.change({ ...state, phase: series.winners.length > 0 ? "matchOver" : "roundOver", series, pausedBy: null });
    }
    return true;
  }

  private showLobby(state: RoomState | null, message: Extract<HostMessage, { type: "lobby" | "ready" }>): boolean {
    if (message.type === "ready") {
      const lobby = state?.phase === "lobby" ? withReady(state.lobby, message.ready) : null;
      if (lobby) this.change({ ...state!, lobby });
      return lobby !== null;
    }
    const computer = this.computer!;
    const lobby = withReady(createLobby(readLobbySetup(message.setup), computer), message.ready);
    if (!lobby) return false;
    this.play = null;
    const { series = null, round = 0, answered = 0 } = state ?? {};
    this.change({ computer, phase: "lobby", lobby, series, round, pausedBy: null, notice: null, answered });
    return true;
  }

  private startRound(state: RoomState, { round, matchSeed, number }: Extract<HostMessage, { type: "round" }>): boolean {
    const { lobby, computer } = state;
    const series: MatchSeries | null = number === 1 ? createSeries(lobby.seats.length, scoringOf(lobby.setup), matchSeed) : state.series;
    if (state.phase === "playing" || round <= state.round || !series || series.winners.length > 0) return false;
    const { seed, players, number: next } = currentRound(series);
    if (next !== number || series.seed !== matchSeed || players.length === 0) return false;
    const owners = players.map((seat) => {
      const { player } = lobby.setup.seats[seat]!;
      return player.kind === "person" ? player.computer : HOST_COMPUTER;
    });
    this.play = new OnlineRound({
      setup: matchSetupOf(lobby, players), seed, round, owners, computer,
      send: (sent) => this.send(sent as GuestMessage), // only the host sends the other kinds
    });
    this.change({ ...state, phase: "playing", series, round, pausedBy: null });
    return true;
  }

  act(action: RoomAction): void {
    if (!this.state || this.ended) return;
    const request = this.state.phase === "lobby" ? this.requestFor(action) : null;
    if (request) {
      this.asked.push(1);
      this.send(request);
      return;
    }
    if (action.type === "pause") this.pause(action);
    // Settled at once, but not before anything that came earlier.
    if (this.asked.length > 0) this.asked[this.asked.length - 1]!++;
    else this.change({ ...this.state, answered: this.state.answered + 1 });
  }

  /** What to ask the host for. Null for what a guest can't do. People are named by the number they have on this computer. */
  private requestFor(action: RoomAction): GuestMessage | null {
    const { lobby, computer } = this.state!;
    if (action.type === "addSeat") return action.level === null ? { type: "addPlayer" } : null;
    if (action.type !== "ready" && action.type !== "removeSeat" && action.type !== "choose") return null;
    const own = action.player ?? (action.seat === "shared" ? undefined : lobby.setup.seats[action.seat]?.player);
    if (own?.kind !== "person" || own.computer !== computer) return null;
    const player = own.localPlayer;
    if (action.type === "removeSeat") return { type: "removePlayer", player };
    if (action.type === "ready") return { type: "ready", player, ready: action.ready, setup: action.setup ?? checksumPlain(lobby.setup) };
    const { board } = action;
    if ("boards" in board) return { type: "chooseSwap", player, boards: board.boards.map(({ gameMode, rulePreset }) => [gameMode, rulePreset]) };
    if (board.gameMode === "fusion") return { type: "chooseFusion", player, games: board.games };
    return { type: "choose", player, gameMode: board.gameMode, rulePreset: board.rulePreset };
  }

  private pause({ seat, paused }: Extract<RoomAction, { type: "pause" }>): void {
    const { lobby, computer } = this.state!;
    const own = lobby.setup.seats[seat]?.player;
    if (own?.kind !== "person" || own.computer !== computer) return;
    if (!this.play || this.play.winners || !mayPauseOnline(lobby, seat)) return;
    this.send({ type: "pause", player: own.localPlayer, paused });
    // The boards here stop at once. They go on only when the host says so.
    if (!paused) return;
    this.play.paused = true;
    this.change({ ...this.state!, pausedBy: seat });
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

  views(withOthers?: (seat: number) => boolean): BoardView[] {
    return this.play?.views(withOthers) ?? [];
  }

  takeEvents(): MatchEvent[] {
    return this.play?.takeEvents() ?? [];
  }

  leave(): void {
    if (this.ended) return;
    this.ended = true;
    this.play = null;
    this.options.link.close();
  }
}

/** Null if it isn't one answer per seat. */
function withReady(lobby: Lobby, ready: readonly boolean[]): Lobby | null {
  return lobby.seats.length === ready.length ? ready.reduce((all, own, seat) => setReady(all, seat, own), lobby) : null;
}
