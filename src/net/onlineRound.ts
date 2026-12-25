import type { BoardView } from "../core/boardView";
import { ALL_BUTTONS } from "../core/buttons";
import type { MatchEvent, SeatEvent } from "../core/events";
import type { GarbageDelivery } from "../core/garbage";
import type { MatchSetup } from "../core/match";
import { checksumPlain, clonePlain } from "../core/plainData";
import { refereeSeed, seedsForSeat } from "../core/random";
import { createReferee, finishingGroups, judgeFrame, type RefereeState } from "../core/referee";
import { RoundRecorder, type RoundRecording } from "../core/replay/recording";
import { HOST_COMPUTER } from "../core/room/lobby";
import { isFullFinish } from "../core/room/series";
import { attackersOf, createSeat, eliminateSeat, scheduleGarbage, seatChecksum, seatRules, seatStats, stepSeat, viewSeat, type SeatReport, type SeatRules, type SeatState } from "../core/seat";
import { newTally, type RoundStats, type RoundTally } from "../core/roundStats";
import { boardsOf } from "../core/swap";
import { isTargetingChoice, type TargetingChoice, type TargetingFrame } from "../core/targeting";
import { InputWriter, readInputs, type InputFrame } from "./inputCode";
import type { GarbageRow, GuestRoundMessage, HostRoundMessage } from "./protocol";

/** How often the copies of a board are compared. */
export const CHECKSUM_FRAMES = 60;
/** With nothing heard from another computer that still plays for this long, play waits. */
export const MAX_LEAD = 300;
/** The host keeps a copy of every board that is at least this old, and up to twice as old, to repair it from. */
const SNAPSHOT_FRAMES = 2 * MAX_LEAD;
/** Frames in one message of those that are sent once more, few enough for its longest length. */
const FRAMES_SENT_AGAIN = 30;
/** Between two repairs, which can take a while. */
const REPAIR_TICKS = 10;
/** How far the computers are apart is measured over this many frames. */
const LEVEL_FRAMES = 60;
/** The shortest way there and back is taken from this many of those, because a connection can change. */
const LEVEL_WINDOWS = 10;
/** Whoever is this far behind plays an extra frame every 4 ticks, and otherwise, from 2 frames on, every 15. */
const FAR_BEHIND = 30;
/** The most numbers of inputs in one message, far below its longest length. */
const MAX_CODE_NUMBERS = 20_000;

/** The host sends less often in large rooms, to save bandwidth. */
export function ticksPerMessage(seats: number): number {
  return Math.min(4, Math.ceil(seats / 8));
}

/** What a seat did on one frame: enough, with the frames before it, to play its board again. */
interface PlayedFrame {
  buttons: number;
  garbage: readonly PendingGarbage[];
  /** For a guest's own seat: the host's clock as far as was known here. */
  knew?: number;
  /** The seat fell on this frame by order, instead of playing it. */
  isElimination?: boolean;
}

/** `sentAt` is how many frames the host had played when it sent this to the guests. Only the host has `judged`, the frame it was sent on. */
type PendingGarbage = GarbageDelivery & { sentAt: number; judged?: number };

const NO_GARBAGE: readonly PendingGarbage[] = [];

function toRow({ seat, from, units, frame, readyFrame = frame, fromBoard, forBoard, attack }: GarbageDelivery): GarbageRow {
  if (!attack) return [seat, from!, units, frame, readyFrame];
  return [seat, from!, units, frame, readyFrame, fromBoard!, forBoard!, [attack.units, attack.growth, ...(attack.sameGame ?? [])]];
}

/** On a guest's computer, where `sentAt` doesn't count. */
function fromRow([seat, from, units, frame, readyFrame, fromBoard, forBoard, attack]: GarbageRow): PendingGarbage {
  const delivery = { seat, from, units, frame, readyFrame, sentAt: 0 };
  if (!attack) return delivery;
  const [original, growth, ...sameGame] = attack;
  return { ...delivery, fromBoard: fromBoard!, forBoard: forBoard!, attack: { units: original!, ...(sameGame.length > 0 && { sameGame }), growth: growth! } };
}

type BoardMessage = Extract<HostRoundMessage, { type: "state" }>;

export interface OnlineRoundOptions {
  setup: MatchSetup;
  seed: number;
  /** Counts the rounds of the room. */
  round: number;
  /** Per seat, the computer that plays it. A CPU's is the host's. */
  owners: readonly number[];
  /** This one. The host's decides garbage, targets and eliminations. */
  computer: number;
  /** For the host: every guest's computer, also those that only watch. */
  guests?: readonly number[];
  /** `to` is a computer. */
  send(message: HostRoundMessage | GuestRoundMessage, to: number): void;
}

/** What this computer knows of one it is connected to. A guest is connected only to the host. */
class Peer {
  /** Frames it has played. */
  clock = 0;
  /** How many of this computer's frames it had heard of when it played the last of those. */
  knows = 0;
  heardFrom = false;
  /** How many frames this computer is behind. */
  behind = 0;
  private best = -Infinity;
  private measured = 0;
  /** The shortest ways there and back, in frames. The newest is first, and still being measured. */
  private readonly shortest = [Infinity];
  /** What was last sent to it. */
  sent = { clock: 0, heard: 0 };
  /** For the host: per seat, when it last asked for a repair. */
  readonly asked = new Map<number, number>();
  /**
   * For the host: seats that it found out of step by itself. The guest may find the same before the board arrives, once
   * that seat is out, and may ask one more time for it.
   */
  readonly mayAskAgain = new Set<number>();
  /** For the host: its connection is gone, so nothing is sent to it. */
  isAway = false;

  constructor(readonly computer: number) {}

