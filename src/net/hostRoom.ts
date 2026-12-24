import type { BoardView } from "../core/boardView";
import { boardModule } from "../core/board";
import { createCpu, type CpuPlayer } from "../core/cpu/cpuPlayer";
import type { MatchEvent } from "../core/events";
import { checksumPlain } from "../core/plainData";
import {
  type BoardChoice,
  canStart, changeSetup, chooseBoard, cpuLevels, createLobby, DEFAULT_LOBBY_SETUP, matchSetupOf, scoringOf, setCpu, setOnlineSeat, setReady,
  type Lobby, type LobbySetup,
} from "../core/room/lobby";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../core/room/series";
import type { Link } from "./link";
import { OnlineRound } from "./onlineRound";
import { PROTOCOL_VERSION, readGuestMessage, type GuestMessage, type HostMessage, type RefusalReason } from "./protocol";
import { GUEST_COMPUTER, GUEST_SEAT, HOST_SEAT, mayPauseOnline, type OnlineRoom, type RoomAction, type RoomNotice, type RoomState } from "./room";

export interface HostRoomOptions {
  setup: LobbySetup;
  /** What a guest must know to come in. */
  code: string;
  randomSeed(): number;
  onState(state: RoomState): void;
}

/** The room itself. It decides everything that both computers must agree on. */
export class HostRoom implements OnlineRoom {
  state: RoomState;
  private guest: Link | null = null;
  /** Connected, but not in the room yet. */
  private readonly callers = new Set<Link>();
  private play: OnlineRound | null = null;
  private cpu: CpuPlayer | null = null;

  constructor(private readonly options: HostRoomOptions) {
    this.state = {
      ownSeat: HOST_SEAT, phase: "lobby", lobby: this.freshLobby(options.setup), series: null, round: 0, pausedBy: null, notice: null,
    };
  }

  /** The guest's seat can't be a CPU's here, and there are no more than two. Nobody is ready. */
  private freshLobby(setup: LobbySetup): Lobby {
    const [host, guest] = [HOST_SEAT, GUEST_SEAT].map((seat) => setup.seats[seat] ?? DEFAULT_LOBBY_SETUP.seats[seat]!);
    const player = { kind: "person", computer: GUEST_COMPUTER, localPlayer: 0 } as const;
    const lobby = createLobby({ ...setup, seats: [host!, { ...guest!, player }] });
    return setOnlineSeat(lobby, GUEST_SEAT, this.guest ? "remote" : "open");
  }

  /** Somebody connected. They are in once their first message has the right version and code. */
  accept(link: Link): void {
    this.callers.add(link);
    link.onMessage = (text) => this.receive(link, readGuestMessage(text));
    link.onClose = (lost) => {
      this.callers.delete(link);
      if (link === this.guest) this.loseGuest(lost ? "guestLost" : "guestLeft");
    };
  }

  private receive(link: Link, message: GuestMessage | null): void {
    if (link === this.guest) {
      if (!message || !this.receiveFromGuest(message)) this.drop(link);
    } else if (this.callers.has(link)) {
      if (message?.type === "hello") this.greet(link, message);
      else this.drop(link);
    }
  }

  private drop(link: Link): void {
    link.close();
    this.callers.delete(link);
    if (link === this.guest) this.loseGuest("guestBroke");
  }

  private greet(link: Link, { version, code }: Extract<GuestMessage, { type: "hello" }>): void {
    const refuse = (reason: RefusalReason) => {
      link.send(JSON.stringify({ type: "refused", reason } satisfies HostMessage));
      this.drop(link);
    };
    if (version !== PROTOCOL_VERSION) return refuse("version");
    if (code.trim().toUpperCase() !== this.options.code) return refuse("code");
    if (this.guest) return refuse("full");
    this.callers.delete(link);
    this.guest = link;
    this.change({ lobby: setOnlineSeat(this.state.lobby, GUEST_SEAT, "remote"), notice: null });
    this.sendLobby();
  }

  /** A guest who is gone ends the match, until build step 7 brings the disconnect rules. */
  private loseGuest(notice: RoomNotice): void {
    this.guest = null;
    if (this.state.phase === "lobby") this.change({ lobby: setOnlineSeat(this.state.lobby, GUEST_SEAT, "open"), notice });
    else this.toLobby(notice);
  }

