import { builtBoards, type GameBoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";
import { GAME_MODES, type GameMode, type RulePreset } from "../../src/core/gameModes";
import { createMatch, restoreMatch, type Match, type MatchSetup, type SeatSetup } from "../../src/core/match";
import { DEFAULT_TUNING, type MatchTuning } from "../../src/core/tuning";
import { testDeterminism } from "./determinism";

export function swapSeat([board, ...otherBoards]: readonly GameBoardSetup[]): SeatSetup {
  return { board: board!, otherBoards };
}

export const swapSetup = (seats: readonly (readonly GameBoardSetup[])[], swapFrames: number): MatchSetup => ({
  matchType: "swap", swapFrames, seats: seats.map(swapSeat),
});

export const game = (gameMode: GameMode, rows?: string[], pieces = "", rulePreset: RulePreset = "modern"): GameBoardSetup => ({
  gameMode, rulePreset, ...(rows && { start: { rows, pieces } }),
});

/** Every set of 2 to 4 games, 11 in all. */
export function gameSets(): GameMode[][] {
  const sets = Array.from({ length: 2 ** GAME_MODES.length }, (_, bits) => GAME_MODES.filter((_, i) => bits & (1 << i)));
  return sets.filter((games) => games.length >= 2);
}

/** The set in a given order, so that every game comes first and last somewhere. Presets alternate. */
export function boardsFor(games: readonly GameMode[], turn: number): GameBoardSetup[] {
  return games.map((_, i) => {
    const gameMode = games[(i + turn) % games.length]!;
    const presets = builtBoards().filter((board) => board.gameMode === gameMode);
    return presets[(i + turn) % presets.length]!;
  });
}

/** Seats with several boards, by frame. The first seat is the one tests look at. */
export class SwapDriver {
  match: Match;
  readonly events: MatchEvent[] = [];

  constructor(seats: readonly (readonly GameBoardSetup[])[], public interval = 100_000, tuning: Partial<MatchTuning> = {}) {
    this.match = createMatch({ ...swapSetup(seats, interval), tuning: { ...DEFAULT_TUNING, ...tuning } }, 1);
  }

  frames(count: number, ...buttons: number[]): this {
    for (let i = 0; i < count; i++) this.events.push(...this.match.step(buttons));
    return this;
  }

  /** One frame held, one frame not. */
  tap(button: number): this {
    return this.frames(1, button).frames(1);
  }

  /** Plays up to a swap, which the next frame begins with. */
  toSwap(...buttons: number[]): this {
    do this.frames(1, ...buttons);
    while (this.match.roundFrame % this.interval !== 0);
    return this;
  }

  /** From now on the interval is this long, and the coming frame is this many frames after the start of a turn. */
  retime(interval: number, turn: number, frame = 0): this {
    const saved = this.match.save();
    saved.setup.swapFrames = this.interval = interval;
    saved.state.round.frame = turn * interval + frame;
    this.match = restoreMatch(saved);
    return this;
  }

  /** Swaps to the board of this turn on the coming frame, and stays there for 50 seconds. The round stays under the 3 minutes after which it speeds up. */
  swapNow(turn: number): this {
    return this.retime(3000, turn);
  }

  /** Plays until every board that was left is at rest. */
  settle(seat = 0): this {
    const isBusy = () => this.match.save().state.round.seats[seat]!.swap!.left.some((left) => left?.busy);
    do this.frames(1);
    while (isBusy() && this.match.roundFrame % this.interval < 2900);
    if (isBusy() || !this.view(seat).alive) throw new Error("It never came to rest");
    return this;
  }

  /** Garbage from nobody that may land at once. */
  give(seat: number, units: number): this {
    this.events.push(...this.match.step([], [{ seat, units, frame: this.match.roundFrame }]));
    return this;
  }

  view(seat = 0): BoardView {
    return this.match.view(seat);
  }

  /** One of a seat's boards, by the order chosen. */
  board(index: number, seat = 0): BoardView {
    const view = this.view(seat);
    const { active, others } = view.swap!;
    return index === active ? view : others[(index - active + others.length) % (others.length + 1)]!;
  }

  of<T extends MatchEvent["type"]>(type: T, board?: number, seat = 0): Extract<MatchEvent, { type: T }>[] {
    return this.events.filter((e): e is Extract<MatchEvent, { type: T }> =>
      e.type === type && "seat" in e && e.seat === seat && (board === undefined || ("board" in e && e.board === board)));
  }
}

const PARTS = 3;

/**
 * Every set of games, each player with another order and other presets. Once at the shortest interval, and once
 * at one so short that boards are still busy when they come back. Files in swapSets/ take a part each, so that they run side by side.
 */
export function testGameSets(part: number): void {
  testDeterminism(
    gameSets()
      .filter((_, i) => i % PARTS === part)
      .flatMap((games) => [600, 70].map((interval): [string, MatchSetup] => [
        `${games.join(" + ")}, every ${interval} frames`, swapSetup([boardsFor(games, 0), boardsFor(games, 1)], interval),
      ])),
    5,
  );
}