  /**
   * Both computers see the other one late. If both ways take equally long, half the difference between their leads is how
   * far this one is behind. A message that is held up makes the way there and back longer, and can make this computer
   * look behind by up to half of that. So that much is taken off.
   *
   * A guess can still be a few frames too high. If host and guests all went by guesses, they would hurry each other on and
   * on. So the host is behind only by what it knows for `certain`: the frames that it has heard of and not played yet.
   */
  measure(clock: number, certain: boolean): void {
    if (!this.heardFrom) return;
    const way = clock - this.knows;
    this.shortest[0] = Math.min(this.shortest[0]!, way);
    const late = way - Math.min(...this.shortest);
    this.best = Math.max(this.best, certain ? this.clock - clock : (this.clock - clock + (this.clock - this.knows) - late) / 2);
    if (++this.measured < LEVEL_FRAMES) return;
    this.behind = this.best;
    this.best = -Infinity;
    this.measured = 0;
    this.shortest.unshift(Infinity);
    this.shortest.length = Math.min(this.shortest.length, LEVEL_WINDOWS);
  }

  /** This computer has played an extra frame. */
  caughtUp(): void {
    this.behind--;
    this.best--;
  }
}

/**
 * One round on one computer. Its own seats play a frame per tick without waiting for anyone, all of them the same one. The other
 * seats are reproduced from their owners' inputs, usually some frames behind. Guests are connected to the host alone,
 * which passes everything on in one message for each guest.
 *
 * The host judges a frame once every seat that isn't out has played it, with the same referee as offline. Garbage
 * goes to its receiver in the host's order. The receiver's computer lets it in at the first frame it hasn't played,
 * and says so with its inputs, so nobody's board is ever rewound.
 *
 * When the copies of a board differ, the host plays it again from the recorded inputs and sends the result. It never
 * takes a board from a guest, who could make one up.
 */
export class OnlineRound {
  /** Null while the round goes on. */
  winners: readonly number[] | null = null;
  /** With the winners, everyone who played, best first and in groups that share a position. */
  result: readonly (readonly number[])[] = [];
  /** For the host, with the winners: the round to play again. */
  recording: RoundRecording | null = null;
  /** Nothing plays here while this is set. What the other computers had already played still arrives. */
  paused = false;
  /** Checksums that didn't match. The board was repaired after each. */
  readonly desyncs: { seat: number; frame: number }[] = [];

  private readonly isHost: boolean;
  private readonly own: readonly number[];
  private readonly peers: Peer[];
  private readonly seats: SeatState[];
  private readonly rules: SeatRules[];
  /** Frames this computer has played. */
  private clock = 0;
  /** Counts on through pauses. */
  private ticks = 0;
  private sinceExtra = 0;
  /** Per seat, how many frames it has played here. */
  private readonly played: number[];
  /** Per seat, whether the referee has eliminated it. Until then its owner goes on sending, even after a top-out. */
  private readonly out: boolean[];
  /**
   * Per seat, whether its owner plays it no more, although the referee hasn't come to its last frame yet. So it is with
   * players who were eliminated by order.
   */
  private readonly given: boolean[];
  /** For the host: the last frame on which somebody fell by order. */
  private lastOrdered = -1;
  /** Per seat, garbage from the host that hasn't taken effect, oldest first. */
  private readonly pending: PendingGarbage[][];
  /** What was played since the last message. */
  private readonly unsent: InputWriter[];

  /**
   * Per seat, what was played since `historyStart`. The host has it for every seat, to play a board again. A guest
   * has it for its own seats, to play on from a board that the host sends.
   */
  private readonly history: PlayedFrame[][];
  private readonly historyStart: number[];

  /** For the host it decides. A guest has it for the targets, and keeps those up to date. */
  private readonly referee: RefereeState;
  private readonly showsTargets: boolean;
  /** What people here have chosen since their last frame. */
  private readonly chosen = new Map<number, TargetingChoice>();
  private events: MatchEvent[] = [];

  /** For the host, per seat: reports it hasn't judged. The first is for frame `judged`. */
  private readonly reports: SeatReport[][];
  private judged = 0;
  /** By frame and then seat, choices for frames that the host hasn't judged. */
  private readonly choices = new Map<number, Map<number, TargetingChoice>>();
  /** For the host, per seat: older copies of the board. The first is from `historyStart`. */
  private readonly snapshots: SeatState[][];
  private repairs: { seat: number; to: Peer }[] = [];
  private lastRepair = -REPAIR_TICKS;
  /** Only the host has every input. Guests have none from before they came in, for example. */
  private readonly recorder: RoundRecorder | null;
  private readonly news: { garbage: PendingGarbage[]; out: number[]; eliminate: [seat: number, frame: number][]; targets: number[]; choices: TargetingChoice[] };

  /** For a guest: boards it has asked the host for. */
  private readonly askedFor = new Set<number>();
  private unsentFrames = 0;
  private unsentChoices: [seat: number, frame: number, choice: TargetingChoice][] = [];
  /** Sent, but the host may not have had them. */
  private sentChoices: [seat: number, frame: number, choice: TargetingChoice][] = [];
  /** While this computer enters a round that is on: the boards that have come so far. */
  private arriving: Map<number, BoardMessage> | null = null;
  /** The host's clock when the last frame here was played. */
  private knewAtLastFrame = 0;

