import type { BoardSetup } from "./board";
import type { BoardView } from "./boardView";
import { ALL_BUTTONS } from "./buttons";
import type { MatchEvent } from "./events";
import type { GarbageDelivery } from "./garbage";
import { checksumPlain, clonePlain } from "./plainData";
import { seedsForSeat } from "./random";
import { createSeat, stepSeat, viewSeat, type SeatState } from "./seat";

export const FRAMES_PER_SECOND = 60;

export interface SeatSetup {
  board: BoardSetup;
}

/** Fixed for the whole match. */
export interface MatchSetup {
  matchType: "versus";
  seats: SeatSetup[];
}

export type MatchPhase = "playing" | "finished";

/** Plain integer data: safe to clone, send as JSON and checksum. */
export interface MatchState {
  phase: MatchPhase;
  round: { index: number; frame: number; seats: SeatState[] };
  winners: number[];
}

export interface SavedMatch {
  setup: MatchSetup;
  seed: number;
  state: MatchState;
}

/**
 * The core's main interface. The same setup, seed, buttons and garbage always give the same match.
 * Today a match is one round.
 */
export class Match {
  private constructor(
    readonly setup: MatchSetup,
    readonly seed: number,
    private state: MatchState,
  ) {}

  static create(setup: MatchSetup, seed: number): Match {
    if (setup.seats.length < 1) throw new Error("A match needs at least one seat");
    const ownSetup = clonePlain(setup);
    const seats = ownSetup.seats.map((seat, i) => createSeat(seat.board, seedsForSeat(seed, 0, i)));
    return new Match(ownSetup, seed >>> 0, { phase: "playing", round: { index: 0, frame: 0, seats }, winners: [] });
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

  /**
   * Plays one frame. `buttons` holds one mask per seat. `garbage` may be stamped for this frame or a
   * later one, never for a frame already played.
   */
  step(buttons: readonly number[], garbage: readonly GarbageDelivery[] = []): MatchEvent[] {
    if (this.state.phase !== "playing") return [];
    const { round } = this.state;
    const events: MatchEvent[] = [];

    for (const { seat, units, frame } of garbage) {
      const target = round.seats[seat];
      if (!target) throw new Error(`No seat ${seat}`);
      if (frame < round.frame) throw new Error(`Garbage for frame ${frame} came after frame ${round.frame - 1} was played`);
      if (!Number.isSafeInteger(units) || units <= 0) throw new Error(`Bad garbage amount: ${units}`);
      target.scheduled.push({ units, frame });
    }

    const aliveBefore = round.seats.flatMap((seat, i) => (seat.toppedOutFrame < 0 ? [i] : []));
    round.seats.forEach((seat, i) =>
      stepSeat(seat, this.setup.seats[i]!.board, round.frame, (buttons[i] ?? 0) & ALL_BUTTONS, (event) =>
        events.push({ ...event, seat: i }),
      ),
    );
    round.frame++;

    // The last player standing wins. Alone, play goes on until the top-out. Falling together is a shared win.
    const alive = aliveBefore.filter((i) => round.seats[i]!.toppedOutFrame < 0);
    if (alive.length === 0 || (alive.length === 1 && round.seats.length > 1)) {
      this.state.winners = round.seats.length === 1 ? [] : alive.length === 1 ? alive : aliveBefore;
      this.state.phase = "finished";
      events.push({ type: "roundOver", winners: [...this.state.winners] });
    }
    return events;
  }

  view(seat: number): BoardView {
    return viewSeat(this.seat(seat), this.setup.seats[seat]!.board);
  }

  views(): BoardView[] {
    return this.setup.seats.map((_, i) => this.view(i));
  }

  /**
   * Over the whole match, or over one seat for comparing a single board between computers. Garbage
   * stamped for a later frame is left out, because computers may hear of it at different times.
   */
  checksum(seat?: number): number {
    const played = (s: SeatState): SeatState => ({ ...s, scheduled: [] });
    if (seat !== undefined) return checksumPlain(played(this.seat(seat)));
    const { round } = this.state;
    return checksumPlain({ ...this.state, round: { ...round, seats: round.seats.map(played) } });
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
