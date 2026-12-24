// #45: a CPU knows that its next clear can go on with the shared chain (GDD 4.3), if it gets there in time.
import { describe, expect, test } from "vitest";
import type { FusionBoardSetup } from "../../../../src/core/board";
import type { BoardView } from "../../../../src/core/boardView";
import { fusionPlanner } from "../../../../src/core/cpu/fusionPlanner";
import { CPU_SKILLS, type CpuLevel } from "../../../../src/core/cpu/levels";
import { createMatch } from "../../../../src/core/match";

/** Where the CPU puts the first piece, with this much of a chain of two left. */
function column(level: CpuLevel, rows: string[], pieces: string, left: number | null): number {
  const board: FusionBoardSetup = { gameMode: "fusion", games: ["blob", "panel"], start: { rows, pieces } };
  const own = createMatch({ matchType: "fusion", seats: [{ board }] }, 1).view(0);
  const view: BoardView = left === null ? own : { ...own, sharedChain: { length: 2, left, full: 30 } };
  const planner = fusionPlanner(board.games);
  const search = planner.search(view, { ...CPU_SKILLS[level], preference: null });
  let step = search.next();
  while (!step.done) step = search.next();
  return planner.describe(step.value[0]!).x as number;
}

// The red panel makes three of a color. Alone that sends nothing, and with this many tiles the CPU saves them for a chain.
const near = [[".411.343"], "+1 yg bg yb gy bg"] as const;
describe.each([4, 5] as const)("a level %i CPU", (level) => {
  test("goes on with a running chain by a clear that it would leave otherwise", () => {
    const [rows, pieces] = near;
    expect(column(level, [...rows], pieces, null)).not.toBe(4);
    expect(column(level, [...rows], pieces, 29)).toBe(4);
  });

  test("leaves it when the chain ends before the piece gets there", () => {
    const [rows, pieces] = near;
    expect(column(level, [...rows], pieces, 5)).toBe(column(level, [...rows], pieces, null));
  });
});
