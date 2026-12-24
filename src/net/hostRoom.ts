import type { BoardView } from "../core/boardView";
import { boardModule } from "../core/board";
import { createCpu, type CpuPlayer } from "../core/cpu/cpuPlayer";
import type { MatchEvent } from "../core/events";
import { checksumPlain } from "../core/plainData";
import {
  type BoardChoice,
  addSeat, canAddSeat, canStart, changeSetup, chooseBoard, cpuLevels, createLobby, HOST_COMPUTER, matchSetupOf, removeSeat, scoringOf, setCpu,
  setReady, type Lobby, type LobbySetup, type SeatPlayer,
} from "../core/room/lobby";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../core/room/series";
import { FRAMES_PER_SECOND } from "../core/match";
import type { TargetingChoice } from "../core/targeting";
import type { Link } from "./link";
import { OnlineRound } from "./onlineRound";
import { MAX_GUESTS, PROTOCOL_VERSION, readGuestMessage, writeMessage, type GuestMessage, type HostMessage, type RefusalReason } from "./protocol";
import { absentSeats, isPaused, mayPauseOnline, seatOf, type Interruption, type OnlineRoom, type RoomAction, type RoomNotice, type RoomState, type RoomTargeting } from "./room";

export interface HostRoomOptions {
  setup: LobbySetup;
  /** What a guest must know to come in. */
  code: string;
  randomSeed(): number;
  /** A new secret that nobody can guess, up to 64 characters long. */
  newToken(): string;
  onState(state: RoomState): void;
}

/** GDD 5.4: from 5 seconds on, the host resumes. Counted from the pause. */
export const LONG_BREAK_TICKS = 5 * FRAMES_PER_SECOND;
/** GDD 5.4: the countdown after a shorter break. */
const SHORT_COUNTDOWN = 1 * FRAMES_PER_SECOND;
/** GDD 5.4: and the one after the host has resumed. */
const LONG_COUNTDOWN = 5 * FRAMES_PER_SECOND;

/** A guest's computer. It keeps its number and seats while its connection is gone. */
interface Member {
  link: Link | null;
  /** Whoever has it is this computer. It leaves here only in its own `welcome`. */
  token: string;
}

const computerOf = (player: SeatPlayer) => (player.kind === "person" ? player.computer : HOST_COMPUTER);

/** The room itself. It decides everything that all computers must agree on. */
export class HostRoom implements OnlineRoom {
  state: RoomState;
  /** By the number of their computer. */
  private readonly guests = new Map<number, Member>();
  /** Connected, but not in the room yet. */
  private readonly callers = new Set<Link>();
  private play: OnlineRound | null = null;
  /** How the match stood when that round began. Whoever comes in later starts from it. */
  private playedSeries: MatchSeries | null = null;
  /** By seat of the round. */
  private cpus = new Map<number, CpuPlayer>();
  /** Counts on through pauses. */
  private ticks = 0;
  /** What `state.interruption` is made from. `left` are the ticks of its countdown. */
  private broken: { since: number; needsHost: boolean; left: number | null } | null = null;

  constructor(private readonly options: HostRoomOptions) {
    const { setup } = options;
    // Nobody else is here yet.
    const seats = setup.seats.filter(({ player }) => computerOf(player) === HOST_COMPUTER);
    this.state = {
      computer: HOST_COMPUTER, phase: "lobby", lobby: createLobby({ ...setup, seats }), series: null, round: 0, pausedBy: null,
      interruption: null, absent: [], cutOff: false, notice: null,
    };
  }

  /** Somebody connected. They are in once their first message has the right version and code. */
  accept(link: Link): void {
    this.callers.add(link);
    link.onMessage = (text) => this.receive(link, readGuestMessage(text));
    link.onClose = (lost) => {
      this.callers.delete(link);
      const computer = this.computerAt(link);
      if (computer === null) return;
      if (lost) this.loseContact(computer);
      else this.loseGuest(computer, "left");
    };
  }

