import type { BoardView } from "../core/boardView";
import type { MatchEvent, SeatEvent } from "../core/events";
import type { GarbageDelivery } from "../core/garbage";
import type { MatchSetup } from "../core/match";
import { checksumPlain, clonePlain } from "../core/plainData";
import { refereeSeed, seedsForSeat } from "../core/random";
import { createReferee, finishingGroups, judgeFrame, type RefereeState } from "../core/referee";
import { isFullFinish } from "../core/room/series";
import { createSeat, scheduleGarbage, seatChecksum, seatRules, stepSeat, viewSeat, type SeatReport, type SeatRules, type SeatState } from "../core/seat";
import type { RoundMessage } from "./protocol";

/** How often a computer sends the checksum of its own board. */
export const CHECKSUM_FRAMES = 60;
/** With nothing heard from the other computer for this long, play waits. */
export const MAX_LEAD = 300;

/** What a seat did on one frame: enough, with the frames before it, to play its board again. */
interface PlayedFrame {
  buttons: number;
  garbage: readonly GarbageDelivery[];
}

/** `sentAt` is how many frames the host had played when it sent this. */
type PendingGarbage = GarbageDelivery & { sentAt: number };

const NO_GARBAGE: readonly GarbageDelivery[] = [];

export interface OnlineRoundOptions {
  setup: MatchSetup;
  seed: number;
  /** Counts the rounds of the room. */
  round: number;
  /** The seat played on this computer. */
  ownSeat: number;
  /** The host's computer decides garbage and eliminations. */
  isHost: boolean;
  send(message: RoundMessage): void;
}

/**
 * One round on one computer. Its own seat plays a frame per tick without waiting. The other seat is
 * reproduced from its owner's inputs, usually some frames behind.
 *
 * The host judges a frame once both seats have played it, with the same referee as offline. Garbage goes to
 * its receiver in the host's order. The receiver's computer lets it in at the first frame it hasn't
 * played, and says so with its inputs, so nobody's board is ever rewound.
 *
 * When the copies of a board differ, the host plays it again from the recorded inputs and sends the
 * result. It never takes a board from the guest, who could make one up.
 */
export class OnlineRound {
  /** Null while the round goes on. */
  winners: readonly number[] | null = null;
  /** With the winners, everyone who played, best first and in groups that share a position. */
  result: readonly (readonly number[])[] = [];
  /** Nothing plays here while this is set. What the other computer had already played still arrives. */
  paused = false;
  /** Checksums that didn't match. The board was repaired after each. */
  readonly desyncs: { seat: number; frame: number }[] = [];
  private readonly seats: SeatState[];
  private readonly rules: SeatRules[];
  /** Per seat, how many frames it has played here. */
  private readonly played: number[];
  /** Per seat, garbage from the host that hasn't taken effect, oldest first. */
  private readonly pending: PendingGarbage[][];
  /** Per seat, a board known to be right, and everything played since then. */
  private readonly bases: { frame: number; state: SeatState }[];
  private readonly history: PlayedFrame[][];
  private checksumsHeard = 0;
  /** The guest waits for the host's board to be sent. */
  private askedForState = false;
  /** The frame of the guest's last request for the host's board. */
  private lastRequest = -CHECKSUM_FRAMES;
  /** How many of this computer's frames the other one had received when it last played. */
  private theyKnow = 0;
  private readonly referee: RefereeState | null;
  /** Per seat, reports the host hasn't judged. The first is for frame `judged`. */
  private readonly reports: SeatReport[][];
  private judged = 0;
  private events: MatchEvent[] = [];
  /** Null until the other computer's first inputs. */
  private theirLead: number | null = null;
  private sinceHeld = 0;

  constructor(private readonly options: OnlineRoundOptions) {
    const { setup, seed, isHost } = options;
    this.seats = setup.seats.map(({ board }, seat) => createSeat(board, seedsForSeat(seed, 0, seat)));
    this.rules = setup.seats.map((_, seat) => seatRules(setup, seat));
    this.played = setup.seats.map(() => 0);
    this.pending = setup.seats.map(() => []);
    this.reports = setup.seats.map(() => []);
    this.bases = this.seats.map((state) => ({ frame: 0, state: clonePlain(state) }));
    this.history = setup.seats.map(() => []);
    this.referee = isHost ? createReferee(setup, refereeSeed(seed, 0)) : null;
  }

  private get otherSeat(): number {
    return 1 - this.options.ownSeat;
  }

  /** Frames this computer's own seat has played. */
  get ownFrame(): number {
    return this.played[this.options.ownSeat]!;
  }

