import type { BoardView } from "../core/boardView";
import { boardModule } from "../core/board";
import type { Cpu } from "../core/cpu/cpuPlayer";
import { createCpus, type CpuThreads } from "../core/cpu/cpuThreads";
import type { MatchEvent } from "../core/events";
import { DEFAULT_HANDLING, type Handling } from "../core/handling";
import {
  addSeat, canAddSeat, canStart, computerOf, cpuLevels, createLobby, matchHandling, HOST_COMPUTER, matchSetupOf, MIN_SEATS, removeSeat, scoringOf, seatOf, setReady, type BoardChoice, type Lobby, type LobbySetup,
  type PlayerChoice,
} from "../core/room/lobby";
import { createSeries, currentRound, dropPlayers, recordRound, together, type MatchSeries } from "../core/room/series";
import { readSwapChoice } from "../core/room/swapChoice";
import { FRAMES_PER_SECOND } from "../core/match";
import type { RoundStats } from "../core/roundStats";
import type { TargetingChoice, TargetingFrame } from "../core/targeting";
import type { Link } from "./link";
import { applyLobbyAction, isLobbyAction, type LobbyAction } from "./lobbyActions";
import { OnlineRound } from "./onlineRound";
import { RecordingShelf } from "./recordings";
import { MAX_GUESTS, PROTOCOL_VERSION, readGuestMessage, writeMessage, type GuestMessage, type HostMessage, type RefusalReason } from "./protocol";
import { absentSeats, isPaused, mayPauseOnline, resultOf, type Interruption, type OnlineRoom, type PlayedMatch, type RoomAction, type RoomNotice, type RoomState } from "./room";

export interface HostRoomOptions {
  setup: LobbySetup;
  /** What a guest must know to come in. */
  code: string;
  randomSeed(): number;
  /** A new secret that nobody can guess, up to 64 characters long. */
  newToken(): string;
  onState(state: RoomState): void;
  /** A match is over. */
  onReplay?(match: PlayedMatch): void;
  /** Asked at the start of every round with CPUs. Without it they think in the simulation. Play is the same either way. */
  cpuThreads?(): CpuThreads;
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
  /** Joined to play while a match was on, so it gets a seat when that is over. */
  wantsSeat: boolean;
}

/** The room itself. It decides everything that all computers must agree on. */
export class HostRoom implements OnlineRoom {
  state: RoomState;
  /** By the number of their computer. */
  private readonly guests = new Map<number, Member>();
  /** Connected, but not in the room yet. */
  private readonly callers = new Set<Link>();
  /** Computers that are no longer in the room, but may still fetch the recordings of a finished match. */
  private readonly leavers = new Set<Link>();
  private closed = false;
  /** The guest whose request is being handled and not answered yet. */
  private asking: number | null = null;
  private play: OnlineRound | null = null;
  /** How the match stood when that round began. Whoever comes in later starts from it. */
  private playedSeries: MatchSeries | null = null;
  private readonly recordings = new RecordingShelf();
  /** By seat of the round. */
  private cpus = new Map<number, Cpu>();
  /** What each computer said of its people, by their number there. */
  private readonly handling = new Map<number, readonly Handling[]>();
  /** Counts on through pauses. */
  private ticks = 0;
  /** What `state.interruption` is made from. `left` are the ticks of its countdown. */
  private broken: { since: number; needsHost: boolean; left: number | null } | null = null;

  constructor(private readonly options: HostRoomOptions) {
    const { setup } = options;
    // Nobody else is here yet.
    const seats = setup.seats.filter(({ player }) => computerOf(player) === HOST_COMPUTER);
    this.state = {
      computer: HOST_COMPUTER, phase: "lobby", lobby: createLobby({ ...setup, seats }), series: null, handling: [], round: 0, pausedBy: null,
      interruption: null, absent: [], outOfMatch: [], cutOff: false, watching: 0, waitingForSeat: 0, notice: null, answered: 0,
    };
  }

