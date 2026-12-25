import type { BoardView } from "../core/boardView";
import type { MatchEvent } from "../core/events";
import type { Handling } from "../core/handling";
import { checksumPlain } from "../core/plainData";
import { computerOf, createLobby, matchSetupOf, readLobbySetup, scoringOf, setReady, type Lobby, type SeatHandling } from "../core/room/lobby";
import { createSeries, currentRound, dropPlayers, readSeries, recordRound, type MatchSeries } from "../core/room/series";
import type { RoundStats } from "../core/roundStats";
import type { TargetingChoice, TargetingFrame } from "../core/targeting";
import type { Link } from "./link";
import { OnlineRound } from "./onlineRound";
import { RecordingRequests } from "./recordings";
import { PROTOCOL_VERSION, readHostMessage, writeMessage, type GuestMessage, type HostMessage } from "./protocol";
import { isPaused, mayPauseOnline, resultOf, type Interruption, type LeaveReason, type OnlineRoom, type PlayedMatch, type RoomAction, type RoomState } from "./room";

export interface GuestRoomOptions {
  /** An open connection to the host. */
  link: Link;
  code: string;
  /** Joins as a spectator, without a seat. */
  watches?: boolean;
  onState(state: RoomState): void;
  /** A match is over, and the host has sent the recordings of all its rounds. */
  onReplay?(match: PlayedMatch): void;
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
  /** Of the people here. Null until the app has said. */
  private handling: readonly Handling[] | null = null;
  /** Whether the host has answered on this connection. */
  private isWelcome = false;
  private play: OnlineRound | null = null;
  /** A round that is on, until all of its boards have arrived. */
  private entering: { state: RoomState; play: OnlineRound } | null = null;
  private ended = false;
  private readonly recordings = new RecordingRequests((round, part) => this.send({ type: "wantRecording", round, part }));
  /** Matches that are over, until all of their recordings are here. `last` is the room's number of the last round. */
  private finished: (Omit<PlayedMatch, "rounds"> & { last: number })[] = [];
  private lastFinished = 0;
  /** For each request that the host hasn't answered: how many calls of `act` its answer settles. */
  private readonly asked: number[] = [];

  constructor(private readonly options: GuestRoomOptions) {
    this.connect(options.link);
  }

  /** A new connection after `onCutOff`. */
  reconnect(link: Link): void {
    if (this.ended || this.link) link.close();
    else this.connect(link);
  }