  framesPlayed(seat: number): number {
    return this.played[seat]!;
  }

  private get lead(): number {
    return this.ownFrame - this.played[this.otherSeat]!;
  }

  /** Play has stopped because nothing arrives from the other computer. */
  get isWaiting(): boolean {
    return this.winners === null && !this.paused && this.lead >= MAX_LEAD;
  }

  /** One sixtieth of a second. `buttons` is asked only if the own seat plays a frame. Returns whether it did. */
  tick(buttons: () => number): boolean {
    if (this.winners || this.paused || this.lead >= MAX_LEAD || this.holdsBack()) return false;
    const { ownSeat, round, send } = this.options;
    const frame = this.ownFrame;
    if (frame > 0 && frame % CHECKSUM_FRAMES === 0) {
      send({ type: "checksum", round, seat: ownSeat, frame, value: this.checksum(ownSeat) });
    }
    const due = this.pending[ownSeat]!.findIndex((delivery) => delivery.frame > frame);
    const garbage = due < 0 ? this.pending[ownSeat]!.length : due;
    const mask = buttons();
    this.play(ownSeat, mask, garbage);
    send({ type: "inputs", round, seat: ownSeat, from: frame, buttons: [mask], garbage: [garbage], lead: this.lead });
    this.judge();
    return true;
  }

  /**
   * Both computers see the other one late by the same delay, so half the difference between their leads is
   * how far this one is really ahead. Then it skips a frame now and again until the other has caught up.
   */
  private holdsBack(): boolean {
    if (this.theirLead === null) return false;
    this.sinceHeld++;
    const ahead = (this.lead - this.theirLead) / 2;
    const every = ahead >= 30 ? 3 : ahead >= 2 ? 15 : Infinity;
    if (this.sinceHeld < every) return false;
    this.sinceHeld = 0;
    return true;
  }

  /** Takes a message of this round from the other computer. False if it can't be right. */
  receive(message: RoundMessage): boolean {
    if (message.type === "inputs") return this.receiveInputs(message);
    if (message.type === "checksum") {
      const { seat, frame, value } = message;
      if (seat !== this.otherSeat || frame !== this.played[seat]) return false;
      if (++this.checksumsHeard > Math.floor(frame / CHECKSUM_FRAMES) + 1) return false;
      if (value !== this.checksum(seat) && !this.askedForState) this.fellOut(seat, frame);
      return true;
    }
    if (message.type === "outOfStep") {
      const { seat, frame } = message;
      if (!this.referee || seat !== this.options.ownSeat || frame > this.ownFrame || frame < this.lastRequest + CHECKSUM_FRAMES) return false;
      this.lastRequest = frame;
      this.fellOut(seat, frame);
      return true;
    }
    if (this.referee) return false;
    if (message.type === "state") return this.adopt(message.seat, message.frame, message.state);
    if (message.type === "roundOver") {
      if (!isFullFinish(message.finish, this.seats.length)) return false;
      this.finish(message.finish);
      return true;
    }
    const { seat, units, frame, readyFrame } = message;
    if (!this.pending[seat]) return false;
    this.pending[seat].push({ seat, units, frame, readyFrame, sentAt: 0 });
    this.events.push({ type: "garbageSent", seat: 1 - seat, to: seat, units });
    return true;
  }

  private receiveInputs({ seat, from, buttons, garbage, lead }: Extract<RoundMessage, { type: "inputs" }>): boolean {
    if (seat !== this.otherSeat || from !== this.played[seat] || garbage.length !== buttons.length) return false;
    // It stops at MAX_LEAD past what it knows of this seat, which is never more than was played here.
    const end = from + buttons.length;
    if (end > this.ownFrame + MAX_LEAD) return false;
    // So `lead` also tells which of this computer's messages had arrived there.
    const knows = Math.min(end - lead, this.ownFrame);
    if (lead > MAX_LEAD || knows < this.theyKnow) return false;
    for (const [i, mask] of buttons.entries()) {
      const taken = this.pending[seat]!.slice(0, garbage[i]);
      if (taken.length !== garbage[i] || taken.some((delivery) => delivery.frame > from + i)) return false;
      this.play(seat, mask, garbage[i]!);
    }
    // Garbage that had arrived must have been let in. Someone who denies hearing of it runs into MAX_LEAD.
    if (this.referee && this.pending[seat]!.some((delivery) => delivery.frame < end && delivery.sentAt < knows)) return false;
    this.theyKnow = knows;
    this.theirLead = end - knows;
    this.judge();
    return true;
  }

