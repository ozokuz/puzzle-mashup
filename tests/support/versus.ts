import type { BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import type { GameMode } from "../../src/core/gameModes";
import type { MatchEvent } from "../../src/core/events";
import { createMatch, restoreMatch, type Match, type MatchSetup } from "../../src/core/match";
import { DEFAULT_TUNING, type MatchTuning } from "../../src/core/tuning";
import { Button } from "./drive";

const base = "....##....";
export const start = (gameMode: GameMode, rows: string[], pieces: string): BoardSetup => ({
  gameMode, rulePreset: "modern", start: { rows, pieces },
});

/** Tetra: turn, then drop, for a quad (24 units). It isn't a perfect clear. */
export const QUAD = start("tetra", [...Array<string>(4).fill("#####.####"), base], "IOOO");
/** Tetra: drop for a double (6 units). */
export const DOUBLE = start("tetra", ["####..####", "####..####", base], "OOOO");
export const EMPTY_TETRA = start("tetra", [], "OOOO");
/** Blob: drop for a two-link chain, which sends 5 units with its second link. */
export const TWO_CHAIN = start("blob", ["B.....", "RR....", "BBB..Y"], "RRYGYGYG");
export const EMPTY_BLOB = start("blob", [], "RGRGRGRG");

/** Two boards against each other, by frame. */
export class VersusDriver {
  match: Match;
  readonly events: MatchEvent[] = [];

  constructor(a: BoardSetup, b: BoardSetup, tuning: Partial<MatchTuning> = {}, seed = 1) {
    const setup: MatchSetup = { matchType: "versus", seats: [{ board: a }, { board: b }], tuning: { ...DEFAULT_TUNING, ...tuning } };
    this.match = createMatch(setup, seed);
  }

  /** Pretends the round has been going on for this long. */
  skipTo(frame: number): this {
    const saved = this.match.save();
    saved.state.round.frame = frame;
    this.match = restoreMatch(saved);
    return this;
  }

  frames(count: number, ...buttons: number[]): this {
    for (let i = 0; i < count; i++) this.events.push(...this.match.step(buttons));
    return this;
  }

  /** Puts garbage in front of a seat that may land at once. */
  give(seat: number, units: number): this {
    this.events.push(...this.match.step([], [{ seat, units, frame: this.match.roundFrame }]));
    return this;
  }

  /** Everyone named drops on the same frame, the second one. A quad's piece is turned first. */
  drop(...seats: number[]): this {
    const press = (button: number) => [0, 1].map((seat) => (seats.includes(seat) ? button : 0));
    const turns = [0, 1].map((seat) => (seats.includes(seat) && this.hasQuad(seat) ? Button.RotateCw : 0));
    return this.frames(1, ...turns).frames(1, ...press(Button.HardDrop));
  }

  until(done: () => boolean, limit = 2000): number {
    for (let i = 0; i <= limit; i++) {
      if (done()) return i;
      this.frames(1);
    }
    throw new Error("It never happened");
  }

  private hasQuad(seat: number): boolean {
    return this.match.setup.seats[seat]!.board.start?.pieces === QUAD.start!.pieces;
  }

  view(seat: number): BoardView {
    return this.match.view(seat);
  }

  /** What each seat has waiting once the next frame begins, which is when an attack reaches it. */
  get waiting(): number[] {
    const next = restoreMatch(this.match.save());
    next.step([]);
    return next.views().map((view) => view.waitingGarbage);
  }

  of<T extends MatchEvent["type"]>(type: T, seat: number): Extract<MatchEvent, { type: T }>[] {
    return this.events.filter((e): e is Extract<MatchEvent, { type: T }> => e.type === type && "seat" in e && e.seat === seat);
  }
}
