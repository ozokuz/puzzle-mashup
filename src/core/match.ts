import type { BoardSetup, GameBoardSetup } from "./board";
import type { BoardView } from "./boardView";
import { ALL_BUTTONS } from "./buttons";
import type { MatchEvent, SeatEvent } from "./events";
import type { GarbageDelivery } from "./garbage";
import { isHandling, type Handling } from "./handling";
import { checksumPlain, clonePlain } from "./plainData";
import { refereeSeed, seedsForSeat } from "./random";
import { comparableReferee, createReferee, finishingGroups, judgeFrame, type Elimination, type RefereeState } from "./referee";
import { attackersOf, comparableSeat, createSeat, eliminateSeat, scheduleGarbage, seatChecksum, seatRules, seatStats, stepSeat, viewSeat, type OrderedElimination, type SeatRules, type SeatState } from "./seat";
import type { RoundStats } from "./roundStats";
import { checkBoards } from "./swap";
import { isTargetingChoice, type TargetingChoice, type TargetingInput } from "./targeting";
import type { MatchTuning } from "./tuning";

export const MATCH_TYPES = ["versus", "swap", "fusion"] as const;
/** Versus gives each player one game mode, Swap several in turn, and Fusion a combination of them. */
export type MatchType = (typeof MATCH_TYPES)[number];

export { FRAMES_PER_SECOND } from "./longRounds";
/** GDD 5.1. */
export const MAX_SEATS = 99;

export interface SeatSetup {
  /** In Swap, the board that comes first. */
  board: BoardSetup;
  /** Only in Swap: the 1–3 boards after it, in the order they take turns. Each has another game. */
  otherBoards?: GameBoardSetup[];
  /** How this player's falling pieces answer the buttons. Left out for CPUs, who play by the times of each game's rules. */
  handling?: Handling;
}

/** Fixed for the whole match. */
export interface MatchSetup {
  matchType: MatchType;
  /** 1 to `MAX_SEATS`. */
  seats: SeatSetup[];
  /** Only in Swap, and always there: frames from one swap to the next, the same for everyone. */
  swapFrames?: number;
  /** The host's garbage settings. Left out, they are the defaults. */
  tuning?: MatchTuning;
}

export type MatchPhase = "playing" | "finished";

/** Garbage sent to a seat on `frame` that takes effect there on the later frame `arrives`, instead of on the next one. */
export interface LateGarbage {
  seat: number;
  frame: number;
  arrives: number;
}

/** Plain integer data: safe to clone, send as JSON and checksum. */
export interface MatchState {
  phase: MatchPhase;
  /** `index` is always 0. It stays in here because recorded checksums cover it. */
  round: { index: number; frame: number; seats: SeatState[]; referee: RefereeState };
  winners: number[];
}

export interface SavedMatch {
  setup: MatchSetup;
  seed: number;
  state: MatchState;
}

/**
 * The core's main interface. The same setup, seed, buttons and garbage always give the same match.
 * It plays one round. `MatchSeries` in room/series.ts strings rounds into the match that players see.
 */
export class Match {
  private readonly rules: SeatRules[];

  private constructor(
    readonly setup: MatchSetup,
    readonly seed: number,
    private state: MatchState,
  ) {
    this.rules = setup.seats.map((_, seat) => seatRules(setup, seat));
  }

  static create(setup: MatchSetup, seed: number): Match {
    if (setup.seats.length < 1) throw new Error("A match needs at least one seat");
    if (setup.seats.length > MAX_SEATS) throw new Error(`A match has at most ${MAX_SEATS} seats, not ${setup.seats.length}`);
    checkBoards(setup);
    for (const { handling } of setup.seats) if (handling && !isHandling(handling)) throw new Error(`Bad handling: ${JSON.stringify(handling)}`);
    const ownSetup = clonePlain(setup);
    const seats = ownSetup.seats.map((seat, i) => createSeat(seat, seedsForSeat(seed, 0, i)));
    const referee = createReferee(ownSetup, refereeSeed(seed, 0));
    return new Match(ownSetup, seed >>> 0, { phase: "playing", round: { index: 0, frame: 0, seats, referee }, winners: [] });
  }

  static restore(saved: SavedMatch): Match {
    const { setup, seed, state } = clonePlain(saved);
    return new Match(setup, seed, state);
  }

  get phase(): MatchPhase {
    return this.state.phase;
  }

  /** The frame the next step will play. */
  get roundFrame(): number {
    return this.state.round.frame;
  }

  get winners(): readonly number[] {
    return this.state.winners;
  }

  /** Per seat, who its next attack goes to. -1 for a seat that is out or has no opponent. */
  get targets(): readonly number[] {
    return this.state.round.referee.targets;
  }

  /** Per seat, how its targets are chosen. Specific-player targeting turns into Random when that player falls. */
  get choices(): readonly TargetingChoice[] {
    return this.state.round.referee.choices;
  }

  /** The living opponents whose garbage waits for this seat. */
  attackers(seat: number): number[] {
    const { alive } = this.state.round.referee;
    return alive[seat] ? attackersOf(this.seat(seat)).filter((from) => alive[from]) : [];
  }