  private play(seat: number, buttons: number, garbage: number): void {
    const frame = this.played[seat]!;
    const played = { buttons, garbage: garbage > 0 ? this.pending[seat]!.splice(0, garbage) : NO_GARBAGE };
    const report = this.advance(this.seats[seat]!, seat, frame, played, (event) => this.events.push({ ...event, seat }));
    this.history[seat]!.push(played);
    this.played[seat] = frame + 1;
    if (this.referee && !this.winners) this.reports[seat]!.push(report);
  }

  private advance(state: SeatState, seat: number, frame: number, { buttons, garbage }: PlayedFrame, emit: (event: SeatEvent) => void): SeatReport {
    for (const delivery of garbage) {
      scheduleGarbage(state, { ...delivery, frame, readyFrame: Math.max(delivery.readyFrame ?? frame, frame) });
    }
    return stepSeat(state, this.rules[seat]!, frame, buttons, emit);
  }

  /** The two copies of a board differ. The host settles it, whichever of them is wrong. */
  private fellOut(seat: number, frame: number): void {
    this.desyncs.push({ seat, frame });
    const { round, send } = this.options;
    if (!this.referee) {
      this.askedForState = true;
      send({ type: "outOfStep", round, seat, frame });
      return;
    }
    this.playAgain(seat);
    const base = this.bases[seat]!;
    send({ type: "state", round, seat, frame: base.frame, state: base.state });
  }

  /** Rebuilds a board from what was played. What the host hasn't judged yet is then judged by the right board. */
  private playAgain(seat: number): void {
    const base = this.bases[seat]!;
    const state = clonePlain(base.state);
    const reports = this.history[seat]!.map((played, i) => this.advance(state, seat, base.frame + i, played, () => {}));
    if (!this.winners) {
      const unjudged = Math.max(this.judged, base.frame);
      this.reports[seat]!.splice(unjudged - this.judged, Infinity, ...reports.slice(unjudged - base.frame));
    }
    this.seats[seat] = state;
    this.bases[seat] = { frame: this.played[seat]!, state: clonePlain(state) };
    this.history[seat] = [];
  }

  /** Takes over a board from the host. What was played here since then is played again on it. */
  private adopt(seat: number, frame: number, sent: object): boolean {
    const base = this.bases[seat];
    if (!base || frame < base.frame || frame > this.played[seat]!) return false;
    if (seat === this.otherSeat) this.askedForState = false;
    const since = this.history[seat]!.slice(frame - base.frame);
    const state = clonePlain(sent) as SeatState;
    try {
      since.forEach((played, i) => this.advance(state, seat, frame + i, played, () => {}));
      // A board that isn't one fails here, before it can do harm.
      checksumPlain(state);
      viewSeat(state, this.rules[seat]!, this.played[seat]!);
    } catch {
      return false;
    }
    this.seats[seat] = state;
    this.bases[seat] = { frame, state: sent as SeatState };
    this.history[seat] = since;
    return true;
  }

  private judge(): void {
    if (!this.referee) return;
    const { setup, round, send } = this.options;
    while (!this.winners && this.reports.every((waiting) => waiting.length > 0)) {
      const reports = this.reports.map((waiting) => waiting.shift()!);
      const ruling = judgeFrame(this.referee, setup, this.judged++, reports, (seat) => this.played[seat]!);
      for (const delivery of ruling.deliveries) {
        const { seat, units, frame, readyFrame = frame } = delivery;
        this.pending[seat]!.push({ ...delivery, sentAt: this.ownFrame });
        send({ type: "garbage", round, seat, units, frame, readyFrame });
      }
      for (const attack of ruling.sent) this.events.push({ type: "garbageSent", ...attack });
      if (!ruling.winners) continue;
      const finish = finishingGroups(ruling.winners, this.referee.eliminations);
      this.finish(finish);
      send({ type: "roundOver", round, finish });
    }
  }

  private finish(result: readonly (readonly number[])[]): void {
    if (this.winners) return;
    this.result = result;
    this.winners = [...result[0]!];
    this.events.push({ type: "roundOver", winners: [...this.winners], finish: result.map((group) => [...group]) });
  }

  /** One seat's board as far as it has been played here. Comparable between computers at the same frame. */
  checksum(seat: number): number {
    return seatChecksum(this.seats[seat]!, this.rules[seat]!);
  }

  view(seat: number): BoardView {
    return viewSeat(this.seats[seat]!, this.rules[seat]!, this.played[seat]!);
  }

  views(): BoardView[] {
    return this.seats.map((_, seat) => this.view(seat));
  }

  /** What happened on both boards since the last call. */
  takeEvents(): MatchEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }
}