  constructor(private readonly options: OnlineRoundOptions) {
    const { setup, seed, owners, computer, guests = [] } = options;
    const perSeat = <T>(make: () => T): T[] => setup.seats.map(make);
    this.isHost = computer === HOST_COMPUTER;
    this.own = owners.flatMap((owner, seat) => (owner === computer ? [seat] : []));
    this.peers = (this.isHost ? guests : [HOST_COMPUTER]).map((id) => new Peer(id));
    this.seats = setup.seats.map((own, seat) => createSeat(own, seedsForSeat(seed, 0, seat)));
    this.rules = setup.seats.map((_, seat) => seatRules(setup, seat));
    this.played = perSeat(() => 0);
    this.out = perSeat(() => false);
    this.given = perSeat(() => false);
    this.pending = perSeat(() => []);
    this.unsent = perSeat(() => new InputWriter());
    this.history = perSeat(() => []);
    this.historyStart = perSeat(() => 0);
    this.reports = perSeat(() => []);
    this.snapshots = this.isHost ? this.seats.map((state) => [clonePlain(state)]) : [];
    this.referee = createReferee(setup, refereeSeed(seed, 0));
    this.recorder = this.isHost ? new RoundRecorder(setup, seed) : null;
    this.showsTargets = setup.seats.length > 2;
    this.news = { garbage: [], out: [], eliminate: [], targets: [...this.referee.targets], choices: [...this.referee.choices] };
  }

  /** Frames this computer has played. For one that only watches, as many as the host has. */
  get frame(): number {
    return this.isHost || this.own.some((seat) => !this.isGone(seat)) ? this.clock : Math.max(this.clock, this.peers[0]!.clock);
  }

  framesPlayed(seat: number): number {
    return this.played[seat]!;
  }

  /** Play has stopped because nothing arrives from another computer that still plays. */
  get isWaiting(): boolean {
    return this.winners === null && !this.paused && this.isTooFarAhead();
  }

  private isTooFarAhead(): boolean {
    if (this.playing().length === 0 && !this.isHost) return false;
    const limit = this.clock - MAX_LEAD;
    return (!this.isHost && this.peers[0]!.clock <= limit) || this.seats.some((_, seat) => !this.isGone(seat) && !this.isOwn(seat) && this.played[seat]! <= limit);
  }

  private isOwn(seat: number): boolean {
    return this.options.owners[seat] === this.options.computer;
  }

  /** Whether nobody plays this seat any more. */
  private isGone(seat: number): boolean {
    return this.out[seat]! || this.given[seat]!;
  }

  /** This computer's seats that still play. */
  private playing(): number[] {
    return this.own.filter((seat) => !this.isGone(seat));
  }

  /**
   * One sixtieth of a second. That is one frame, or two now and again to catch up. `buttons` is asked for each frame and
   * each seat that plays it here. Returns whether anything was played.
   */
  tick(buttons: (seat: number) => number): boolean {
    this.ticks++;
    const plays = this.playFrame(buttons);
    if (plays && this.isExtraDue() && this.playFrame(buttons)) for (const peer of this.peers) peer.caughtUp();
    if (this.isHost) this.repairNext();
    if (this.ticks % ticksPerMessage(this.seats.length) === 0) this.flush();
    return plays;
  }

  private playFrame(buttons: (seat: number) => number): boolean {
    const seats = this.playing();
    if (this.winners || this.paused || (seats.length === 0 && !this.isHost) || this.isTooFarAhead()) return false;
    const frame = this.clock;
    // Everyone sees the boards as they were before this frame.
    const masks = seats.map((seat) => buttons(seat) & ALL_BUTTONS);
    seats.forEach((seat, i) => {
      this.playWithDue(seat, masks[i]!);
      const choice = this.chosen.get(seat);
      if (choice === undefined) return;
      if (this.isHost) this.keepChoice(seat, frame, choice);
      else this.unsentChoices.push([seat, frame, choice]);
    });
    this.chosen.clear();
    this.clock++;
    this.unsentFrames++;
    this.knewAtLastFrame = this.isHost ? 0 : this.peers[0]!.clock;
    this.judge();
    return true;
  }

  /**
   * Nobody waits for a computer that has fallen behind, so it catches up by itself, a little faster than normal. A guest
   * goes by the host. The host goes by the guests that play: it is behind if more than half of them are ahead of it.
   * A single fast one doesn't hurry everybody.
   */
  private isExtraDue(): boolean {
    const peers = this.isHost ? this.peers.filter((peer) => this.stillPlays(peer)) : this.peers;
    for (const peer of peers) peer.measure(this.clock, this.isHost);
    const behind = peers.map((peer) => peer.behind).sort((a, b) => a - b)[Math.floor((peers.length - 1) / 2)] ?? 0;
    this.sinceExtra++;
    if (this.sinceExtra < (behind >= FAR_BEHIND ? 4 : behind >= 2 ? 15 : Infinity)) return false;
    this.sinceExtra = 0;
    return true;
  }

  private stillPlays({ computer }: Peer): boolean {
    return this.options.owners.some((owner, seat) => owner === computer && !this.isGone(seat));
  }

  /** Who this seat's attacks go to, once the frame it plays next has been judged. The choice must be one it can make. */
  chooseTarget(seat: number, choice: TargetingChoice): void {
    if (this.isOwn(seat) && !this.isGone(seat) && this.showsTargets && isTargetingChoice(choice, seat, this.seats.length)) this.chosen.set(seat, choice);
  }

  /** Per seat, who its next attack goes to and how it chooses, as the host last said. Null where nobody can choose. */
  get targeting(): { targets: readonly number[]; choices: readonly TargetingChoice[] } | null {
    return this.showsTargets ? { targets: this.referee.targets, choices: this.referee.choices } : null;
  }

  /** The same with attackers, for those of this computer's seats that a person plays. */
  targetingFor(isPerson: (seat: number) => boolean): TargetingFrame | null {
    if (!this.targeting) return null;
    return { ...this.targeting, attackers: this.seats.map((_, seat) => (this.isOwn(seat) && isPerson(seat) ? this.attackers(seat) : [])) };
  }

  /** The living opponents whose garbage waits for this seat. */
  private attackers(seat: number): number[] {
    return this.isGone(seat) ? [] : attackersOf(this.seats[seat]!).filter((from) => !this.isGone(from));
  }

