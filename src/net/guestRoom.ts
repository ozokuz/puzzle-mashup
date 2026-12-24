import type { BoardView } from "../core/boardView";
import type { MatchEvent } from "../core/events";
import { checksumPlain } from "../core/plainData";
import { createLobby, HOST_SEAT, matchSetupOf, mayPauseOnline, readLobbySetup, scoringOf, setOnlineSeat, setReady } from "../core/room/lobby";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../core/room/series";
import type { Link } from "./link";
import { OnlineRound } from "./onlineRound";
import { PROTOCOL_VERSION, readHostMessage, type GuestMessage, type HostMessage } from "./protocol";
import { GUEST_SEAT, type LeaveReason, type OnlineRoom, type RoomAction, type RoomState } from "./room";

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

/** The guest's copy of a room. It asks, and changes nothing until the host has answered. */
export class GuestRoom implements OnlineRoom {
  state: RoomState | null = null;
  private play: OnlineRound | null = null;
  private ended = false;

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
    this.options.link.send(JSON.stringify(message));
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
    if (message.type === "refused") {
      this.end(message.reason);
      return true;
    }
    if (message.type === "lobby") {
      this.play = null;
      // On this computer the guest's seat is the local one, and a person hosting is somewhere else.
      const fresh = createLobby(readLobbySetup(message.setup));
      const seated = fresh.setup.cpus[HOST_SEAT] === null ? setOnlineSeat(fresh, HOST_SEAT, "remote") : fresh;
      const lobby = message.ready.reduce((all, ready, seat) => setReady(all, seat, ready), seated);
      const { series = null, round = 0 } = this.state ?? {};
      this.change({ ownSeat: GUEST_SEAT, phase: "lobby", lobby, series, round, pausedBy: null, notice: null });
      return true;
    }
    const { state } = this;
    if (!state) return false;
    if (message.type === "round") return this.startRound(state, message);
    if (message.round !== state.round || !this.play) return false;
    if (message.type === "paused") {
      this.play.paused = message.paused;
      this.change({ ...state, pausedBy: message.paused ? message.by : null });
      return true;
    }
    if (!this.play.receive(message)) return false;
    if (message.type === "roundOver") {
      if (state.phase !== "playing") return false;
      const series = recordRound(state.series!, message.finish);
      this.change({ ...state, phase: series.winners.length > 0 ? "matchOver" : "roundOver", series, pausedBy: null });
    }
    return true;
  }

  private startRound(state: RoomState, { round, matchSeed, number }: Extract<HostMessage, { type: "round" }>): boolean {
    const { lobby } = state;
    const series: MatchSeries | null = number === 1 ? createSeries(lobby.seats.length, scoringOf(lobby.setup), matchSeed) : state.series;
    if (state.phase === "playing" || round <= state.round || !series || series.winners.length > 0) return false;
    const next = currentRound(series);
    if (next.number !== number || series.seed !== matchSeed) return false;
    this.play = new OnlineRound({
      setup: matchSetupOf(lobby, next.players), seed: next.seed, round, ownSeat: GUEST_SEAT, isHost: false, send: (sent) => this.send(sent as GuestMessage), // only the host sends the other kinds
    });
    this.change({ ...state, phase: "playing", series, round, pausedBy: null });
    return true;
  }

  act(action: RoomAction): void {
    const { state } = this;
    if (!state || this.ended) return;
    if (action.type === "choose" && state.phase === "lobby") {
      const { board } = action;
      if (board.gameMode === "fusion") this.send({ type: "chooseFusion", games: board.games });
      else this.send({ type: "choose", gameMode: board.gameMode, rulePreset: board.rulePreset });
    } else if (action.type === "ready" && state.phase === "lobby") {
      this.send({ type: "ready", ready: action.ready, setup: checksumPlain(state.lobby.setup) });
    } else if (action.type === "pause" && this.play && !this.play.winners && mayPauseOnline(state.lobby, GUEST_SEAT)) {
      // The own board stops at once. It goes on only when the host says so.
      this.send({ type: "pause", paused: action.paused });
      if (!action.paused) return;
      this.play.paused = true;
      this.change({ ...state, pausedBy: GUEST_SEAT });
    }
  }

  tick(buttons: () => number): boolean {
    return this.play?.tick(buttons) ?? false;
  }

  get frame(): number {
    return this.play?.ownFrame ?? 0;
  }

  get isWaiting(): boolean {
    return this.play?.isWaiting ?? false;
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
    this.options.link.close();
  }
}
