import { describe, expect, test } from "vitest";
import type { BoardView } from "../../../src/core/boardView";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import type { Playstyle } from "../../../src/core/cpu/playstyles";
import { RULE_PRESETS } from "../../../src/core/gameModes";
import { createMatch, restoreMatch } from "../../../src/core/match";
import { solo } from "../../support/drive";
import { CpuAlone, testCpu } from "../../support/cpu";

testCpu("capsule");

interface Situation {
  rows: string[];
  pieces?: string;
  seed?: number;
  /** Garbage that can land after the first capsule. */
  waiting?: number;
  /** A garbage row comes next, not pieces. */
  rowDue?: boolean;
}

/** The CPU places this many capsules on a prepared board, unless it loses or `done` says so earlier. */
function letPlay(rulePreset: "classic" | "modern", level: CpuLevel, situation: Situation, capsules: number, done?: (view: BoardView) => boolean, playstyle?: Playstyle) {
  const { rows, pieces = "", seed = 1, waiting = 0, rowDue = false } = situation;
  const setup = solo("capsule", rulePreset, { rows, pieces });
  const saved = createMatch(setup, seed).save();
  (saved.state.round.seats[0]!.board as { rowDue: boolean }).rowDue = rowDue;
  const cpu = new CpuAlone(setup.seats[0]!.board, level, { seed, garbage: waiting, match: restoreMatch(saved), ...(playstyle && { personality: { playstyle } }) });
  const isReady = () => cpu.view.falling.length > 0 && (cpu.of("pieceLocked").length >= capsules || done?.(cpu.view) === true);
  return cpu.playUntil(isReady);
}

function heights({ cells, width, height }: BoardView): number[] {
  return Array.from({ length: width }, (_, x) => {
    let y = height;
    while (y > 0 && cells[(y - 1) * width + x] === 0) y--;
    return y;
  });
}

/** How far the highest column stands above the next one. */
function standsOut(view: BoardView): number {
  const [first, second] = heights(view).sort((a, b) => b - a);
  return first! - second!;
}

describe.each(RULE_PRESETS)("a Capsule CPU at %s", (preset) => {
  // Garbage over a virus, from a round of issue #55's kind: seed 6200011, seat 2.
  const COLUMN = [
    ".......y",
    ".......b",
    ".......y",
    ".......r",
    ".......r",
    ".......r",
    ".......B",
    "........",
    "........",
    "bb.y....",
    "bb.rr.Y.",
  ];

  test.each([{ level: 3, capsules: 60 }, { level: 4, capsules: 60 }, { level: 5, capsules: 60 }, { level: 6, capsules: 40 }] as const)("level $level takes down a column that stands far above an almost empty board", ({ level, capsules }) => {
    const seeds = [1, 2, 3, 4, 5];
    const taken = seeds.filter((seed) => {
      // Luck with the colors decides how fast. In #55, such columns stood for up to 158 decisions.
      const { view } = letPlay(preset, level, { rows: COLUMN, seed }, capsules, (now) => standsOut(now) < 4);
      return view.alive && standsOut(view) < 4;
    });
    expect(taken).toEqual(seeds);
  });

  test.each([3, 4, 5, 6] as const)("level %i makes room for a garbage row before a stronger attack", (level) => {
    // The right column has no room for a row, and only red between the two left ones and the three right ones
    // lowers it. The same capsule could clear five viruses on the left, which doesn't cancel enough.
    const rows = [
      ..."ybybybybybybybb".split("").map((color) => `.......${color}`),
      ".RRR...y",
      "R......b",
      "R....rrr",
    ];
    const { view } = letPlay(preset, level, { rows, pieces: "RRYBBY", waiting: 90, rowDue: true }, 1);
    expect(view.alive).toBe(true);
    expect(view.waitingGarbage).toBe(82);
  });

  // One that builds large combos leaves them for longer.
  test.each([3, 4, 5, 6] as const)("level %i clears the viruses that a garbage row brings in", (level) => {
    for (const seed of [1, 2, 3]) {
      const cpu = letPlay(preset, level, { rows: ["ry.by.rb"], seed, waiting: 8, rowDue: true }, 60, undefined, "virusClearer");
      const brought = cpu.of("virusesRaised").reduce((sum, { garbage, viruses }) => sum + (garbage ? viruses : 0), 0);
      expect(brought).toBeGreaterThan(0);
      const cleared = cpu.of("capsulesCleared").reduce((sum, { viruses }) => sum + viruses, 0);
      expect(cpu.view.alive).toBe(true);
      expect(cleared, `seed ${seed}`).toBeGreaterThanOrEqual(brought);
    }
  });
});