  /** Somebody connected. They are in once their first message has the right version and code. */
  accept(link: Link): void {
    if (this.closed) return link.close();
    this.callers.add(link);
    link.onMessage = (text) => this.receive(link, readGuestMessage(text));
    link.onClose = (lost) => {
      this.callers.delete(link);
      this.leavers.delete(link);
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
      if (message?.type === "leaving") {
        this.leavers.add(link);
        return this.loseGuest(computer, "left");
      }
      if (message && this.receiveFromGuest(computer, message)) return;
      link.close();
      this.loseGuest(computer, "broke");
    } else if (this.callers.has(link)) {
      if (message?.type === "hello") this.greet(link, message);
      else this.hangUp(link);
    } else if (this.leavers.has(link)) {
      // Anything else was on its way before the guest heard that the room is closed.
      if (message?.type === "wantRecording") this.sendRecording(link, message);
      else if (!message) link.close();
    }
  }

  private sendRecording(link: Link, { round, part }: Extract<GuestMessage, { type: "wantRecording" }>): void {
    link.send(writeMessage(this.recordings.part(round, part)));
  }

  private hangUp(caller: Link): void {
    this.callers.delete(caller);
    caller.close();
  }

  private greet(link: Link, { version, code, token, watches }: Extract<GuestMessage, { type: "hello" }>): void {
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
    if (phase === "lobby" && !watches && !canAddSeat(lobby, "cpu")) return refuse("full");
    const computer = this.freeComputer();
    if (computer === null) return refuse("full");
    this.callers.delete(link);
    const member = { link, token: this.options.newToken(), wantsSeat: !watches };
    this.guests.set(computer, member);
    this.handling.delete(computer);
    this.change({ notice: null });
    this.bringIn(computer, member, link);
  }

  /** The number for a newcomer. Null if the room is full, even without the spectators who were lost. */
  private freeComputer(): number | null {
    if (this.guests.size >= MAX_GUESTS) {
      const lost = [...this.guests].find(([computer, { link }]) => !link && !this.hasSeat(computer));
      if (!lost) return null;
      this.guests.delete(lost[0]);
    }
    // A seat can outlast the computer it belongs to.
    for (let computer = HOST_COMPUTER + 1; computer <= MAX_GUESTS; computer++) if (!this.guests.has(computer) && !this.hasSeat(computer)) return computer;
    return null;
  }

  private hasSeat(computer: number, { setup } = this.state.lobby): boolean {
    return setup.seats.some(({ player }) => computerOf(player) === computer);
  }

  /** Those who joined during a match to play get a seat, as long as there are any. */
  private seatWaiting(lobby: Lobby): Lobby {
    let all = lobby;
    for (const [computer, member] of this.guests) {
      if (!member.wantsSeat || !member.link) continue;
      member.wantsSeat = false;
      all = addSeat(all, null, computer);
    }
    return all;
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
    if (this.state.phase === "playing" && this.state.lobby.setup.eliminateAbsent) this.eliminate(this.seatsOf(computer));
    this.updateAbsent();
  }

  /** The lobby's seats of a guest's computer. */
  private seatsOf(computer: number): number[] {
    return this.state.lobby.setup.seats.flatMap(({ player }, seat) => (computerOf(player) === computer ? [seat] : []));
  }

  /** GDD 5.4, during a round: these players, whose computers are gone, fall together. Seats are the lobby's. */
  private eliminate(seats: readonly number[], afterOthers = false): void {
    const { players } = currentRound(this.state.series!);
    this.play!.eliminate(seats.flatMap((seat) => (players.includes(seat) ? [players.indexOf(seat)] : [])), afterOthers);
    this.checkOver();
    // Nobody else has to end their pause.
    if (this.state.pausedBy !== null && seats.includes(this.state.pausedBy)) this.updatePause(0, null);
  }

