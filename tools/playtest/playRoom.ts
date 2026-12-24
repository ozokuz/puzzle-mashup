import type { GameBoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";
import { FRAMES_PER_SECOND, type SeatSetup } from "../../src/core/match";
import { checksumPlain } from "../../src/core/plainData";
import { createStream, mixSeed, nextInt, type RandomStream } from "../../src/core/random";
import { DEFAULT_LOBBY_SETUP, HOST_COMPUTER, type BoardChoices, type LobbySetup } from "../../src/core/room/lobby";
import { currentRound } from "../../src/core/room/series";
import { GuestRoom } from "../../src/net/guestRoom";
import { HostRoom } from "../../src/net/hostRoom";
import type { OnlineRound } from "../../src/net/onlineRound";
import { absentSeats, NO_SEAT, type RoomState } from "../../src/net/room";
import { createSimulatedLink, type LinkQuality, type SimulatedLink } from "../../src/net/simulatedLink";
import { anyChoice } from "./caseRound";
import type { FrameCheck } from "./invariants";
import type { MatchRound, PlayedMatch } from "./playMatch";
import { createPlayer, type Player } from "./players";
import type { PlaytestCase, RoundOutcome, RoundResult } from "./playRound";
import type { Recording } from "./recording";
import { ScoringRules } from "./scoringRules";
import { countEvent, type Counters } from "./stats";

/** What can happen to a guest during a round. Where a loss eliminates, the last ones may find nobody left. */
export const TROUBLES = [
  /** Nothing arrives for less than the 2 seconds that count as a loss. */
  "silence",
  /** Somebody at a guest's computer pauses for a moment. */
  "pause",
  /** Somebody joins to watch, and loses the connection for a while. */
  "spectator",
  /** Somebody joins to play, and has to wait for the next match. */
  "late player",
  /** The connection breaks and is back within 5 seconds. */
  "short break",
  /** Nothing arrives for so long that the connection counts as lost. Back within 5 seconds of that. */
  "pulled cable",
  /** Back only after 5 seconds, so the host has to resume. */
  "long break",
  /** Lost, and kicked by the host. Most come back later and watch. */
  "kick",
  /** Leaves on purpose. */
  "leave",
] as const;
export type Trouble = (typeof TROUBLES)[number];

/**
 * Who sits where, and what goes wrong. The case's seats are first the people at the host's computer, then its CPUs, then
 * each guest's people. All of them are played by the case's players, a person's on their own computer.
 */
export interface RoomPlan {
  /** 0 is a host without a seat. */
  hostPeople: number;
  guests: { people: number; link: LinkQuality }[];
  /** GDD 5.4: a lost connection eliminates instead of pausing. */
  eliminateAbsent?: boolean;
  /** Things that happen in each round, one after another at random moments and to random guests. */
  trouble: Trouble[];
}

/** Everything needed to play an online match again. What goes wrong, and when, follows from the seed. */
export interface RoomRecording extends Recording {
  test: PlaytestCase;
  /** Per computer instead of per frame: the buttons of its people in the order in which they were asked. */
  buttons: number[][];
}

/** What a guest's connection carried while a round was on, in bytes per second with headers. */
export interface Traffic {
  /** To a guest, on average and in the worst second of any. */
  down: number;
  worstDown: number;
  /** From a guest while its people played. */
  up: number;
  /** From the host to all of its guests together. */
  host: number;
}

/** What WebSocket, TCP and IPv4 add to a message that has a packet of its own. */
const HEADERS = 44;
/** Everything on its way has arrived after this, over the poorest link too. */
const DRAIN_TICKS = 120;
/** For everyone to agree after that. */
const SETTLE_TICKS = 1200;
const CODE = "ABCD";
const seconds = (count: number) => Math.round(count * FRAMES_PER_SECOND);

const choicesFor = ({ board, otherBoards = [] }: SeatSetup): BoardChoices =>
  otherBoards.length > 0
    ? { ...DEFAULT_LOBBY_SETUP.shared, swap: { boards: [board as GameBoardSetup, ...otherBoards].map(({ gameMode, rulePreset }) => ({ gameMode, rulePreset })) } }
    : board.gameMode === "fusion"
      ? { ...DEFAULT_LOBBY_SETUP.shared, fusion: { gameMode: "fusion", games: board.games } }
      : { ...DEFAULT_LOBBY_SETUP.shared, versus: { gameMode: board.gameMode, rulePreset: board.rulePreset } };

/** Somebody's computer in the room, with the frames of its own boards as they are checked. */
class Computer {
  round: OnlineRound | null = null;
  players = new Map<number, Player>();
  private readonly seen = new Map<number, { frame: number; view: BoardView }>();
  private readonly events = new Map<number, MatchEvent[]>();
  /** The events of each board's last frame, for its player. */
  readonly last = new Map<number, MatchEvent[]>();

  constructor(readonly room: HostRoom | GuestRoom) {}

  get play(): OnlineRound | null {
    return (this.room as HostRoom)["play"];
  }

  /** Whether it is in the room and knows everything that the host does, once that has arrived. */
  get isIn(): boolean {
    return this.room instanceof HostRoom || (this.room.state !== null && !this.room.state.cutOff && !this.room["ended"] && !this.room["entering"]);
  }

  /** For whatever plays `seats` here. */
  enterRound(seats: readonly number[], createFor: (seat: number) => Player | null): void {
    this.round = this.play;
    this.players = new Map();
    this.seen.clear();
    this.last.clear();
    for (const seat of seats) {
      const player = createFor(seat);
      if (player) this.players.set(seat, player);
      this.seen.set(seat, { frame: this.play!.framesPlayed(seat), view: this.play!.view(seat) });
      this.last.set(seat, []);
    }
  }

  view(seat: number): BoardView {
    return this.seen.get(seat)!.view;
  }

  /** Looks at what has been played here since the last time. At most one frame of each own board, or the check would miss some. */
  settle(check: FrameCheck, onEvent: (event: MatchEvent) => void): void {
    const { round } = this;
    if (!round) return;
    this.events.clear();
    for (const event of round.takeEvents()) {
      onEvent(event);
      if ("seat" in event && this.seen.has(event.seat)) this.events.set(event.seat, [...(this.events.get(event.seat) ?? []), event]);
    }
    for (const [seat, { frame, view }] of this.seen) {
      const now = round.framesPlayed(seat);
      if (now === frame) continue;
      if (!view.alive) {
        this.seen.set(seat, { frame: now, view });
        continue;
      }
      const after = round.view(seat);
      const own = this.events.get(seat) ?? [];
      // An eliminated player may skip frames up to the one on which they fall.
      if (now === frame + 1) check(view, after, own);
      this.last.set(seat, own);
      this.seen.set(seat, { frame: now, view: after });
    }
  }
}

class Guest extends Computer {
  declare readonly room: GuestRoom;
  link!: SimulatedLink;
  isGone = false;
  bytes = { down: 0, up: 0 };
  second = 0;
  worst = 0;
  /** Seconds in which it was in a round, and in which its people still played. */
  heard = 0;
  played = 0;
}

/** `isReturn`: it ends the loss of a connection. */
type Step = [tick: number, act: () => void, isReturn?: boolean];

/** One match in an online room, from the empty lobby to the lobby after the match. */
class RoomMatch {
  readonly rounds: MatchRound[] = [];
  readonly seats: Counters[];
  readonly trouble: Counters = {};
  readonly masks: number[][] = [];
  /** Changes if anything about the match does: every round's end, boards and positions. */
  readonly transcript: number[] = [];
  /** The host's frame in the round that is on. */
  frames = 0;
  traffic: Traffic = { down: 0, worstDown: 0, up: 0, host: 0 };

  private readonly host: Computer & { readonly room: HostRoom };
  private readonly guests: Guest[] = [];
  private links: SimulatedLink[] = [];
  private readonly random: RandomStream;
  private readonly rules: ScoringRules;
  private ticks = 0;
  private steps: Step[] = [];
  private made = 0;
  private readonly asked: number[] = [];

  constructor(
    private readonly test: PlaytestCase, private readonly plan: RoomPlan, private readonly seed: number,
    private readonly frameLimit: number, private readonly check: FrameCheck, private readonly replayed: readonly (readonly number[])[] | null,
  ) {
    const { match, players, scoring } = test;
    this.random = createStream(mixSeed(seed, 0x4001));
    this.seats = players.map(() => ({}));
    this.rules = new ScoringRules(scoring!, players.length);
    const atHost = players.length - plan.guests.reduce((sum, { people }) => sum + people, 0);
    const setup: LobbySetup = {
      ...DEFAULT_LOBBY_SETUP, matchType: match.matchType, scoring: scoring!, eliminateAbsent: plan.eliminateAbsent ?? false,
      ...(match.swapFrames === undefined ? {} : { swapSeconds: match.swapFrames / FRAMES_PER_SECOND }),
      seats: players.slice(0, atHost).map((spec, seat) => {
        const choices = choicesFor(match.seats[seat]!);
        if (seat < plan.hostPeople) return { choices, player: { kind: "person", computer: HOST_COMPUTER, localPlayer: seat } };
        if (spec.kind !== "cpu") throw new Error(`${test.name}: only CPUs can take the host's other seats`);
        return { choices, player: { kind: "cpu", level: spec.level } };
      }),
    };
    this.host = new Computer(new HostRoom({
      setup, code: CODE, randomSeed: () => mixSeed(seed, 0x4002, this.made++), newToken: () => `token ${this.made++}`, onState: () => {},
    })) as Computer & { readonly room: HostRoom };
  }

  private get state(): RoomState {
    return this.host.room.state;
  }

  private get computers(): Computer[] {
    return [this.host, ...this.guests.filter(({ isGone }) => !isGone)];
  }

  private wait(ticks: number): void {
    for (let i = 0; i < ticks; i++) this.tick();
  }

  private connect(guest: Guest | null, quality: LinkQuality): SimulatedLink {
    const link = createSimulatedLink(quality, mixSeed(this.seed, 0x4003, this.made++));
    this.links.push(link);
    const [host, theirs] = link.ends;
    // Both ways are counted where they are sent.
    for (const [end, way] of [[host, "down"], [theirs, "up"]] as const) {
      const { send } = end;
      end.send = (text) => {
        const own = guest ?? this.guests.find((other) => other.link === link);
        if (own && this.state.phase === "playing") {
          own.bytes[way] += text.length + HEADERS;
          if (way === "down") own.second += text.length + HEADERS;
        }
        send(text);
      };
    }
    this.host.room.accept(host);
    return link;
  }

  private join(quality: LinkQuality, watches: boolean): Guest {
    const link = this.connect(null, quality);
    const guest = new Guest(new GuestRoom({
      link: link.ends[1], code: CODE, watches, onState: () => {},
      onEnd: (reason) => {
        // The host's lobby puts out those who were kicked and are away. Nothing else may end it.
        guest.isGone = true;
        if (reason !== "token" && reason !== "removed") throw new Error(`A guest was put out: ${reason}`);
      },
      onCutOff: () => {},
    })) as Guest;
    guest.link = link;
    this.guests.push(guest);
    return guest;
  }

  private back(guest: Guest, quality: LinkQuality): void {
    if (guest.isGone || !guest.room.state?.cutOff) return;
    guest.link = this.connect(guest, quality);
    guest.room.reconnect(guest.link.ends[1]);
  }

  /** The lobby: guests come, choose their boards and get ready. */
  private gather(): void {
    const { match } = this.test;
    let seat = this.state.lobby.seats.length;
    const { host } = this;
    for (const { people, link } of this.plan.guests) {
      const guest = this.join(link, false);
      this.wait(DRAIN_TICKS);
      for (let i = 1; i < people; i++) guest.room.act({ type: "addSeat", level: null });
      this.wait(DRAIN_TICKS);
      for (let i = 0; i < people; i++, seat++) {
        guest.room.act({ type: "choose", seat, board: choicesFor(match.seats[seat]!)[match.matchType] });
      }
      this.wait(DRAIN_TICKS);
    }
    for (const { room } of this.computers) {
      room.state!.lobby.seats.forEach(({ player }, own) => {
        if (player.kind === "local") room.act({ type: "ready", seat: own, ready: true });
      });
    }
    this.wait(DRAIN_TICKS);
    this.agree();
    host.room.act({ type: "startMatch" });
    if (this.state.phase !== "playing") throw new Error("The match didn't start");
  }

  play(): void {
    this.gather();
    for (let number = 1; ; number++) {
      this.playRound();
      this.rounds.push({ frames: this.frames, finish: this.state.series!.rounds.at(-1)!.finish, isTiebreak: this.state.series!.rounds.at(-1)!.isTiebreak });
      this.agree();
      const { series } = this.state;
      this.rules.drop(series!.outOfMatch, series!.rounds.at(-1)!.finish);
      this.rules.check(series!);
      this.transcript.push(checksumPlain(series));
      if (this.state.phase === "matchOver") break;
      this.host.room.act({ type: "nextRound" });
    }
    if (!this.rules.isOver) throw new Error("The match is over too early");
    this.afterwards();
    const guests = this.guests.filter(({ heard }) => heard > 0);
    const sum = (of: (guest: Guest) => number) => guests.reduce((all, guest) => all + of(guest), 0);
    const time = this.rounds.reduce((all, { frames }) => all + frames, 0) / FRAMES_PER_SECOND;
    this.traffic = {
      down: sum(({ bytes }) => bytes.down) / Math.max(1, sum(({ heard }) => heard)), worstDown: Math.max(0, ...guests.map(({ worst }) => worst)),
      up: sum(({ bytes }) => bytes.up) / Math.max(1, sum(({ played }) => played)), host: sum(({ bytes }) => bytes.down) / time,
    };
  }

  /** Everyone in the room gets a seat again who wants one, and those who came late get theirs. */
  private afterwards(): void {
    const waiting = this.guests.filter(({ room, isGone }) => !isGone && !room.state?.cutOff && room.state?.waitingForSeat);
    this.host.room.act({ type: "openLobby" });
    this.wait(DRAIN_TICKS);
    this.agree();
    for (const { room } of waiting) {
      if (!room.state!.lobby.seats.some(({ player }) => player.kind === "local")) throw new Error("Somebody who came late got no seat after the match");
    }
  }

  private playRound(): void {
    const { host, test, plan } = this;
    const { lobby } = this.state;
    // As it was when the round began: one whose players are all away is already over.
    const { players, seed } = currentRound(host.room["playedSeries"]!);
    if (players.join() !== this.rules.players.join()) throw new Error(`Players ${players.join()} are in the round, not ${this.rules.players.join()}`);
    /** The round's seats that a computer's people have. */
    const seatsAt = (computer: number) => players.flatMap((seat, i) => {
      const { player } = lobby.setup.seats[seat]!;
      return player.kind === "person" ? (player.computer === computer ? [i] : []) : computer === HOST_COMPUTER ? [i] : [];
    });
    const enter = (computer: Computer) => computer.enterRound(seatsAt(computer.room.state!.computer), (i) => {
      const seat = players[i]!;
      // The room has its own CPUs.
      return lobby.setup.seats[seat]!.player.kind === "cpu" ? null : createPlayer(test.players[seat]!, test.match.seats[seat]!, seed, i);
    });
    const round = this.state.round;
    // A round that waits for lost players never goes on without them, so those who were still to come back do.
    const returns = plan.eliminateAbsent ? [] : this.steps.filter(([, , isReturn]) => isReturn);
    this.steps = [...(absentSeats(this.state).length > 0 ? returns : []), ...this.planTrouble(plan.trouble)];
    this.frames = 0;
    const start = this.ticks;
    enter(host);
    while (this.state.phase === "playing") {
      for (const guest of this.guests) if (guest.round !== guest.play && guest.isIn && guest.room.state!.round === round) enter(guest);
      this.tick((event) => {
        if ("seat" in event) countEvent(this.seats[players[event.seat]!]!, event);
      });
      this.frames = host.play!.frame;
      if (this.frames >= this.frameLimit) throw new OverLimit(`Round ${this.rounds.length + 1} is still going after ${this.frameLimit} frames`);
      if (this.ticks - start > 2 * this.frameLimit) throw new Error(`Round ${this.rounds.length + 1} stands still at frame ${this.frames}`);
      this.steer();
    }
    const { finish } = this.state.series!.rounds.at(-1)!;
    this.rules.record(finish, this.state.series!.outOfMatch);
    this.rules.check(this.state.series!);
    this.wait(DRAIN_TICKS);
  }

  /** What the host does about a long break, and what was planned for this tick. */
  private steer(): void {
    const { host } = this;
    if (this.state.interruption?.needsHost && this.state.interruption.countdown === null && absentSeats(this.state).length === 0) host.room.act({ type: "resume" });
    while (this.steps[0] && this.steps[0][0] <= this.ticks) this.steps.shift()![1]();
  }

  private after(ticks: number, act: () => void, isReturn = false): void {
    this.steps.push([this.ticks + ticks, act, isReturn]);
    this.steps.sort(([a], [b]) => a - b);
  }

  private planTrouble(kinds: readonly Trouble[]): Step[] {
    return kinds.map((kind, i): Step => [this.ticks + seconds(4) + nextInt(this.random, seconds(12)) + i * seconds(14), () => this.cause(kind)]);
  }

  private cause(kind: Trouble): void {
    const { random, plan } = this;
    const between = (from: number, to: number) => seconds(from) + nextInt(random, seconds(to - from));
    const anyLink = () => plan.guests[nextInt(random, plan.guests.length)]!.link;
    if (kind === "spectator" || kind === "late player") {
      const guest = this.join(anyLink(), kind === "spectator");
      this.trouble[kind] = (this.trouble[kind] ?? 0) + 1;
      if (kind === "late player") return;
      this.after(between(3, 6), () => guest.link.cut());
      this.after(between(7, 9), () => this.back(guest, anyLink()));
      return;
    }
    // Only those with a player in the match, and nobody who is in trouble already.
    const { lobby, outOfMatch, phase } = this.state;
    const seatsOf = (guest: Guest) => lobby.setup.seats.flatMap(({ player }, seat) => (player.kind === "person" && player.computer === guest.room.state?.computer && !outOfMatch.includes(seat) ? [seat] : []));
    const candidates = this.guests.filter((guest) => guest.isIn && !guest.isGone && seatsOf(guest).length > 0 && phase === "playing");
    if (candidates.length === 0) return;
    const guest = candidates[nextInt(random, candidates.length)]!;
    this.trouble[kind] = (this.trouble[kind] ?? 0) + 1;
    const link = plan.guests[this.guests.indexOf(guest)]?.link ?? anyLink();
    const back = () => this.back(guest, link);
    if (kind === "pause") {
      const seat = seatsOf(guest)[0]!;
      guest.room.act({ type: "pause", seat, paused: true });
      this.after(between(1, 4), () => guest.room.act({ type: "pause", seat, paused: false }));
    } else if (kind === "silence") {
      guest.link.silence(true);
      this.after(between(0.2, 1.6), () => guest.link.silence(false));
    } else if (kind === "pulled cable") {
      guest.link.silence(true);
      this.after(between(2.2, 5.5), back, true);
    } else if (kind === "leave") {
      guest.room.leave();
      guest.isGone = true;
    } else {
      guest.link.cut();
      if (kind === "short break") this.after(between(0.2, 4), back, true);
      if (kind === "long break") this.after(between(5.5, 9), back, true);
      if (kind !== "kick") return;
      const isBack = nextInt(random, 4) > 0;
      seatsOf(guest).forEach((seat, i) => this.after(between(0.5, 6) + i, () => this.host.room.act({ type: "kick", seat })));
      if (isBack) this.after(between(8, 14), back);
    }
  }

  private tick(onHostEvent: (event: MatchEvent) => void = () => {}): void {
    this.ticks++;
    for (const link of this.links) link.tick();
    const isPlaying = this.state.phase === "playing";
    this.computers.forEach((computer) => {
      const index = computer === this.host ? 0 : 1 + this.guests.indexOf(computer as Guest);
      const onEvent = computer === this.host ? onHostEvent : () => {};
      // Events that arrived with messages, before this computer plays its next frame.
      computer.settle(this.check, onEvent);
      if (computer.isIn && computer.play === computer.round) this.chooseTargets(computer);
      computer.room.tick((seat) => {
        computer.settle(this.check, onEvent);
        return this.press(computer, index, seat);
      });
      computer.settle(this.check, onEvent);
    });
    if (!isPlaying || this.ticks % FRAMES_PER_SECOND !== 0) return;
    for (const guest of this.guests) {
      guest.worst = Math.max(guest.worst, guest.second);
      guest.second = 0;
      if (!guest.isIn || guest.isGone) continue;
      guest.heard++;
      if (guest.round && [...guest.players.keys()].some((seat) => guest.view(seat).alive)) guest.played++;
    }
  }

  private chooseTargets(computer: Computer): void {
    const { choosing } = this.test;
    const { round } = computer;
    if (!choosing || !round?.targeting) return;
    for (const seat of computer.players.keys()) {
      if (nextInt(this.random, choosing) === 0) computer.room.chooseTarget(seat, anyChoice(this.random, seat, round.targeting.targets.length));
    }
  }

  private press(computer: Computer, index: number, seat: number): number {
    const own = (this.masks[index] ??= []);
    const at = (this.asked[index] = (this.asked[index] ?? 0) + 1) - 1;
    const player = computer.play === computer.round ? computer.players.get(seat) : undefined;
    const mask = this.replayed ? (this.replayed[index]?.[at] ?? 0) : player && computer.view(seat).alive ? player.buttons(computer.view(seat), computer.last.get(seat)!) : 0;
    own.push(mask);
    return mask;
  }

  /** Everyone who is in the room must see the same room and the same boards, and no board may ever have been repaired. */
  private agree(): void {
    const shownBy = (computer: Computer) => {
      const { phase, lobby, series, round, pausedBy, interruption, absent, outOfMatch } = computer.room.state!;
      const { play } = computer;
      return sorted({
        phase, setup: lobby.setup, ready: lobby.seats.map(({ ready }) => ready), series, round, pausedBy, interruption, absent, outOfMatch,
        boards: play && phase !== "lobby" ? boardsOf(play) : null, targets: phase !== "lobby" ? play?.targeting : null, finish: phase !== "lobby" ? play?.result : null,
      });
    };
    let host = "";
    let others: string[] = [];
    for (let i = 0; i <= SETTLE_TICKS; i++) {
      host = shownBy(this.host);
      others = this.computers.slice(1).filter((computer) => computer.isIn).map(shownBy);
      if (others.every((own) => own === host)) break;
      this.tick();
    }
    const other = others.find((own) => own !== host);
    if (other) {
      const at = [...host].findIndex((letter, i) => letter !== other[i]);
      throw new Error(`The computers disagree: the host has ${host.slice(Math.max(0, at - 60), at + 60)}, a guest ${other.slice(Math.max(0, at - 60), at + 60)}`);
    }
    for (const { play } of this.computers) {
      const [first] = play?.desyncs ?? [];
      if (first) throw new Error(`Board ${first.seat} fell out of step at frame ${first.frame}`);
    }
    this.transcript.push(checksumPlain(host));
  }
}

/** As JSON, whatever order its fields were set in. */
const sorted = (value: unknown) => JSON.stringify(value, (_, own: unknown) =>
  typeof own === "object" && own !== null && !Array.isArray(own) ? Object.fromEntries(Object.entries(own).sort(([a], [b]) => (a < b ? -1 : 1))) : own);

const boardsOf = (play: OnlineRound) => play.views().map((_, seat) => [play.framesPlayed(seat), play.checksum(seat)]);

class OverLimit extends Error {}

function run(test: PlaytestCase, seed: number, frameLimit: number, check: FrameCheck, replayed: readonly (readonly number[])[] | null) {
  const match = new RoomMatch(test, test.room!, seed, frameLimit, check, replayed);
  let error: Error | null = null;
  try {
    match.play();
  } catch (caught) {
    error = caught instanceof Error ? caught : new Error(String(caught));
  }
  return { match, error };
}

/** Plays an online match over pretend links. All computers must agree, boards must keep their rules, points must be right, and a replay must be the same. */
export function playRoom(test: PlaytestCase, plan: RoomPlan, seed: number, frameLimit: number, check: FrameCheck): RoundResult {
  if (!test.scoring || plan.guests.length === 0) throw new Error(`${test.name}: an online match needs its scoring and a guest`);
  const { match, error } = run(test, seed, frameLimit, check, null);
  const { rounds, trouble, traffic, transcript, masks, seats } = match;
  const series = match["host"].room.state.series;
  const recording: RoomRecording = { test, setup: test.match, seed, buttons: masks, garbage: [] };
  const played: PlayedMatch = { rounds, trouble, traffic };
  const result = (outcome: RoundOutcome, message?: string): RoundResult => ({
    seed, outcome, frames: rounds.reduce((sum, { frames }) => sum + frames, 0), winners: [...(series?.winners ?? [])], finish: rounds.at(-1)?.finish ?? [], seats,
    checksum: checksumPlain(transcript), match: played, ...(message === undefined ? {} : { problem: { message, recording } }),
  });
  if (error) return result(error instanceof OverLimit ? "overLimit" : "failed", `Round ${rounds.length + 1}, frame ${match.frames}: ${error.message}`);
  const again = run(test, seed, frameLimit, () => {}, masks);
  if (again.error) return result("replayDiffered", `The replay broke: ${again.error.message}`);
  if (again.match.transcript.join() !== transcript.join()) return result("replayDiffered", "The replay ends differently");
  return result("finished");
}

/** With the same checks. Returns what went wrong, or null. */
export function replayRoom({ test, seed, buttons }: RoomRecording, frameLimit: number, check: FrameCheck): string | null {
  return run(test, seed, frameLimit, check, buttons).error?.message ?? null;
}
