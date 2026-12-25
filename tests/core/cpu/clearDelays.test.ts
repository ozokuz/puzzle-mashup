// #105: CPUs play through the clear delays as people do: they wait, and then place the piece they planned.
import { describe, expect, test } from "vitest";
import { builtBoards } from "../../../src/core/board";
import { CPU_LEVELS } from "../../../src/core/cpu/levels";
import type { CpuDecision } from "../../../src/core/cpu/cpuPlayer";
import { colorOf, isCapsuleTile } from "../../../src/core/capsule/capsuleCells";
import { CpuAlone } from "../../support/cpu";

/** A strong Blob CPU builds for a long time between its chains. */
const MOST_FRAMES = 12_000;
const CLEARS = 6;
const boards = builtBoards().filter(({ gameMode }) => gameMode !== "panel");

describe.each(boards)("$gameMode $rulePreset", (board) => {
  test.each(CPU_LEVELS)("level %i presses nothing while the board clears, and places the piece after it where it planned", (level) => {
    const decisions: CpuDecision[] = [];
    const cpu = new CpuAlone(board, level, { observer: (decision) => decisions.push(decision), garbageEvery: board.gameMode === "blob" ? 0 : 900 });
    let afterClear = 0;
    let hasCleared = false;
    /** The piece that the plan is for, by its tiles. A capsule's change as it turns, but not their colors. */
    let planned = "";
    const tiles = (cells: readonly { tile: number }[] = []) => cells.map(({ tile }) => (isCapsuleTile(tile) ? colorOf(tile) : tile)).sort().join();
    let seen: CpuDecision | undefined;
    while (cpu.match.phase === "playing" && cpu.match.roundFrame < MOST_FRAMES && afterClear < CLEARS) {
      const before = cpu.view;
      const presses = cpu.presses.length;
      const events = cpu.frame();
      if (before.falling.length === 0) {
        expect(cpu.presses.length, `frame ${cpu.match.roundFrame}: a press that would be lost`).toBe(presses);
        if (before.clearing.length > 0) hasCleared = true;
        continue;
      }
      if (decisions.at(-1) !== seen) {
        seen = decisions.at(-1);
        planned = "";
      }
      const plan = seen && seen.chosen !== null ? seen.options[seen.chosen]!.plan : null;
      // As it was when the plan was made: holding brings in the held piece, or the next.
      if (plan && planned === "") planned = plan.first === "hold" && before.hold!.available ? tiles((before.hold!.piece ?? before.next[0])!.cells) : tiles(before.falling);
      if (!events.some(({ type }) => type === "pieceLocked")) continue;
      // On a high stack, a piece can lock before a slow CPU has a plan, or before it is there.
      if (plan) {
        expect(tiles(before.falling), `frame ${cpu.match.roundFrame}: another piece than planned`).toBe(planned);
        // A Blob plan names the pivot's column. The other blob is to its left after three quarter turns.
        const left = board.gameMode === "blob" && plan.rotation === 3 ? Number(plan.x) - 1 : plan.x;
        if (hasCleared) expect(Math.min(...before.falling.map(({ x }) => x)), `frame ${cpu.match.roundFrame}`).toBe(left);
      }
      if (hasCleared) afterClear++;
      hasCleared = false;
    }
    expect(afterClear).toBeGreaterThan(0);
  });
});