  private connect(link: Link): void {
    const { code, watches = false, version = PROTOCOL_VERSION } = this.options;
    this.link = link;
    this.isWelcome = false;
    link.onMessage = (text) => {
      if (this.link !== link) return;
      const message = readHostMessage(text);
      if (this.ended) {
        if (message?.type === "recording") this.takeRecording(message);
        return;
      }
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
    this.send({ type: "hello", version, code, token: this.token, watches });
  }

  /** The boards stand still until the host has let this computer back in. */
  private cutOff(): void {
    this.entering = null;
    if (this.play) this.play.paused = true;
    // Their answers won't come any more. How the lobby looks later shows what came of them.
    const settled = this.asked.splice(0).reduce((sum, own) => sum + own, 0);
    if (this.state && !this.state.cutOff) this.change({ ...this.state, cutOff: true, answered: this.state.answered + settled });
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
    const isBack = this.state?.cutOff && !state.cutOff;
    this.state = state;
    this.options.onState(state);
    if (state.cutOff) return;
    const { phase, round, lobby, series } = state;
    if (phase === "matchOver" && round !== this.lastFinished) {
      this.lastFinished = round;
      this.finished.push({ lobby, series: series!, last: round });
    }
    if (isBack) this.recordings.askAgain();
    // The rounds of the match that is on come along bit by bit, so that there is little left to send at its end.
    const isOn = phase === "playing" || phase === "roundOver";
    this.recordings.want([...this.finished.flatMap(roundsOf), ...(isOn ? roundsOf({ series: series!, last: phase === "playing" ? round - 1 : round }) : [])]);
    // A match that ends between two rounds may have been here already.
    this.handOverReplays();
  }

  private takeRecording(message: Extract<HostMessage, { type: "recording" }>): void {
    this.recordings.receive(message);
    this.handOverReplays();
    if (this.ended) this.finishUp();
  }

  private handOverReplays(): void {
    this.finished = this.finished.filter((match) => {
      const recordings = roundsOf(match).map((round) => this.recordings.get(round));
      if (recordings.includes(undefined)) return true;
      const rounds = recordings.filter((recording) => recording != null);
      // The host didn't have one any more, or sent something else.
      if (rounds.length === recordings.length) this.options.onReplay?.({ lobby: match.lobby, series: match.series, rounds });
      return false;
    });
  }

  /** The room is over for the people here. The connection closes once the replays of finished matches have arrived. */
  private finishUp(): void {
    if (this.finished.length > 0) this.recordings.want(this.finished.flatMap(roundsOf));
    else {
      this.link?.close();
      this.link = null;
    }
  }

  private receive(message: HostMessage): boolean {
    if (message.type === "refused" || message.type === "removed") {
      this.end(message.type === "removed" ? "removed" : message.reason);
      return true;
    }
    if (message.type === "closing") {
      this.end("hostLeft");
      this.finishUp();
      return true;
    }
    if (message.type === "welcome") {
      if (this.isWelcome || (this.computer !== null && this.computer !== message.computer)) return false;
      this.isWelcome = true;
      this.computer = message.computer;
      this.token = message.token;
      this.sendHandling();
      return true;
    }
    const { state, computer } = this;
    if (computer === null || !this.isWelcome) return false;
    if (message.type === "recording") {
      this.takeRecording(message);
      return true;
    }
    if (message.type === "match") return this.enter(message, computer);
    if (this.entering) return this.takeBoard(this.entering, message);
    // Nothing else can come before the lobby or the match.
    if ((!state || state.cutOff) && message.type !== "lobby") return false;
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
    if (message.type === "absent") {
      this.change({ ...state, absent: message.computers });
      return true;
    }
    if (message.type === "round") return this.startRound(state, message);
    if (message.round !== state.round || !this.play) return false;
    if (message.type === "outOfMatch") {
      if (state.phase === "lobby" || state.phase === "matchOver" || message.seats.some((seat) => seat >= state.lobby.seats.length)) return false;
      this.change({ ...state, outOfMatch: message.seats, ...(state.phase === "roundOver" ? resultOf(dropPlayers(state.series!, message.seats)) : {}) });
      return true;
    }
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
      this.change({ ...state, ...resultOf(recordRound(state.series!, message.finish, state.outOfMatch)), pausedBy: null, interruption: null });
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
    const { series = null, handling = [], round = 0, absent = [], answered = 0 } = state ?? {};
    this.change({ computer, phase: "lobby", lobby, series, handling, round, pausedBy: null, interruption: null, absent, outOfMatch: [], cutOff: false, watching: 0, waitingForSeat: 0, notice: null, answered });
    return true;
  }

  /** The host lets this computer into a round that is on, or back into it. Every board follows. */
  private enter(message: Extract<HostMessage, { type: "match" }>, computer: number): boolean {
    const { state, play } = this;
    if (this.entering || (state && !state.cutOff)) return false;
    const { round, handling, absent, outOfMatch } = message;
    const lobby = withReady(createLobby(readLobbySetup(message.setup), computer), message.ready);
    const series = lobby && readSeries(message.series, lobby.seats.length);
    if (!series || series.winners.length > 0 || handling.length !== lobby.seats.length || outOfMatch.some((seat) => seat >= lobby.seats.length)) return false;
    // In the same round, what was played here just before the break still counts.
    const isSame = play !== null && state?.round === round;
    const entered = isSame ? play : this.newRound(lobby, series, handling, round, computer);
    entered.awaitBoards();
    const hasSeat = lobby.seats.some(({ player }) => player.kind === "local");
    this.entering = {
      play: entered,
      state: {
        computer, phase: "playing", lobby, series, handling, round, ...pauseIn(message), absent, outOfMatch, cutOff: false, watching: 0,
        waitingForSeat: state?.waitingForSeat ?? (hasSeat || this.options.watches ? 0 : 1), notice: null, answered: 0,
      },
    };
    return true;
  }

  private takeBoard({ state, play }: { state: RoomState; play: OnlineRound }, message: HostMessage): boolean {
    if ((message.type !== "state" && message.type !== "play") || message.round !== state.round || !play.receive(message)) return false;
    if (play.isArriving) return true;
    this.entering = null;
    this.play = play;
    play.paused = isPaused(state);
    this.change({ ...state, answered: this.state?.answered ?? 0 });
    return true;
  }

  private newRound(lobby: Lobby, series: MatchSeries, handling: SeatHandling, round: number, computer: number): OnlineRound {
    const { seed, players } = currentRound(series);
    const owners = players.map((seat) => computerOf(lobby.setup.seats[seat]!.player));
    return new OnlineRound({
      setup: matchSetupOf(lobby, players, handling), seed, round, owners, computer,
      send: (sent) => this.send(sent as GuestMessage), // only the host sends the other kinds
    });
  }

  private startRound(state: RoomState, { round, matchSeed, number, handling }: Extract<HostMessage, { type: "round" }>): boolean {
    const { lobby, computer } = state;
    const series: MatchSeries | null = number === 1 ? createSeries(lobby.seats.length, scoringOf(lobby.setup), matchSeed) : state.series;
    if (state.phase === "playing" || round <= state.round || !series || series.winners.length > 0) return false;
    const { players, number: next } = currentRound(series);
    if (handling.length !== lobby.seats.length || next !== number || series.seed !== matchSeed || players.length === 0) return false;
    this.play = this.newRound(lobby, series, handling, round, computer);
    this.change({ ...state, phase: "playing", series, handling, round, outOfMatch: series.outOfMatch, pausedBy: null, interruption: null });
    return true;
  }

  act(action: RoomAction): void {
    if (!this.state || this.ended) return;
    const request = this.state.phase === "lobby" && !this.state.cutOff ? this.requestFor(action) : null;
    if (request) {
      this.asked.push(1);
      this.send(request);
      return;
    }
    if (action.type === "pause" && !this.state.cutOff) this.pause(action);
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
    if (!this.play || this.play.winners || !mayPauseOnline(this.state!, seat)) return;
    this.send({ type: "pause", player: own.localPlayer, paused });
    // The boards here stop at once. They go on only when the host says so.
    if (!paused) return;
    this.play.paused = true;
    this.change({ ...this.state!, pausedBy: seat });
  }

  setHandling(handling: readonly Handling[]): void {
    this.handling = handling;
    this.sendHandling();
  }

  private sendHandling(): void {
    if (this.handling && this.isWelcome) this.send({ type: "handling", handling: [...this.handling] });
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

  get targeting(): TargetingFrame | null {
    return this.play?.targetingFor(() => true) ?? null;
  }

  stats(): (RoundStats | null)[] {
    return this.play?.statsFor(() => true) ?? [];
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
    if (this.finished.length > 0) this.send({ type: "leaving" });
    this.finishUp();
  }
}

/** The room's numbers of a match's rounds that are over. */
function roundsOf({ series, last }: { series: MatchSeries; last: number }): number[] {
  return series.rounds.map((_, i) => last - series.rounds.length + 1 + i);
}

function pauseIn(message: Extract<HostMessage, { type: "match" | "paused" }>): { pausedBy: number | null; interruption: Interruption | null } {
  const { pausedBy, interrupted, needsHost, countdown } = message;
  return { pausedBy, interruption: interrupted ? { needsHost, countdown } : null };
}

/** Null if it isn't one answer per seat. */
function withReady(lobby: Lobby, ready: readonly boolean[]): Lobby | null {
  return lobby.seats.length === ready.length ? ready.reduce((all, own, seat) => setReady(all, seat, own), lobby) : null;
}