  private computerAt(link: Link): number | null {
    for (const [computer, own] of this.guests) if (own.link === link) return computer;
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

  private greet(link: Link, { version, code, token }: Extract<GuestMessage, { type: "hello" }>): void {
    const refuse = (reason: RefusalReason) => {
      link.send(writeMessage({ type: "refused", reason }));
      this.hangUp(link);
    };
    const { lobby, phase } = this.state;
    if (version !== PROTOCOL_VERSION) return refuse("version");
    if (code.trim().toUpperCase() !== this.options.code) return refuse("code");
    if (token !== null) {
      const known = [...this.guests].find(([, own]) => own.token === token);
      return known ? this.takeBack(known[0], known[1], link) : refuse("token");
    }
    if (phase !== "lobby") return refuse("playing");
    if (this.guests.size >= MAX_GUESTS || !canAddSeat(lobby, "cpu")) return refuse("full");
    this.callers.delete(link);
    let computer = HOST_COMPUTER + 1;
    while (this.guests.has(computer)) computer++;
    const own = this.options.newToken();
    this.guests.set(computer, { link, token: own });
    link.send(writeMessage({ type: "welcome", computer, token: own }));
    this.change({ notice: null });
    this.setLobby(addSeat(lobby, null, computer));
    if (this.state.absent.length > 0) link.send(writeMessage({ type: "absent", computers: [...this.state.absent] }));
  }

  /** The connection broke. The computer can come back, and until then its seats wait for it. */
  private loseContact(computer: number): void {
    this.guests.get(computer)!.link = null;
    this.play?.setAway(computer);
    if (this.state.phase === "lobby") {
      const { lobby } = this.state;
      const theirs = (seat: number) => computerOf(lobby.setup.seats[seat]!.player) === computer;
      this.setLobby(lobby.seats.reduce((all, { ready }, seat) => (ready && theirs(seat) ? setReady(all, seat, false) : all), lobby));
    }
    this.updateAbsent();
  }

  /** A computer that has shown its token. Its old connection may not have been noticed as lost yet. */
  private takeBack(computer: number, member: Member, link: Link): void {
    const old = member.link;
    if (old) {
      this.loseContact(computer);
      old.close();
    }
    this.callers.delete(link);
    member.link = link;
    const send = (message: HostMessage) => link.send(writeMessage(message));
    send({ type: "welcome", computer, token: member.token });
    const { phase, lobby: { setup, seats }, round, pausedBy, interruption, absent } = this.state;
    const ready = seats.map((seat) => seat.ready);
    if (phase === "lobby" || !this.play) {
      send({ type: "lobby", setup, ready });
      send({ type: "absent", computers: [...absent] });
    } else {
      send({ type: "match", setup, ready, round, series: this.playedSeries!, absent: [...absent], ...pauseFields(pausedBy, interruption) });
      this.play.bringIn(computer);
    }
    this.updateAbsent();
  }

  /** After somebody has gone, come back or been removed. */
  private updateAbsent(): void {
    const absent = [...this.guests].flatMap(([computer, { link }]) => (link ? [] : [computer]));
    if (absent.join() !== this.state.absent.join()) {
      this.change({ absent });
      this.send({ type: "absent", computers: absent });
    }
    this.updatePause();
  }

  /** GDD 5.4. `passed` are the ticks since the last call. */
  private updatePause(passed = 0, pausedBy = this.state.pausedBy): void {
    const { state, play } = this;
    if (state.phase !== "playing" || !play || (passed > 0 && !this.broken)) return;
    const isMissing = absentSeats(state).length > 0;
    if (isMissing) this.broken ??= { since: this.ticks, needsHost: false, left: null };
    const { broken } = this;
    if (broken) {
      if (isMissing && this.ticks - broken.since >= LONG_BREAK_TICKS) broken.needsHost = true;
      if (isMissing || pausedBy !== null) broken.left = null;
      else if (broken.left !== null) broken.left -= passed;
      else if (!broken.needsHost) broken.left = SHORT_COUNTDOWN;
      if (broken.left !== null && broken.left <= 0) this.broken = null;
    }
    const interruption = this.broken && {
      needsHost: this.broken.needsHost,
      countdown: this.broken.left === null ? null : Math.ceil(this.broken.left / FRAMES_PER_SECOND),
    };
    const { interruption: before } = state;
    if (pausedBy === state.pausedBy && interruption?.needsHost === before?.needsHost && interruption?.countdown === before?.countdown) return;
    play.paused = isPaused({ pausedBy, interruption });
    this.change({ pausedBy, interruption });
    this.send({ type: "paused", round: state.round, ...pauseFields(pausedBy, interruption) });
  }

  /** After a long interruption, when everyone is back. */
  private resume(): void {
    if (!this.broken?.needsHost || this.broken.left !== null || absentSeats(this.state).length > 0) return;
    this.broken.left = LONG_COUNTDOWN;
    this.updatePause(0, null);
  }

  /** A guest who is gone for good ends the match, until #35 lets the others go on. */
  private loseGuest(computer: number, what: RoomNotice["what"]): void {
    const { lobby, phase } = this.state;
    const theirs = lobby.setup.seats.flatMap(({ player }, seat) => (computerOf(player) === computer ? [seat] : []));
    const notice = { what, players: theirs.map((seat) => lobby.seats[seat]!.player.name) };
    this.guests.delete(computer);
    this.updateAbsent();
    const without = theirs.reduceRight(removeSeat, lobby);
    if (phase !== "lobby") return this.toLobby(without.setup, notice);
    this.change({ notice });
    this.setLobby(without);
  }

  private send(message: HostMessage): void {
    if (this.guests.size === 0) return;
    const text = writeMessage(message);
    for (const { link } of this.guests.values()) link?.send(text);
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
    this.send(lobby.setup === before.setup ? { type: "ready", ready } : { type: "lobby", setup: lobby.setup, ready });
  }

  /** Nobody is ready there. */
  private toLobby(setup = this.state.lobby.setup, notice: RoomNotice | null = null): void {
    this.play = null;
    this.broken = null;
    const lobby = createLobby(setup);
    this.change({ phase: "lobby", lobby, pausedBy: null, interruption: null, notice });
    this.send({ type: "lobby", setup, ready: lobby.seats.map((seat) => seat.ready) });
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
    const board = boardIn(message);
    if (board === "bad") return false;
    if (phase !== "lobby") return true;
    if (message.type === "addPlayer") {
      this.setLobby(addSeat(lobby, null, computer));
      return true;
    }
    // The host may have removed that player meanwhile.
    const seat = seatOf(lobby.setup, computer, message.player);
    if (seat === null) return true;
    if (message.type === "removePlayer") {
      if (this.playersAt(computer) > 1) this.setLobby(removeSeat(lobby, seat));
    } else if (message.type === "ready") {
      if (!message.ready || message.setup === checksumPlain(lobby.setup)) this.setReady(seat, message.ready);
    } else if (board && lobby.setup.selection === "perPlayer" && (board.gameMode === "fusion") === (lobby.setup.matchType === "fusion")) {
      this.setLobby(chooseBoard(lobby, seat, board));
    }
    return true;
  }

  private setReady(seat: number, ready: boolean): void {
    const { lobby } = this.state;
    if (lobby.seats[seat]!.ready !== ready) this.setLobby(setReady(lobby, seat, ready));
  }

  private playersAt(computer: number): number {
    return this.state.lobby.setup.seats.filter(({ player }) => computerOf(player) === computer).length;
  }

  act(action: RoomAction): void {
    const { phase, lobby, series } = this.state;
    if (action.type === "pause") {
      if (mayPauseOnline(lobby, action.seat)) this.setPaused(action.paused, action.seat);
    } else if (action.type === "resume") {
      this.resume();
    } else if (phase === "lobby") {
      if (action.type === "choose") {
        if (action.seat === "shared" || lobby.seats[action.seat]?.player.kind !== "remote") this.setLobby(chooseBoard(lobby, action.seat, action.board));
      } else if (action.type === "ready") {
        if (lobby.seats[action.seat]?.player.kind === "local") this.setReady(action.seat, action.ready);
      } else if (action.type === "changeSetup") this.setLobby(changeSetup(lobby, action.changes));
      else if (action.type === "addSeat") this.setLobby(addSeat(lobby, action.level));
      else if (action.type === "removeSeat") this.removeSeat(action.seat);
      else if (action.type === "setCpu") {
        if (lobby.seats[action.seat] && lobby.seats[action.seat]!.player.kind !== "remote") this.setLobby(setCpu(lobby, action.seat, action.level));
      } else if (action.type === "startMatch" && canStart(lobby)) this.startMatch();
    } else if (phase === "roundOver") {
      if (action.type === "nextRound") this.startRound(series!);
    } else if (phase === "matchOver") {
      if (action.type === "startMatch") this.startMatch();
      else if (action.type === "openLobby") this.toLobby();
    }
  }

  /** A guest whose last player is removed is out of the room. */
  private removeSeat(seat: number): void {
    const { lobby } = this.state;
    const plan = lobby.setup.seats[seat];
    if (!plan) return;
    const computer = computerOf(plan.player);
    const guest = this.guests.get(computer);
    const isLast = guest !== undefined && this.playersAt(computer) === 1;
    if (isLast) {
      this.guests.delete(computer);
      guest.link?.send(writeMessage({ type: "removed" }));
      guest.link?.close();
    }
    this.setLobby(removeSeat(lobby, seat));
    if (isLast) this.updateAbsent();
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
      players.flatMap((seat, i): [number, CpuPlayer][] => {
        const level = levels[seat] ?? null;
        return level === null ? [] : [[i, createCpu(setup.seats[i]!.board, level, seed, i)]];
      }),
    );
    this.play = new OnlineRound({
      setup, seed, round, owners: players.map((seat) => computerOf(lobby.setup.seats[seat]!.player)), computer: HOST_COMPUTER, guests: [...this.guests.keys()],
      send: (message, to) => this.guests.get(to)?.link?.send(writeMessage(message)),
    });
    this.playedSeries = series;
    this.broken = null;
    for (const computer of this.state.absent) this.play.setAway(computer);
    this.send({ type: "round", round, matchSeed: series.seed, number });
    this.change({ phase: "playing", series, round, pausedBy: null, interruption: null });
    // It waits for those who were lost between the rounds.
    this.updatePause();
  }

