// When a CPU swaps panels, and when it places the piece instead.
import { describe, expect, test } from "vitest";
import type { FusionBoardSetup } from "../../../../src/core/board";
import { Button } from "../../../../src/core/buttons";
import type { MatchEvent } from "../../../../src/core/events";
import { CpuAlone } from "../../../support/cpu";

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

/** What a CPU does first on this board: everything until its first swap has settled or its first piece has landed. */
function firstMove(level: 2 | 3 | 4 | 5 | 6, rows: string[], pieces: string, seed: number): MatchEvent[] {
  const board: FusionBoardSetup = { gameMode: "fusion", games: ["blob", "panel"], start: { rows, pieces } };
  const cpu = new CpuAlone(board, level, { seed });
  cpu.playUntil(() => cpu.events.some(({ type }) => type === "panelsSwapped" || type === "pieceLocked") || cpu.match.roundFrame > 1000);
  if (cpu.match.roundFrame > 1000) throw new Error("The CPU never moved");
  return cpu.events;
}

// After a swap's clear, the board ignores the frozen piece's buttons until the pieces have fallen. A press that is lost there
// leaves the CPU with another piece than it planned with (#45).
test.each([2, 3, 4, 5, 6] as const)("at level %i, hold and hard drop always do what the CPU pressed them for", (level) => {
  let clears = 0;
  let pressed = 0;
  for (const games of [["tetra", "panel"], ["blob", "panel"], ["capsule", "panel"]] satisfies FusionBoardSetup["games"][]) {
    for (const seed of [1, 2]) {
      const cpu = new CpuAlone({ gameMode: "fusion", games }, level, { seed, garbageEvery: 1200 });
      while (cpu.match.phase === "playing" && cpu.match.roundFrame < 5400) {
        const { length } = cpu.presses;
        const hadPiece = cpu.view.falling.length > 0;
        const happened = cpu.frame().map(({ type }) => type);
        const buttons = cpu.presses.length > length ? cpu.presses.at(-1)!.buttons : 0;
        if (hadPiece && happened.includes("fusionCleared")) clears++;
        if (buttons & (Button.Hold | Button.HardDrop)) pressed++;
        const where = `${games.join("+")}, seed ${seed}, frame ${cpu.match.roundFrame}`;
        if (buttons & Button.Hold) expect(happened, where).toContain("pieceHeld");
        if (buttons & Button.HardDrop) expect(happened, where).toContain("hardDropped");
      }
    }
  }
  expect(clears).toBeGreaterThan(0);
  expect(pressed).toBeGreaterThan(100);
});

/** Counts over all seeds, because a CPU below level 6 sometimes makes a mistake on purpose. */
const swaps = (level: 2 | 3 | 4 | 5 | 6, rows: string[], pieces: string) =>
  SEEDS.filter((seed) => firstMove(level, rows, pieces, seed).some(({ type }) => type === "panelsSwapped")).length;

describe.each([2, 3, 4, 5, 6] as const)("a level %i CPU", (level) => {
  test("places the piece when a swap would use up a much better clear", () => {
    // From a playtest round (#23). Dropped in the third column, the panels set off a long chain. One panel of
    // that chain can also be swapped into three blues at once.
    const rows = [
      ...Array<string>(7).fill("#......."), "4.......", "#.......", "b.......", "bb......", "##43....", "y#bb.y..",
    ];
    expect(swaps(level, rows, "433 131 yr 343 322 413")).toBe(0);
  });

  test("swaps when that clears something and no placement does", () => {
    expect(swaps(level, ["11.1...."], "gb yg by gy bg yb")).toBe(SEEDS.length);
  });
});
