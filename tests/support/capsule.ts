import { colorOf, formOf } from "../../src/core/capsule/capsuleCells";
import type { BoardView } from "../../src/core/boardView";
import type { RulePreset } from "../../src/core/gameModes";
import { Button, SoloDriver } from "./drive";

export { Button };

/** An upright capsule in column 4, red below blue, clears four lines here: 12 units, or 4 pieces to another Capsule. */
export const FOUR_LINES = ["yy......", "yy......", "yy......", "bbb.....", "rrr.....", "yybb...."];

/** Plays one Capsule board. Without rows it starts with random viruses. `pieces` are pairs of colors, left then right. */
export class CapsuleDriver extends SoloDriver {
  constructor(rulePreset: RulePreset, rows?: string[], pieces = "", seed = 1) {
    super(rows && { rows, pieces }, seed, rulePreset, "capsule");
  }

  /** The capsule as its cells and colors, such as "3,15 R" and "4,15 Y", left or bottom first. */
  get capsule(): string[] {
    return this.view.falling.map((c) => `${c.x},${c.y} ${"RYB"[colorOf(c.tile)]}`);
  }

  /** Locked rows from the top, as in a prepared board. */
  override get stack(): string[] {
    return printCapsule(this.view);
  }

  get viruses(): number {
    return this.view.cells.filter((tile) => tile > 0 && formOf(tile) === 0).length;
  }

  /** Steps with nothing held until something happens. Returns the frames it took. */
  until(done: () => boolean, limit = 2000): number {
    for (let i = 0; i <= limit; i++) {
      if (done()) return i;
      this.frames(1);
    }
    throw new Error("It never happened");
  }

  /** Drops the capsule and runs until the next one appears or the player loses. */
  place(garbageUnits = 0): this {
    if (garbageUnits > 0) this.frames(1, 0, garbageUnits);
    this.dropPiece();
    this.until(() => this.view.falling.length > 0 || !this.view.alive);
    return this;
  }
}

export function printCapsule(view: BoardView): string[] {
  const rows: string[] = [];
  for (let y = view.height - 1; y >= 0; y--) {
    const row = Array.from(view.cells.subarray(y * view.width, (y + 1) * view.width), (tile) =>
      tile === 0 ? "." : ["RYB", "ryb", "123", "ryb", "456", "ryb"][formOf(tile)]![colorOf(tile)],
    ).join("");
    if (rows.length > 0 || /[^.]/.test(row)) rows.push(row);
  }
  return rows;
}