  /**
   * For the host: these players fall on the next frame that they haven't played (GDD 5.4), all of them together. Their
   * computers must be away. With `afterOthers` they fall later than everyone before them who fell by
   * order, so that they don't share a position.
   */
  eliminate(seats: readonly number[], afterOthers = false): void {
    const falling = seats.filter((seat) => !this.isGone(seat));
    if (this.winners || falling.length === 0) return;
    const frame = Math.max(...falling.map((seat) => this.played[seat]!), afterOthers ? this.lastOrdered + 1 : 0);
    this.lastOrdered = Math.max(this.lastOrdered, frame);
    for (const seat of falling) {
      this.given[seat] = true;
      while (this.played[seat]! < frame) this.playWithDue(seat, 0);
      this.fall(seat);
      this.news.eliminate.push([seat, frame]);
    }
    this.judge();
    // Nobody has to come back only to win.
    const [last, ...others] = this.seats.flatMap((_, seat) => (this.isGone(seat) ? [] : [seat]));
    if (this.winners || last === undefined || others.length > 0) return;
    if (!this.peers.some((peer) => peer.isAway && peer.computer === this.options.owners[last])) return;
    this.given[last] = true;
    while (this.played[last]! <= this.lastOrdered) this.playWithDue(last, 0);
    this.judge();
  }

  /** At most one player is left, so the round ends as soon as everyone has played up to the last elimination. */
  get isDecided(): boolean {
    return this.seats.length > 1 && this.seats.filter((_, seat) => !this.isGone(seat)).length < 2;
  }

  /** For the host: a guest's connection is gone. Its seats can't play until it is back. */
  setAway(computer: number): void {
    const peer = this.peers.find((own) => own.computer === computer);
    if (!peer) return;
    peer.isAway = true;
    this.repairs = this.repairs.filter(({ to }) => to !== peer);
  }

  /**
   * For the host: sends a guest everything it needs to follow the round from here, whether it is back or new. Its own
   * seats go on from the last frame that arrived here, and it sends once more what it had played since then.
   */
  bringIn(computer: number): void {
    this.setAway(computer);
    // The others get what is new. From here on this guest gets the same as they do.
    this.flush();
    const before = this.peers.find((own) => own.computer === computer);
    const peer = new Peer(computer);
    if (before) Object.assign(peer, { clock: before.clock, knows: before.knows });
    this.peers.splice(before ? this.peers.indexOf(before) : this.peers.length, before ? 1 : 0, peer);

    const { round, send } = this.options;
    this.seats.forEach((state, seat) => send({ type: "state", round, seat, frame: this.played[seat]!, state, pending: this.pending[seat]!.map(toRow) }, computer));
    const { clock, referee } = this;
    peer.sent = { clock, heard: peer.clock };
    send({
      type: "play", round, clock, heard: peer.clock, garbage: [], inputs: [], checks: [],
      out: this.seats.flatMap((_, seat) => (this.isGone(seat) ? [seat] : [])), eliminate: [],
      targets: this.showsTargets ? referee.targets.map((target, seat): [number, number] => [seat, target]) : [],
      choices: this.showsTargets ? referee.choices.map((choice, seat): [number, TargetingChoice] => [seat, choice]) : [],
    }, computer);
    if (this.winners) send({ type: "roundOver", round, finish: copyGroups(this.result) }, computer);
  }

  /** For a guest: the host is about to send every board. Until they are all here, nothing else changes. */
  awaitBoards(): void {
    this.arriving = new Map();
  }

  get isArriving(): boolean {
    return this.arriving !== null;
  }

  /** Takes a message of this round from another computer. False if it can't be right. */
  receive(message: HostRoundMessage | GuestRoundMessage, from: number = HOST_COMPUTER): boolean {
    const peer = this.peers.find(({ computer }) => computer === from);
    if (!peer) return false;
    if (this.isHost) {
      if (message.type === "play" && "from" in message) return this.receiveFromGuest(peer, message);
      return message.type === "outOfStep" && this.receiveRequest(peer, message);
    }
    if (this.arriving) return this.arrive(this.arriving, message);
    if (message.type === "play" && "clock" in message) return this.receiveFromHost(peer, message);
    if (message.type === "state") return this.adopt(message.seat, message.frame, message.state);
    if (message.type !== "roundOver" || !isFullFinish(message.finish, this.seats.length)) return false;
    this.finish(message.finish);
    return true;
  }

  private receiveFromGuest(peer: Peer, message: Extract<GuestRoundMessage, { type: "play" }>): boolean {
    const { from, frames, knows, inputs, targeting, checks } = message;
    const end = from + frames;
    // It stops at MAX_LEAD past what it knows of the host, which is never more than was played here.
    if (from !== peer.clock || knows > this.clock || knows < peer.knows || end - knows > MAX_LEAD) return false;
    const owned = this.options.owners.flatMap((owner, seat) => (owner === peer.computer ? [seat] : []));
    const did = new Map<number, InputFrame[]>();
    for (const [seat, ...code] of inputs) {
      const all = readInputs(code, frames);
      if (!all || did.has(seat) || !owned.includes(seat) || this.played[seat] !== from) return false;
      did.set(seat, all);
    }
    // Only for a seat that is out may frames be missing. Nobody else can hold up the round by leaving some out.
    if (owned.some((seat) => !this.isGone(seat) && did.get(seat)?.length !== frames)) return false;
    const chosen = new Set<string>();
    for (const [seat, frame, choice] of targeting) {
      const isTheirs = frame >= from && frame < from + (did.get(seat)?.length ?? 0);
      if (!isTheirs || chosen.has(`${seat} ${frame}`) || !isTargetingChoice(choice, seat, this.seats.length)) return false;
      chosen.add(`${seat} ${frame}`);
    }
    const isCheckDue = Math.floor(end / CHECKSUM_FRAMES) > Math.floor(from / CHECKSUM_FRAMES);
    if (checks.some(([seat], i) => !isCheckDue || !did.has(seat) || checks.findIndex(([other]) => other === seat) !== i)) return false;

    for (const [seat, all] of did) {
      if (!this.playAll(seat, all)) return false;
      // Garbage that had arrived must have been let in. Someone who denies hearing of it runs into MAX_LEAD.
      if (!this.out[seat] && this.pending[seat]!.some((delivery) => delivery.frame < end && delivery.sentAt < knows)) return false;
    }
    for (const [seat, frame, choice] of targeting) this.keepChoice(seat, frame, choice);
    Object.assign(peer, { clock: end, knows, heardFrom: true });
    for (const [seat, value] of checks) {
      if (value === this.checksum(seat)) continue;
      peer.mayAskAgain.add(seat);
      this.fellOut(seat, peer);
    }
    this.judge();
    return true;
  }

