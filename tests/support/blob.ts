import type { RulePreset } from "../../src/core/gameModes";
import { Button, SoloDriver } from "./drive";

const EMPTY = "......";

/** Plays one Blob board. `pieces` are pairs of letters: pivot, then satellite. */
export class BlobDriver extends SoloDriver {
  constructor(rulePreset: RulePreset, rows: string[] = [], pieces = "", seed = 1) {
    super({ rows, pieces }, seed, rulePreset, "blob");
  }

  /** The pair as "x,y" of the pivot and of the satellite, y = 0 on the bottom row. */
  get pair(): string[] {
    return this.view.falling.map((c) => `${c.x},${c.y}`);
  }

  /** Steps with nothing held until something happens. Returns the frames it took. */
  until(done: () => boolean, limit = 2000): number {
    for (let i = 0; i <= limit; i++) {
      if (done()) return i;
      this.frames(1);
    }
    throw new Error("It never happened");
  }

  /** Drops the pair and runs until the next one appears or the player loses. */
  place(garbageUnits = 0): this {
    if (garbageUnits > 0) this.frames(1, 0, garbageUnits);
    this.dropPiece();
    this.until(() => this.view.falling.length > 0 || !this.view.alive);
    return this;
  }

  get points(): number[] {
    return this.of("blobsPopped").map((e) => e.points);
  }
}

/** Rows filled up to this height with colors that never connect, except where a row says otherwise. */
export function filler(rows: number, ...columns: number[]): string[] {
  return Array.from({ length: rows }, (_, i) => {
    const colors = i % 2 === 0 ? "RGRGRG" : "BYBYBY";
    return [...EMPTY].map((_, x) => (columns.length === 0 || columns.includes(x) ? colors[x] : ".")).join("");
  });
}

export { Button };