  private setPaused(paused: boolean, by: number): void {
    if ((this.state.pausedBy !== null) !== paused) this.updatePause(0, paused ? by : null);
  }

  private checkOver(): void {
    if (this.state.phase !== "playing" || !this.play?.winners) return;
    const series = recordRound(this.state.series!, this.play.result);
    this.broken = null;
    this.change({ phase: series.winners.length > 0 ? "matchOver" : "roundOver", series, pausedBy: null, interruption: null });
  }

  tick(buttons: (seat: number) => number): boolean {
    this.ticks++;
    this.updatePause(1);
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

  views(): BoardView[] {
    return this.play?.views() ?? [];
  }

  takeEvents(): MatchEvent[] {
    return this.play?.takeEvents() ?? [];
  }

  /** Closes the room for everyone. */
  leave(): void {
    for (const link of [...this.callers, ...[...this.guests.values()].map((guest) => guest.link)]) link?.close();
    this.callers.clear();
    this.guests.clear();
    this.play = null;
  }
}

function pauseFields(pausedBy: number | null, interruption: Interruption | null) {
  return { pausedBy, interrupted: interruption !== null, needsHost: interruption?.needsHost ?? false, countdown: interruption?.countdown ?? null };
}

/** The board that a guest asks for, if this message does. "bad" if there is no such board. */
function boardIn(message: GuestMessage): BoardChoice | null | "bad" {
  if (message.type !== "choose" && message.type !== "chooseFusion") return null;
  const board: BoardChoice =
    message.type === "choose" ? { gameMode: message.gameMode, rulePreset: message.rulePreset } : { gameMode: "fusion", games: message.games };
  try {
    boardModule(board);
    return board;
  } catch {
    return "bad";
  }
}
