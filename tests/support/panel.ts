import type { BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import type { RulePreset } from "../../src/core/gameModes";
import { Button, SoloDriver } from "./drive";

const LETTERS = "RGBYP";

/** Rows from top to bottom, without empty ones on top. Garbage is "#". */
export function printPanels(view: BoardView): string[] {
  const rows: string[] = [];
  for (let y = view.height - 1; y >= 0; y--) {
    const cells = [...view.cells.slice(y * view.width, (y + 1) * view.width)];
    const row = cells.map((tile) => (tile === 0 ? "." : (LETTERS[tile - 40] ?? "#"))).join("");
    if (rows.length > 0 || row !== "......") rows.push(row);
  }
  return rows;
}

/** Rows without a match, to rise from below. */
export const CALM = "RGBYRGBYRGBYGBYRGB".repeat(4);

export const panelSetup = (rows: string[], pieces = CALM, rulePreset: RulePreset = "modern"): BoardSetup => ({
  gameMode: "panel", rulePreset, start: { rows, pieces },
});

/** Plays one Panel board. The cursor starts at column 2, row 4, counted from 0. */
export class PanelDriver extends SoloDriver {
  constructor(rows?: string[], rulePreset: RulePreset = "modern", seed = 1, pieces = CALM) {
    super(rows && { rows, pieces }, seed, rulePreset, "panel");
  }

  get cursor(): string {
    const { x, y } = this.view.cursor!;
    return `${x},${y}`;
  }

  /** Moves the cursor there by taps and swaps on the last frame. */
  swapAt(x: number, y: number): this {
    const tap = (button: number) => this.tap(button);
    for (let i = 0; i < 20 && this.view.cursor!.x !== x; i++) tap(this.view.cursor!.x < x ? Button.Right : Button.Left);
    for (let i = 0; i < 20 && this.view.cursor!.y !== y; i++) tap(this.view.cursor!.y < y ? Button.Up : Button.SoftDrop);
    this.frames(1, Button.Swap);
    return this;
  }

  /** Steps with nothing held until something happens. Returns the frames it took. */
  until(done: () => boolean, limit = 4000): number {
    for (let i = 0; i <= limit; i++) {
      if (done()) return i;
      this.frames(1);
    }
    throw new Error(`It never happened:\n${this.panels.join("\n")}`);
  }

  get panels(): string[] {
    return printPanels(this.view);
  }

  get clears() {
    return this.of("panelsCleared");
  }
}