  private receiveRequest(peer: Peer, { seat, frame }: Extract<GuestRoundMessage, { type: "outOfStep" }>): boolean {
    const isTheirs = this.options.owners[seat] === peer.computer;
    if (!this.seats[seat] || (isTheirs && !this.isGone(seat)) || frame > this.played[seat]!) return false;
    // It never asks twice before it has got the board, and compares boards once a second.
    const isAgain = this.ticks - (peer.asked.get(seat) ?? -Infinity) < CHECKSUM_FRAMES / 2 || this.isQueued(seat, peer);
    if (isAgain && !peer.mayAskAgain.delete(seat)) return false;
    this.fellOut(seat, peer);
    return true;
  }

  private receiveFromHost(host: Peer, message: Extract<HostRoundMessage, { type: "play" }>): boolean {
    const { clock, heard, garbage, inputs, eliminate, out, targets, choices, checks } = message;
    if (clock < host.clock || heard < host.knows || heard > this.clock || !this.namesRealSeats(message)) return false;

    for (const row of garbage) {
      const [seat, from, units] = row;
      this.pending[seat]!.push(fromRow(row));
      this.countSent({ seat: from, to: seat, units });
    }
    for (const [seat, ...code] of inputs) {
      const all = readInputs(code, Infinity);
      if (!all || !this.seats[seat] || this.isOwn(seat) || !this.playAll(seat, all)) return false;
    }
    for (const [seat, frame] of eliminate) {
      if (this.isOwn(seat) || this.played[seat] !== frame) return false;
      this.given[seat] = true;
      this.fall(seat);
    }
    for (const seat of out) this.out[seat] = true;
    for (const [seat, target] of targets) this.referee.targets[seat] = target;
    for (const [seat, choice] of choices) this.referee.choices[seat] = choice;
    Object.assign(host, { clock, knows: heard, heardFrom: true });
    // The host never sends a board from before the frames it has had.
    for (const seat of this.own) this.forget(seat, heard);
    if (this.sentChoices.length > 0) this.sentChoices = this.sentChoices.filter(([, frame]) => frame >= heard);
    for (const [seat, value] of checks) {
      if (this.askedFor.has(seat) || value === this.checksum(seat)) continue;
      const frame = this.played[seat]!;
      this.desyncs.push({ seat, frame });
      this.askedFor.add(seat);
      this.options.send({ type: "outOfStep", round: this.options.round, seat, frame }, HOST_COMPUTER);
    }
    return true;
  }

  /** Every computer hears of each attack once. */
  private countSent(attack: { seat: number; to: number; units: number }): void {
    this.seats[attack.seat]!.tally.sent += attack.units;
    this.events.push({ type: "garbageSent", ...attack });
  }

  /** In Swap it must say which boards it is about, and otherwise it can't. */
  private isPossible([to, from, , , , fromBoard, forBoard]: GarbageRow): boolean {
    const { seats, swapFrames } = this.options.setup;
    if (!seats[to] || !seats[from]) return false;
    if (fromBoard === undefined || forBoard === undefined) return swapFrames === undefined;
    return swapFrames !== undefined && fromBoard < boardsOf(seats[from]).length && forBoard < boardsOf(seats[to]).length;
  }

  private namesRealSeats({ garbage, eliminate, out, targets, choices, checks }: Extract<HostRoundMessage, { type: "play" }>): boolean {
    const seats = this.seats.length;
    return (
      garbage.every((row) => this.isPossible(row)) &&
      eliminate.every(([seat]) => seat < seats) &&
      out.every((seat) => seat < seats) &&
      targets.every(([seat, target]) => seat < seats && target < seats) &&
      choices.every(([seat, choice]) => seat < seats && isTargetingChoice(choice, seat, seats)) &&
      checks.every(([seat]) => seat < seats)
    );
  }