  /** Who fell on which frame, in order. The winner of a round isn't among them, unless the last players fell together. */
  get eliminations(): readonly Elimination[] {
    return this.state.round.referee.eliminations;
  }

  /**
   * Plays one frame. `buttons` holds one mask per seat. `garbage` from outside the
   * match may be stamped for this frame or a later one, never for a frame already played.
   * `targeting` has what players chose on this frame, at most once each. `eliminations` are
   * those who fall on this frame by order. They don't play it. `late` is for playing an online round again, where a
   * receiver could have played on before garbage reached them.
   */
  step(
    buttons: readonly number[],
    garbage: readonly GarbageDelivery[] = [],
    targeting: readonly TargetingInput[] = [],
    eliminations: readonly OrderedElimination[] = [],
    late: readonly LateGarbage[] = [],
  ): MatchEvent[] {
    if (this.state.phase !== "playing") return [];
    const { round } = this.state;
    const events: MatchEvent[] = [];

    this.accept(garbage);
    const choices = this.choicesOf(targeting);
    for (const { seat, frame } of eliminations) {
      if (frame !== round.frame) throw new Error(`An elimination for frame ${frame} came on frame ${round.frame}`);
      this.seat(seat);
    }
    const reports = round.seats.map((seat, i) => {
      const emit = (event: SeatEvent) => events.push({ ...event, seat: i });
      if (eliminations.some((order) => order.seat === i)) return eliminateSeat(seat, round.frame, emit);
      return stepSeat(seat, this.rules[i]!, round.frame, (buttons[i] ?? 0) & ALL_BUTTONS, emit);
    });
    const { deliveries, sent, winners } = judgeFrame(round.referee, this.setup, round.frame, reports, (seat) => late.find((own) => own.seat === seat)?.arrives ?? round.frame + 1, choices);
    round.frame++;
    this.accept(deliveries);
    for (const attack of sent) {
      this.seat(attack.seat).tally.sent += attack.units;
      events.push({ type: "garbageSent", ...attack });
    }
    if (winners) {
      this.state.winners = winners;
      this.state.phase = "finished";
      events.push({ type: "roundOver", winners: [...winners], finish: finishingGroups(winners, round.referee.eliminations) });
    }
    return events;
  }

  private accept(garbage: readonly GarbageDelivery[]): void {
    const { round } = this.state;
    for (const delivery of garbage) {
      const { seat, from, units, frame } = delivery;
      if (frame < round.frame) throw new Error(`Garbage for frame ${frame} came after frame ${round.frame - 1} was played`);
      if (!Number.isSafeInteger(units) || units <= 0) throw new Error(`Bad garbage amount: ${units}`);
      if (from !== undefined && !round.seats[from]) throw new Error(`Garbage from seat ${from}, which isn't there`);
      scheduleGarbage(this.seat(seat), delivery);
    }
  }

  private choicesOf(targeting: readonly TargetingInput[]): Map<number, TargetingChoice> {
    const choices = new Map<number, TargetingChoice>();
    for (const { seat, frame, choice } of targeting) {
      if (frame !== this.roundFrame) throw new Error(`A targeting choice for frame ${frame} came on frame ${this.roundFrame}`);
      this.seat(seat);
      if (choices.has(seat)) throw new Error(`Seat ${seat} made two targeting choices on frame ${frame}`);
      if (!isTargetingChoice(choice, seat, this.setup.seats.length)) throw new Error(`Seat ${seat} can't target ${choice}`);
      choices.set(seat, choice);
    }
    return choices;
  }

  view(seat: number, withOthers = true): BoardView {
    return viewSeat(this.seat(seat), this.rules[seat]!, this.roundFrame, withOthers);
  }

  /** The seat's round in numbers, for the HUD. */
  stats(seat: number): RoundStats {
    return seatStats(this.seat(seat), this.rules[seat]!);
  }

  /** `withOthers` says for which seats Swap's other boards are included. Left out, for all. */
  views(withOthers: (seat: number) => boolean = () => true): BoardView[] {
    return this.setup.seats.map((_, i) => this.view(i, withOthers(i)));
  }

  /**
   * Over the whole match, or over one seat for comparing a single board between computers. Garbage
   * stamped for a later frame is left out, because computers may hear of it at different times.
   */
  checksum(seat?: number): number {
    if (seat !== undefined) return seatChecksum(this.seat(seat), this.rules[seat]!);
    const { round } = this.state;
    return checksumPlain({ ...this.state, round: { ...round, seats: round.seats.map((s, i) => comparableSeat(s, this.rules[i]!)), referee: comparableReferee(round.referee) } });
  }

  save(): SavedMatch {
    return clonePlain({ setup: this.setup, seed: this.seed, state: this.state });
  }

  private seat(index: number): SeatState {
    const seat = this.state.round.seats[index];
    if (!seat) throw new Error(`No seat ${index}`);
    return seat;
  }
}

export const createMatch = Match.create;
export const restoreMatch = Match.restore;