  private send(message: HostMessage): void {
    this.guest?.send(JSON.stringify(message));
  }

  private change(changes: Partial<RoomState>): void {
    this.state = { ...this.state, ...changes };
    this.options.onState(this.state);
  }

  private sendLobby(): void {
    const { setup, seats } = this.state.lobby;
    this.send({ type: "lobby", setup, ready: seats.map((seat) => seat.ready) });
  }

  private setLobby(lobby: Lobby): void {
    if (lobby === this.state.lobby) return;
    this.change({ lobby });
    this.sendLobby();
  }

  private toLobby(notice: RoomNotice | null = null): void {
    this.play = null;
    this.change({ phase: "lobby", lobby: this.freshLobby(this.state.lobby.setup), pausedBy: null, notice });
    this.sendLobby();
  }

  /** False for a message that no working guest sends. One that merely came too late is ignored. */
  private receiveFromGuest(message: GuestMessage): boolean {
    const { phase, lobby, round } = this.state;
    switch (message.type) {
      case "hello":
        return false;
      case "choose":
      case "chooseFusion": {
        const board: BoardChoice =
          message.type === "choose" ? { gameMode: message.gameMode, rulePreset: message.rulePreset } : { gameMode: "fusion", games: message.games };
        try {
          boardModule(board);
        } catch {
          return false;
        }
        // The host may have changed the match type meanwhile.
        const fits = (board.gameMode === "fusion") === (lobby.setup.matchType === "fusion");
        if (phase === "lobby" && fits && lobby.setup.selection === "perPlayer") this.setLobby(chooseBoard(lobby, GUEST_SEAT, board));
        return true;
      }
      case "ready":
        if (phase !== "lobby") return true;
        if (!message.ready || message.setup === checksumPlain(lobby.setup)) this.setLobby(setReady(lobby, GUEST_SEAT, message.ready));
        return true;
      case "pause":
        if (mayPauseOnline(lobby, GUEST_SEAT)) this.setPaused(message.paused, GUEST_SEAT);
        return true;
      default:
        if (message.round !== round) return message.round < round;
        if (!this.play) return true;
        if (!this.play.receive(message)) return false;
        this.checkOver();
        return true;
    }
  }

  act(action: RoomAction): void {
    const { phase, lobby, series } = this.state;
    if (action.type === "pause") return this.setPaused(action.paused, HOST_SEAT);
    if (phase === "lobby") {
      if (action.type === "choose") this.setLobby(chooseBoard(lobby, lobby.setup.selection === "shared" ? "shared" : HOST_SEAT, action.board));
      else if (action.type === "ready") this.setLobby(setReady(lobby, HOST_SEAT, action.ready));
      else if (action.type === "changeSetup") this.setLobby(changeSetup(lobby, action.changes));
      else if (action.type === "setCpu") this.setLobby(setCpu(lobby, HOST_SEAT, action.level));
      else if (action.type === "startMatch" && canStart(lobby)) this.startMatch();
    } else if (phase === "roundOver") {
      if (action.type === "nextRound") this.startRound(series!);
    } else if (phase === "matchOver") {
      if (action.type === "startMatch") this.startMatch();
      else if (action.type === "openLobby") this.toLobby();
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
    const level = cpuLevels(lobby.setup)[HOST_SEAT] ?? null;
    this.cpu = level === null ? null : createCpu(setup.seats[HOST_SEAT]!.board, level, seed, HOST_SEAT);
    this.play = new OnlineRound({ setup, seed, round, ownSeat: HOST_SEAT, isHost: true, send: (message) => this.send(message as HostMessage) }); // only the guest sends the other kind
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

  tick(buttons: () => number): boolean {
    const { play, cpu } = this;
    if (!play) return false;
    const played = play.tick(cpu ? () => cpu.buttons(play.view(HOST_SEAT)) : buttons);
    this.checkOver();
    return played;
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

  /** Closes the room for everyone. */
  leave(): void {
    for (const link of [...this.callers, ...(this.guest ? [this.guest] : [])]) link.close();
    this.callers.clear();
    this.guest = null;
    this.play = null;
  }
}