  /** Takes players of one computer, which is gone, out of the match for good. They keep their points. */
  private drop(seats: readonly number[], afterOthers = false): void {
    const { phase, series, round } = this.state;
    if (phase !== "playing" && phase !== "roundOver") return;
    const outOfMatch = together(this.state.outOfMatch, seats);
    this.change({ outOfMatch, ...(phase === "roundOver" ? resultOf(dropPlayers(series!, outOfMatch)) : {}) });
    this.send({ type: "outOfMatch", round, seats: outOfMatch });
    if (phase === "playing") this.eliminate(seats, afterOthers);
    this.updatePause();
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
    this.bringIn(computer, member, link);
  }

  /** Tells a computer that is new or back how the room stands. From here on it hears what the others hear. */
  private bringIn(computer: number, member: Member, link: Link): void {
    const send = (message: HostMessage) => link.send(writeMessage(message));
    send({ type: "welcome", computer, token: member.token });
    const { phase, lobby: { setup, seats }, round, pausedBy, interruption, absent, outOfMatch } = this.state;
    const ready = seats.map((seat) => seat.ready);
    if (phase === "lobby" || !this.play) {
      send({ type: "lobby", setup, ready, answered: false });
      send({ type: "absent", computers: [...absent] });
    } else {
      send({ type: "match", setup, ready, round, series: this.playedSeries!, handling: [...this.state.handling], absent: [...absent], outOfMatch: [...outOfMatch], ...pauseFields(pausedBy, interruption) });
      this.play.bringIn(computer);
    }
    if (phase === "lobby") this.setLobby(this.seatWaiting(this.state.lobby));
    this.updateAbsent();
  }