  /** The boards come one by one. The first `play` after them puts all in place at once. */
  private arrive(boards: Map<number, BoardMessage>, message: HostRoundMessage | GuestRoundMessage): boolean {
    if (message.type === "state") {
      if (!this.seats[message.seat] || boards.has(message.seat)) return false;
      boards.set(message.seat, message);
      return true;
    }
    if (message.type !== "play" || !("clock" in message) || boards.size !== this.seats.length || !this.namesRealSeats(message)) return false;
    const { clock, heard, out, targets, choices } = message;
    const isOut = (seat: number) => out.includes(seat);
    const living = this.own.filter((seat) => !isOut(seat));
    // The host has had the same frames of all of them.
    if (living.some((seat) => boards.get(seat)!.frame !== heard)) return false;
    // What this computer played before the connection broke isn't lost. In a round that is new to it there is nothing.
    const goesOn = living.length > 0 && living.every((seat) => this.historyStart[seat]! <= heard && heard <= this.played[seat]!);
    const arrived: { state: SeatState; pending: PendingGarbage[]; again: PlayedFrame[] }[] = [];
    try {
      this.seats.forEach((_, seat) => {
        const { frame, state: sent, pending: rows } = boards.get(seat)!;
        const state = clonePlain(sent) as SeatState;
        const pending = rows.map(fromRow);
        if (!rows.every((row) => row[0] === seat && this.isPossible(row))) throw new Error("Garbage for another seat");
        const again = goesOn && living.includes(seat) ? this.history[seat]!.slice(frame - this.historyStart[seat]!) : [];
        again.forEach(({ buttons, garbage }, i) => {
          const taken = pending.splice(0, garbage.length);
          if (taken.length !== garbage.length) throw new Error("Garbage has gone missing");
          this.advance(state, seat, frame + i, { buttons, garbage: taken }, () => {});
        });
        checksumPlain(state);
        viewSeat(state, this.rules[seat]!, frame + again.length);
        checkTally(state);
        arrived.push({ state, pending, again });
      });
    } catch {
      return false;
    }

    arrived.forEach(({ state, pending, again }, seat) => {
      const { frame } = boards.get(seat)!;
      this.seats[seat] = state;
      this.pending[seat] = pending;
      this.history[seat] = again;
      this.historyStart[seat] = frame;
      this.played[seat] = frame + again.length;
      this.out[seat] = isOut(seat);
      this.unsent[seat]!.take();
    });
    for (const [seat, target] of targets) this.referee.targets[seat] = target;
    for (const [seat, choice] of choices) this.referee.choices[seat] = choice;
    this.clock = living.length > 0 ? this.played[living[0]!]! : Math.max(this.clock, heard);
    this.peers[0] = Object.assign(new Peer(HOST_COMPUTER), { clock, knows: heard });
    this.askedFor.clear();
    this.arriving = null;
    this.sendAgain(living, heard);
    return true;
  }

  /** Sends what the host hasn't had of these seats, with what was known here at the time. */
  private sendAgain(seats: readonly number[], start: number): void {
    const choices = [...this.sentChoices, ...this.unsentChoices].filter(([seat, frame]) => frame >= start && seats.includes(seat));
    this.unsentFrames = 0;
    this.unsentChoices = [];
    this.sentChoices = choices;
    if (seats.length === 0) return;
    for (let from = start; from < this.clock; from += FRAMES_SENT_AGAIN) {
      const end = Math.min(this.clock, from + FRAMES_SENT_AGAIN);
      const inputs = seats.map((seat): [number, ...number[]] => {
        const writer = new InputWriter();
        for (const { buttons, garbage } of this.history[seat]!.slice(from - start, end - start)) writer.add(buttons, garbage.length);
        return [seat, ...writer.take()];
      });
      const knows = this.history[seats[0]!]![end - 1 - start]!.knew ?? 0;
      const targeting = choices.filter(([, frame]) => frame >= from && frame < end);
      this.options.send({ type: "play", round: this.options.round, from, frames: end - from, knows, inputs, targeting, checks: [] }, HOST_COMPUTER);
    }
  }

  private keepChoice(seat: number, frame: number, choice: TargetingChoice): void {
    if (this.winners || this.out[seat]) return;
    if (!this.choices.has(frame)) this.choices.set(frame, new Map());
    this.choices.get(frame)!.set(seat, choice);
  }

  /** What another computer's seat did. False if it let in garbage that it can't have. */
  private playAll(seat: number, frames: readonly InputFrame[]): boolean {
    for (const { buttons, garbage } of frames) {
      const taken = this.pending[seat]!.slice(0, garbage);
      if (taken.length !== garbage || taken.some((delivery) => delivery.frame > this.played[seat]!)) return false;
      this.play(seat, buttons, garbage);
    }
    return true;
  }

  private play(seat: number, buttons: number, garbage: number): void {
    const played: PlayedFrame = { buttons, garbage: garbage > 0 ? this.pending[seat]!.splice(0, garbage) : NO_GARBAGE };
    if (!this.isHost && this.isOwn(seat)) played.knew = this.peers[0]!.clock;
    if (this.isHost || this.isOwn(seat)) this.unsent[seat]!.add(buttons, garbage);
    this.playOn(seat, played);
  }

  /** Lets in all garbage that is due, as a seat's own computer does. */
  private playWithDue(seat: number, buttons: number): void {
    const due = this.pending[seat]!.findIndex((delivery) => delivery.frame > this.played[seat]!);
    this.play(seat, buttons, due < 0 ? this.pending[seat]!.length : due);
  }

  /** By order. It takes the place of the seat's next frame. */
  private fall(seat: number): void {
    this.playOn(seat, { buttons: 0, garbage: NO_GARBAGE, isElimination: true });
  }

  private playOn(seat: number, played: PlayedFrame): void {
    const frame = this.played[seat]!;
    const report = this.advance(this.seats[seat]!, seat, frame, played, (event) => this.events.push({ ...event, seat }));
    this.played[seat] = frame + 1;
    if (this.isHost || this.isOwn(seat)) this.history[seat]!.push(played);
    if (!this.isHost) return;
    if (!this.winners) this.record(seat, frame, played);
    if (!this.winners && !this.out[seat]) this.reports[seat]!.push(report);
    // Not every seat on the same frame, because copying takes time.
    if ((frame + 1 + seat * 6) % SNAPSHOT_FRAMES === 0) this.takeSnapshot(seat);
  }

  private record(seat: number, frame: number, { buttons, garbage, isElimination }: PlayedFrame): void {
    this.recorder!.play(seat, buttons);
    if (isElimination) this.recorder!.eliminate({ seat, frame });
    for (const { judged } of garbage) this.recorder!.garbage({ seat, frame: judged!, arrives: frame });
  }

