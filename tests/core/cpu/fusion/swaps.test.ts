// When a CPU swaps panels, and when it places the piece instead.
import { describe, expect, test } from "vitest";
import type { FusionBoardSetup } from "../../../../src/core/board";
import { createCpu } from "../../../../src/core/cpu/cpuPlayer";
import type { MatchEvent } from "../../../../src/core/events";
import { createMatch } from "../../../../src/core/match";

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

/** What a CPU does first on this board: everything until its first swap has settled or its first piece has landed. */
function firstMove(level: 2 | 3 | 4 | 5, rows: string[], pieces: string, seed: number): MatchEvent[] {
  const board: FusionBoardSetup = { gameMode: "fusion", games: ["blob", "panel"], start: { rows, pieces } };
  const match = createMatch({ matchType: "fusion", seats: [{ board }] }, seed);
  const cpu = createCpu(board, level, seed, 0);
  const events: MatchEvent[] = [];
  while (!events.some(({ type }) => type === "panelsSwapped" || type === "pieceLocked")) {
    if (match.roundFrame > 1000) throw new Error("The CPU never moved");
    events.push(...match.step([cpu.buttons(match.view(0))]));
  }
  return events;
}

/** Counts over all seeds, because a CPU below level 5 sometimes makes a mistake on purpose. */
const swaps = (level: 2 | 3 | 4 | 5, rows: string[], pieces: string) =>
  SEEDS.filter((seed) => firstMove(level, rows, pieces, seed).some(({ type }) => type === "panelsSwapped")).length;

describe.each([2, 3, 4, 5] as const)("a level %i CPU", (level) => {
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
