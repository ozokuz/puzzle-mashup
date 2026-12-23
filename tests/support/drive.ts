import { Button } from "../../src/core/buttons";
import { createMatch, type Match, type MatchSetup } from "../../src/core/match";
import type { MatchEvent } from "../../src/core/events";
import type { BoardView } from "../../src/core/boardView";
import type { PreparedBoard } from "../../src/core/board";
import type { GameMode, RulePreset } from "../../src/core/gameModes";

export { Button };

export function solo(gameMode: GameMode, rulePreset: RulePreset, start?: PreparedBoard): MatchSetup {
  return {
    matchType: "versus",
    seats: [{ board: { gameMode, rulePreset, ...(start ? { start } : {}) } }],
  };
}

export const soloTetra = (rulePreset: RulePreset, start?: PreparedBoard) => solo("tetra", rulePreset, start);

/** Drives one seat by frame, collecting events. */
export class SoloDriver {
  readonly match: Match;
  readonly events: MatchEvent[] = [];

  constructor(start?: PreparedBoard, seed = 1, rulePreset: RulePreset = "classic", gameMode: GameMode = "tetra") {
    this.match = createMatch(solo(gameMode, rulePreset, start), seed);
  }

  /** Runs frames with the same buttons held. Garbage units take effect on the first of them. */
  frames(count: number, buttons = 0, garbageUnits = 0): this {
    for (let i = 0; i < count; i++) {
      const garbage = i === 0 && garbageUnits > 0 ? [{ seat: 0, units: garbageUnits, frame: this.match.roundFrame }] : [];
      this.events.push(...this.match.step([buttons], garbage));
    }
    return this;
  }

  /** One frame down, one frame up. */
  tap(buttons: number, times = 1): this {
    for (let i = 0; i < times; i++) this.frames(1, buttons).frames(1);
    return this;
  }

  /** Holds soft drop until the piece's lowest cell is on this row. */
  lowerTo(row: number): this {
    for (let i = 0; i < 100 && this.lowestFallingRow > row; i++) this.frames(1, Button.SoftDrop);
    if (this.lowestFallingRow !== row) throw new Error(`the piece never reached row ${row}`);
    return this.frames(1);
  }

  /** Garbage units sent by the board so far. */
  get sent(): number {
    return this.of("attack").reduce((sum, e) => sum + e.units, 0);
  }

  /** Holds soft drop until the falling piece locks, then releases. */
  dropPiece(): this {
    const locks = this.of("pieceLocked").length;
    for (let i = 0; i < 200 && this.of("pieceLocked").length === locks; i++) this.frames(1, Button.SoftDrop);
    if (this.of("pieceLocked").length === locks) throw new Error("the piece never locked");
    return this;
  }

  of<T extends MatchEvent["type"]>(type: T): Extract<MatchEvent, { type: T }>[] {
    return this.events.filter((e): e is Extract<MatchEvent, { type: T }> => e.type === type);
  }

  get view(): BoardView {
    return this.match.view(0);
  }

  /** Falling cells as "x,y" with y = 0 on the bottom row, sorted. */
  get falling(): string[] {
    return this.view.falling.map((c) => `${c.x},${c.y}`).sort();
  }

  get fallingColumns(): number[] {
    return [...new Set(this.view.falling.map((c) => c.x))].sort((a, b) => a - b);
  }

  get lowestFallingRow(): number {
    return Math.min(...this.view.falling.map((c) => c.y));
  }

  /** Locked rows, top to bottom, with empty rows above the stack left out. */
  get stack(): string[] {
    return printStack(this.view);
  }
}

/** By tile id. The letters after the first "#" are Blob's. */
const LETTERS = ".IJLOSTZ#RGBYP#";

export function printStack(view: BoardView): string[] {
  const rows: string[] = [];
  for (let y = view.height - 1; y >= 0; y--) {
    let row = "";
    for (let x = 0; x < view.width; x++) row += LETTERS[view.cells[y * view.width + x] ?? 0] ?? "?";
    if (rows.length > 0 || /[^.]/.test(row)) rows.push(row);
  }
  return rows;
}