  private takeSnapshot(seat: number): void {
    const snapshots = this.snapshots[seat]!;
    snapshots.push(clonePlain(this.seats[seat]!));
    if (snapshots.length <= 2) return;
    snapshots.shift();
    this.forget(seat, this.played[seat]! - SNAPSHOT_FRAMES);
  }

  private forget(seat: number, before: number): void {
    const start = Math.min(before, this.played[seat]!);
    if (start <= this.historyStart[seat]!) return;
    this.history[seat]!.splice(0, start - this.historyStart[seat]!);
    this.historyStart[seat] = start;
  }

  private advance(state: SeatState, seat: number, frame: number, { buttons, garbage, isElimination }: PlayedFrame, emit: (event: SeatEvent) => void): SeatReport {
    if (isElimination) return eliminateSeat(state, frame, emit);
    for (const delivery of garbage) {
      scheduleGarbage(state, { ...delivery, frame, readyFrame: Math.max(delivery.readyFrame ?? frame, frame) });
    }
    return stepSeat(state, this.rules[seat]!, frame, buttons, emit);
  }

  /** The host's copy and a guest's differ. The host settles it, whichever of them is wrong. */
  private fellOut(seat: number, guest: Peer): void {
    this.desyncs.push({ seat, frame: this.played[seat]! });
    if (!this.isQueued(seat, guest)) this.repairs.push({ seat, to: guest });
  }

  private isQueued(seat: number, guest: Peer): boolean {
    return this.repairs.some((repair) => repair.seat === seat && repair.to === guest);
  }

  /** One at a time, so that nobody can keep the host busy with them. */
  private repairNext(): void {
    if (this.repairs.length === 0 || this.ticks - this.lastRepair < REPAIR_TICKS) return;
    // Those who only watch wait for those who play.
    const next = Math.max(0, this.repairs.findIndex(({ to }) => this.stillPlays(to)));
    const [{ seat, to }] = this.repairs.splice(next, 1) as [{ seat: number; to: Peer }];
    this.lastRepair = this.ticks;
    to.asked.set(seat, this.ticks);
    this.playAgain(seat);
    // Then the guest has played this seat just as far, unless it is their own.
    this.flush();
    this.options.send({ type: "state", round: this.options.round, seat, frame: this.played[seat]!, state: this.seats[seat]!, pending: [] }, to.computer);
  }

  /** Rebuilds a board from what was played. What the host hasn't judged yet is then judged by the right board. */
  private playAgain(seat: number): void {
    const start = this.historyStart[seat]!;
    const state = this.snapshots[seat]![0]!;
    const reports = this.history[seat]!.map((played, i) => this.advance(state, seat, start + i, played, () => {}));
    if (!this.winners && !this.out[seat]) {
      const unjudged = Math.max(this.judged, start);
      this.reports[seat]!.splice(unjudged - this.judged, Infinity, ...reports.slice(unjudged - start));
    }
    // What others got isn't in the history.
    state.tally.sent = this.seats[seat]!.tally.sent;
    this.seats[seat] = state;
    this.snapshots[seat] = [clonePlain(state)];
    this.forget(seat, this.played[seat]!);
  }

  /** Takes over a board from the host. What was played here since then is played again on it. */
  private adopt(seat: number, frame: number, sent: object): boolean {
    const known = this.seats[seat];
    if (!known || frame > this.played[seat]!) return false;
    if (this.isOwn(seat) ? frame < this.historyStart[seat]! : frame !== this.played[seat]) return false;
    this.askedFor.delete(seat);
    try {
      const state = clonePlain(sent) as SeatState;
      if (this.isOwn(seat)) {
        this.history[seat]!.slice(frame - this.historyStart[seat]!).forEach((played, i) => this.advance(state, seat, frame + i, played, () => {}));
      }
      // A board that isn't one fails here, before it can do harm.
      checksumPlain(state);
      viewSeat(state, this.rules[seat]!, this.played[seat]!);
      checkTally(state);
      this.seats[seat] = state;
      return true;
    } catch {
      return false;
    }
  }

  private judge(): void {
    if (!this.isHost) return;
    const { setup } = this.options;
    const isPlayed = () => this.reports.every((waiting, seat) => this.out[seat] || waiting.length > 0);
    while (!this.winners && isPlayed()) {
      const frame = this.judged++;
      const reports = this.reports.map((waiting) => waiting.shift());
      const ruling = judgeFrame(this.referee, setup, frame, reports, (seat) => this.played[seat]!, this.choices.get(frame));
      for (const [seat, choice] of this.choices.get(frame) ?? []) this.recorder!.target({ seat, frame, choice });
      this.choices.delete(frame);
      for (const delivery of ruling.deliveries) {
        // Until it is sent, no guest can have it.
        const pending = { ...delivery, sentAt: Infinity, judged: frame };
        this.pending[delivery.seat]!.push(pending);
        this.news.garbage.push(pending);
      }
      for (const attack of ruling.sent) this.countSent(attack);
      for (const seat of ruling.eliminated) {
        this.out[seat] = true;
        this.reports[seat] = [];
      }
      this.news.out.push(...ruling.eliminated);
      if (!ruling.winners) continue;
      const finish = finishingGroups(ruling.winners, this.referee.eliminations);
      // Whoever has played this far already will never let it in.
      this.pending.forEach((waiting, seat) => waiting.forEach((own) => this.recorder!.garbage({ seat, frame: own.judged!, arrives: Math.max(own.frame, this.played[seat]!) })));
      this.recording = this.recorder!.finish(frame + 1);
      this.finish(finish);
      this.flush();
      for (const { computer, isAway } of this.peers) if (!isAway) this.options.send({ type: "roundOver", round: this.options.round, finish }, computer);
    }
  }