  /** After somebody has come, gone, been removed, or taken or given up a seat. Spectators are missed by nobody. */
  private updateAbsent(): void {
    const present = [...this.guests].filter(([, { link }]) => link);
    const watching = present.filter(([computer]) => !this.hasSeat(computer)).length;
    const waitingForSeat = present.filter(([, { wantsSeat }]) => wantsSeat).length;
    if (watching !== this.state.watching || waitingForSeat !== this.state.waitingForSeat) this.change({ watching, waitingForSeat });
    const absent = [...this.guests].flatMap(([computer, { link }]) => (link || !this.hasSeat(computer) ? [] : [computer]));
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
    const isMissing = !state.lobby.setup.eliminateAbsent && absentSeats(state).length > 0;
    // With nobody left to play against, there is nothing to get ready for.
    if (!isMissing && play.isDecided) this.broken = null;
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

  /** A guest who is gone for good. The others go on without a pause (GDD 5.4). */
  private loseGuest(computer: number, what: RoomNotice["what"]): void {
    const { lobby, phase } = this.state;
    const theirs = this.seatsOf(computer);
    const notice = { what, players: theirs.map((seat) => lobby.seats[seat]!.player.name) };
    this.guests.delete(computer);
    this.play?.setAway(computer);
    if (theirs.length === 0) return this.updateAbsent();
    this.change({ notice });
    if (phase === "lobby") this.setLobby(theirs.reduceRight(removeSeat, lobby));
    else this.drop(theirs);
    this.updateAbsent();
  }

  private send(message: HostMessage): void {
    if (this.guests.size === 0) return;
    const text = writeMessage(message);
    for (const [computer, { link }] of this.guests) {
      const isAnswer = computer === this.asking && "answered" in message;
      if (isAnswer) this.asking = null;
      link?.send(isAnswer ? writeMessage({ ...message, answered: true }) : text);
    }
  }

  private change(changes: Partial<RoomState>): void {
    const isOver = this.state.phase === "matchOver";
    this.state = { ...this.state, ...changes };
    this.options.onState(this.state);
    const { phase, lobby, series } = this.state;
    if (phase === "matchOver" && !isOver) this.options.onReplay?.({ lobby, series: series!, rounds: this.recordings.latestMatch });
  }

  /** Tells the guests, too. A full lobby's setup is long, so it is sent only when it has changed. */
  private setLobby(lobby: Lobby): void {
    const before = this.state.lobby;
    if (lobby === before) return;
    this.change({ lobby });
    const ready = lobby.seats.map((seat) => seat.ready);
    this.send(lobby.setup === before.setup ? { type: "ready", ready, answered: false } : { type: "lobby", setup: lobby.setup, ready, answered: false });
  }

  /** The lobby after a match. Whoever left has no seat in it, nor does anyone who was kicked and isn't back. */
  private staying(): Lobby {
    const { lobby, absent, outOfMatch } = this.state;
    const isGone = (seat: number) => {
      const computer = computerOf(lobby.setup.seats[seat]!.player);
      return computer !== HOST_COMPUTER && (!this.guests.has(computer) || (absent.includes(computer) && outOfMatch.includes(seat)));
    };
    return lobby.seats.reduceRight((all, _, seat) => (isGone(seat) ? removeSeat(all, seat) : all), lobby);
  }

  /** Nobody is ready there. */
  private toLobby(): void {
    this.play = null;
    this.broken = null;
    const { notice } = this.state;
    const staying = this.staying();
    this.dismiss(staying);
    const lobby = this.seatWaiting(createLobby(staying.setup));
    this.change({ phase: "lobby", lobby, pausedBy: null, interruption: null, outOfMatch: [], notice });
    this.send({ type: "lobby", setup: lobby.setup, ready: lobby.seats.map((seat) => seat.ready), answered: false });
    this.updateAbsent();
  }

  /** False for a message that no working guest sends. One that merely came too late is ignored. */
  private receiveFromGuest(computer: number, message: GuestMessage): boolean {
    const { phase, lobby, round } = this.state;
    if (message.type === "hello") return false;
    if (message.type === "handling") {
      this.handling.set(computer, message.handling);
      return true;
    }
    if (message.type === "wantRecording") {
      this.sendRecording(this.guests.get(computer)!.link!, message);
      return true;
    }
    if (message.type === "play" || message.type === "outOfStep") {
      if (message.round !== round) return message.round < round;
      if (!this.play) return true;
      if (!this.play.receive(message, computer)) return false;
      this.checkOver();
      return true;
    }
    if (message.type === "pause") {
      const seat = seatOf(lobby.setup, computer, message.player);
      if (seat !== null && mayPauseOnline(this.state, seat)) this.setPaused(message.paused, seat);
      return true;
    }
    const action = lobbyActionOf(message, computer);
    if (!action) return false;
    this.asking = computer;
    if (phase === "lobby") {
      this.setLobby(applyLobbyAction(lobby, action, computer));
      this.updateAbsent();
    }
    if (this.asking !== null) this.guests.get(computer)?.link?.send(writeMessage({ type: "unchanged" }));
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
      if (mayPauseOnline(this.state, action.seat)) this.setPaused(action.paused, action.seat);
    } else if (action.type === "resume") {
      this.resume();
    } else if (action.type === "kick") {
      if (absentSeats(this.state).includes(action.seat)) this.drop([action.seat], true);
    } else if (phase === "lobby") {
      if (action.type === "startMatch") {
        if (canStart(lobby)) this.startMatch();
      } else if (isLobbyAction(action)) {
        const after = applyLobbyAction(lobby, action, HOST_COMPUTER);
        this.dismiss(after);
        this.setLobby(after);
        this.updateAbsent();
      }
    } else if (phase === "roundOver") {
      if (action.type === "nextRound") this.startRound(series!);
    } else if (phase === "matchOver") {
      // Whoever joined during the match plays the next one (GDD 5.1), and nobody plays without having been ready.
      if (action.type === "openLobby" || (action.type === "startMatch" && this.state.waitingForSeat > 0)) this.toLobby();
      else if (action.type === "startMatch") this.rematch();
    }
  }

  /** A guest whose last player the host has removed is out of the room. Spectators stay. */
  private dismiss(after: Lobby): void {
    for (const [computer, { link }] of this.guests) {
      if (!this.hasSeat(computer) || this.hasSeat(computer, after)) continue;
      this.guests.delete(computer);
      link?.send(writeMessage({ type: "removed" }));
      link?.close();
    }
  }

  /** With everyone who still has a seat. If that is only one player, the lobby opens. */
  private rematch(): void {
    if (this.staying() !== this.state.lobby) this.toLobby();
    if (this.state.lobby.seats.length >= MIN_SEATS) this.startMatch();
  }

