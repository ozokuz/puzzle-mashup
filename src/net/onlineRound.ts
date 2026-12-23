import type { BoardView } from "../core/boardView";
import type { MatchEvent } from "../core/events";
import type { GarbageDelivery } from "../core/garbage";
import type { MatchSetup } from "../core/match";
import { checksumPlain } from "../core/plainData";
import { seedsForSeat } from "../core/random";
import { createReferee, judgeFrame, type RefereeState } from "../core/referee";
import { createSeat, seatRules, stepSeat, viewSeat, type SeatReport, type SeatRules, type SeatState } from "../core/seat";
import type { RoundMessage } from "./protocol";

/** How often a computer sends the checksum of its own board. */
export const CHECKSUM_FRAMES = 60;
/** With nothing heard from the other computer for this long, play waits. */
export const MAX_LEAD = 300;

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
 */
export class OnlineRound {
  /** Null while the round goes on. */
  winners: readonly number[] | null = null;
  /** Nothing plays here while this is set. What the other computer had already played still arrives. */
  paused = false;
  /** Checksums that didn't match. */
  readonly desyncs: { seat: number; frame: number }[] = [];
  private readonly seats: SeatState[];
  private readonly rules: SeatRules[];
  /** Per seat, how many frames it has played here. */
  private readonly played: number[];
  /** Per seat, garbage from the host that hasn't taken effect, oldest first. */
  private readonly pending: GarbageDelivery[][];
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
    this.referee = isHost ? createReferee(setup) : null;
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
      if (value !== this.checksum(seat)) this.desyncs.push({ seat, frame });
      return true;
    }
    if (this.referee) return false;
    if (message.type === "roundOver") {
      if (message.winners.length === 0 || message.winners.some((seat) => !this.seats[seat])) return false;
      this.finish(message.winners);
      return true;
    }
    const { seat, units, frame, readyFrame } = message;
    if (!this.pending[seat]) return false;
    this.deliver({ seat, units, frame, readyFrame });
    this.events.push({ type: "garbageSent", seat: 1 - seat, to: seat, units });
    return true;
  }

  private receiveInputs({ seat, from, buttons, garbage, lead }: Extract<RoundMessage, { type: "inputs" }>): boolean {
    if (seat !== this.otherSeat || from !== this.played[seat] || garbage.length !== buttons.length) return false;
    // It stops at MAX_LEAD past what it knows of this seat, which is never more than was played here.
    if (from + buttons.length > this.ownFrame + MAX_LEAD) return false;
    for (const [i, mask] of buttons.entries()) {
      const taken = this.pending[seat]!.slice(0, garbage[i]);
      if (taken.length !== garbage[i] || taken.some((delivery) => delivery.frame > from + i)) return false;
      this.play(seat, mask, garbage[i]!);
    }
    this.theirLead = lead;
    this.judge();
    return true;
  }

  private play(seat: number, buttons: number, garbage: number): void {
    const frame = this.played[seat]!;
    const state = this.seats[seat]!;
    for (const { units, readyFrame = frame } of this.pending[seat]!.splice(0, garbage)) {
      state.scheduled.push({ units, frame, readyFrame: Math.max(readyFrame, frame) });
    }
    const report = stepSeat(state, this.rules[seat]!, frame, buttons, (event) => this.events.push({ ...event, seat }));
    this.played[seat] = frame + 1;
    if (this.referee && !this.winners) this.reports[seat]!.push(report);
  }

  private judge(): void {
    if (!this.referee) return;
    const { setup, round, send } = this.options;
    while (!this.winners && this.reports.every((waiting) => waiting.length > 0)) {
      const reports = this.reports.map((waiting) => waiting.shift()!);
      const ruling = judgeFrame(this.referee, setup, this.judged++, reports, (seat) => this.played[seat]!);
      for (const delivery of ruling.deliveries) {
        const { seat, units, frame, readyFrame = frame } = delivery;
        this.deliver(delivery);
        send({ type: "garbage", round, seat, units, frame, readyFrame });
      }
      for (const attack of ruling.sent) this.events.push({ type: "garbageSent", ...attack });
      if (!ruling.winners) continue;
      this.finish(ruling.winners);
      send({ type: "roundOver", round, winners: [...ruling.winners] });
    }
  }

  private deliver(delivery: GarbageDelivery): void {
    this.pending[delivery.seat]!.push(delivery);
  }

  private finish(winners: readonly number[]): void {
    if (this.winners) return;
    this.winners = [...winners];
    this.events.push({ type: "roundOver", winners: [...winners] });
  }

  /** One seat's board as far as it has been played here. Comparable between computers at the same frame. */
  checksum(seat: number): number {
    return checksumPlain({ ...this.seats[seat]!, scheduled: [] });
  }

  view(seat: number): BoardView {
    return viewSeat(this.seats[seat]!, this.options.setup.seats[seat]!.board, this.played[seat]!);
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