  private finish(finish: number[][]): void {
    if (this.winners) return;
    this.winners = [...finish[0]!];
    this.result = finish;
    this.events.push({ type: "roundOver", winners: [...finish[0]!], finish: copyGroups(finish) });
  }

  /** Sends what has happened since the last time, if anything has. */
  private flush(): void {
    if (this.isHost) this.sendToGuests();
    else this.sendToHost();
  }

  private sendToHost(): void {
    if (this.unsentFrames === 0) return;
    const { clock, unsentFrames: frames } = this;
    const from = clock - frames;
    const inputs = this.own.flatMap((seat): [number, ...number[]][] => {
      const code = this.unsent[seat]!.take();
      return code.length > 0 ? [[seat, ...code]] : [];
    });
    const isCheckDue = Math.floor(clock / CHECKSUM_FRAMES) > Math.floor(from / CHECKSUM_FRAMES);
    const checks = isCheckDue ? inputs.map(([seat]): [number, number] => [seat, this.checksum(seat)]) : [];
    this.options.send({ type: "play", round: this.options.round, from, frames, knows: this.knewAtLastFrame, inputs, targeting: this.unsentChoices, checks }, HOST_COMPUTER);
    this.unsentFrames = 0;
    this.sentChoices.push(...this.unsentChoices);
    this.unsentChoices = [];
  }

  private sendToGuests(): void {
    const { round, send, owners } = this.options;
    const { news, clock } = this;
    // Even if nobody gets it. Whoever comes in later has it from the boards.
    const inputs = this.unsent.flatMap((writer, seat): [number, ...number[]][] => {
      const code = writer.take();
      return code.length > 0 ? [[seat, ...code]] : [];
    });
    const changes = <T>(now: readonly T[], before: T[]): [number, T][] =>
      now.flatMap((value, seat): [number, T][] => {
        if (value === before[seat]) return [];
        before[seat] = value;
        return [[seat, value]];
      });
    const targets = this.showsTargets ? changes(this.referee.targets, news.targets) : [];
    const choices = this.showsTargets ? changes(this.referee.choices, news.choices) : [];
    const garbage = news.garbage.splice(0).map((delivery) => {
      delivery.sentAt = clock;
      return toRow(delivery);
    });
    const out = news.out.splice(0);
    const eliminate = news.eliminate.splice(0);
    const present = this.peers.filter((peer) => !peer.isAway);
    if (present.length === 0) return;
    // Every board once a second, a few at a time.
    const period = Math.ceil(CHECKSUM_FRAMES / ticksPerMessage(this.seats.length));
    const turn = Math.floor(this.ticks / ticksPerMessage(this.seats.length)) % period;
    const checks = this.seats.flatMap((_, seat): [number, number][] => (this.ticks >= CHECKSUM_FRAMES && seat % period === turn ? [[seat, this.checksum(seat)]] : []));
    const hasNews = [inputs, garbage, eliminate, out, targets, choices, checks].some((list) => list.length > 0);

    for (const peer of present) {
      if (!hasNews && peer.sent.clock === clock && peer.sent.heard === peer.clock) continue;
      peer.sent = { clock, heard: peer.clock };
      const theirs = inputs.filter(([seat]) => owners[seat] !== peer.computer);
      // One's own board is further than the host's copy, until it is out.
      const comparable = checks.filter(([seat]) => owners[seat] !== peer.computer || this.isGone(seat));
      const parts = inParts(theirs);
      parts.forEach((part, i) => {
        const [isFirst, isLast] = [i === 0, i === parts.length - 1];
        send({
          type: "play", round, clock, heard: peer.clock,
          garbage: isFirst ? garbage : [],
          inputs: part,
          eliminate: isLast ? eliminate : [], out: isLast ? out : [], targets: isLast ? targets : [], choices: isLast ? choices : [], checks: isLast ? comparable : [],
        }, peer.computer);
      });
    }
  }

  /** One seat's board as far as it has been played here. Comparable between computers at the same frame. */
  checksum(seat: number): number {
    return seatChecksum(this.seats[seat]!, this.rules[seat]!);
  }

  /** The round of a seat in numbers, as far as it has been played here. */
  stats(seat: number): RoundStats {
    return seatStats(this.seats[seat]!, this.rules[seat]!);
  }

  /** The same for those of this computer's seats that a person plays, and null for all others. */
  statsFor(isPerson: (seat: number) => boolean): (RoundStats | null)[] {
    return this.seats.map((_, seat) => (this.isOwn(seat) && isPerson(seat) ? this.stats(seat) : null));
  }

  view(seat: number, withOthers = true): BoardView {
    return viewSeat(this.seats[seat]!, this.rules[seat]!, this.played[seat]!, withOthers);
  }

  views(withOthers: (seat: number) => boolean = () => true): BoardView[] {
    return this.seats.map((_, seat) => this.view(seat, withOthers(seat)));
  }

  /** What happened on all boards since the last call. */
  takeEvents(): MatchEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }
}

/** Throws if a board from another computer has no proper tally. The checksum doesn't cover it. */
function checkTally({ tally }: SeatState): void {
  for (const key of Object.keys(newTally()) as (keyof RoundTally)[]) if (!Number.isSafeInteger(tally[key])) throw new Error(`Bad tally: ${key}`);
}

const copyGroups = (groups: readonly (readonly number[])[]) => groups.map((group) => [...group]);

/** Nearly always one part. After the host's computer was busy for seconds there can be more than fits in a message. */
function inParts(inputs: readonly [number, ...number[]][]): [number, ...number[]][][] {
  const parts: [number, ...number[]][][] = [[]];
  let numbers = 0;
  for (const entry of inputs) {
    if (numbers > 0 && numbers + entry.length > MAX_CODE_NUMBERS) {
      parts.push([]);
      numbers = 0;
    }
    parts.at(-1)!.push(entry);
    numbers += entry.length;
  }
  return parts;
}