  private startMatch(): void {
    const { lobby } = this.state;
    this.recordings.startMatch();
    this.state = { ...this.state, handling: matchHandling(lobby, (computer, localPlayer) => this.handling.get(computer)?.[localPlayer] ?? DEFAULT_HANDLING) };
    this.startRound(createSeries(lobby.seats.length, scoringOf(lobby.setup), this.options.randomSeed()));
  }

  private startRound(series: MatchSeries): void {
    const { lobby, handling } = this.state;
    const { number, seed, players } = currentRound(series);
    const round = this.state.round + 1;
    const setup = matchSetupOf(lobby, players, handling);
    const everyLevel = cpuLevels(lobby.setup);
    const levels = players.map((seat) => everyLevel[seat] ?? null);
    const threads = levels.some((level) => level !== null) ? this.options.cpuThreads?.() : undefined;
    this.cpus = new Map(createCpus(setup, levels, seed, { match: { matchSeed: series.seed, players }, ...(threads && { threads }) }).flatMap((cpu, seat): [number, Cpu][] => (cpu ? [[seat, cpu]] : [])));
    this.play = new OnlineRound({
      setup, seed, round, owners: players.map((seat) => computerOf(lobby.setup.seats[seat]!.player)), computer: HOST_COMPUTER, guests: [...this.guests.keys()],
      send: (message, to) => this.guests.get(to)?.link?.send(writeMessage(message)),
    });
    this.playedSeries = series;
    this.broken = null;
    for (const [computer, { link }] of this.guests) if (!link) this.play.setAway(computer);
    this.send({ type: "round", round, matchSeed: series.seed, number, handling: [...handling] });
    this.change({ phase: "playing", series, round, outOfMatch: series.outOfMatch, pausedBy: null, interruption: null, notice: null });
    if (lobby.setup.eliminateAbsent) return this.eliminate(absentSeats(this.state));
    // It waits for those who were lost between the rounds.
    this.updatePause();
  }

  private setPaused(paused: boolean, by: number): void {
    if ((this.state.pausedBy !== null) !== paused) this.updatePause(0, paused ? by : null);
  }

  private checkOver(): void {
    if (this.state.phase !== "playing" || !this.play?.winners) return;
    this.broken = null;
    this.recordings.add(this.state.round, this.play.recording!);
    this.change({ ...resultOf(recordRound(this.state.series!, this.play.result, this.state.outOfMatch)), pausedBy: null, interruption: null });
  }

  setHandling(handling: readonly Handling[]): void {
    this.handling.set(HOST_COMPUTER, handling);
  }

  tick(buttons: (seat: number) => number): boolean {
    this.ticks++;
    this.updatePause(1);
    const { play, cpus } = this;
    if (!play) return false;
    const played = play.tick((seat) => cpus.get(seat)?.buttons(play.view(seat, false)) ?? buttons(seat));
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

  get targeting(): TargetingFrame | null {
    return this.play?.targetingFor((seat) => !this.cpus.has(seat)) ?? null;
  }

  stats(): (RoundStats | null)[] {
    return this.play?.statsFor((seat) => !this.cpus.has(seat)) ?? [];
  }

  views(withOthers?: (seat: number) => boolean): BoardView[] {
    return this.play?.views(withOthers) ?? [];
  }

  takeEvents(): MatchEvent[] {
    return this.play?.takeEvents() ?? [];
  }

  /** Closes the room for everyone. Guests hang up themselves, once they have the recordings that they still want. */
  leave(): void {
    this.closed = true;
    for (const caller of this.callers) caller.close();
    this.callers.clear();
    for (const { link } of this.guests.values()) {
      if (!link) continue;
      this.leavers.add(link);
      link.send(writeMessage({ type: "closing" }));
    }
    this.guests.clear();
    this.play = null;
  }
}

function pauseFields(pausedBy: number | null, interruption: Interruption | null) {
  return { pausedBy, interrupted: interruption !== null, needsHost: interruption?.needsHost ?? false, countdown: interruption?.countdown ?? null };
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
