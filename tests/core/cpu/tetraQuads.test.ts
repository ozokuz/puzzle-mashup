// #63: strong Tetra CPUs with the playstyle for it play for quads, and survive first when they have to.
import { describe, expect, test } from "vitest";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import { RULE_PRESETS, type RulePreset } from "../../../src/core/gameModes";
import { CpuAlone } from "../../support/cpu";

const LEVELS: CpuLevel[] = [5, 6];
const strong = RULE_PRESETS.flatMap((preset) => LEVELS.map((level) => ({ preset, level })));

const times = (count: number, row: string) => Array.from({ length: count }, () => row);
/** Four rows that only lack an I in the last column. */
const QUAD_READY = times(4, "JJJJJJJJJ.");

interface Prepared {
  preset: RulePreset;
  level: CpuLevel;
  rows: string[];
  pieces: string;
  /** Garbage units that are about to land. */
  garbage?: number;
}

/** The lines cleared by each placement, for as many placements as asked for. */
function play({ preset, level, rows, pieces, garbage = 0 }: Prepared, placements: number, seed = 1): number[] {
  const board = { gameMode: "tetra" as const, rulePreset: preset, start: { rows, pieces } };
  return new CpuAlone(board, level, { seed, garbage, personality: { playstyle: "quadBuilder" } }).clears(placements).map((clear) => clear?.lines ?? 0);
}

describe.each(strong)("a level $level Tetra CPU on $preset", ({ preset, level }) => {
  test("takes a quad that is ready", () => {
    expect(play({ preset, level, rows: QUAD_READY, pieces: "IOTSZ" }, 1)).toEqual([4]);
  });

  test("waits for the I piece and clears nothing meanwhile", () => {
    expect(play({ preset, level, rows: QUAD_READY, pieces: "OLJTI" + "OLJ" }, 5).filter((lines) => lines > 0)).toEqual([4]);
  });

  test("makes room on a high stack instead of waiting", () => {
    // The O fits the gap on the left, now or after another piece while it is held. The well on the right would take quads.
    const rows = [...times(2, "..JJJJJJJJ"), ...times(12, "JJJJJJJJJ.")];
    expect(play({ preset, level, rows, pieces: "OTSZL" }, 2)).toContain(2);
  });

  test("clears at once with much garbage waiting, which it wouldn't otherwise", () => {
    // The O fits the gap, but clearing two lines wastes them for a quad. The block on top keeps it from being a perfect clear.
    const rows = ["J.........", ...times(2, "JJJJJJJJ..")];
    const prepared = { preset, level, rows, pieces: "OTSZL" };
    expect(play({ ...prepared, garbage: 60 }, 2)).toContain(2);
    expect(play(prepared, 3)).toEqual([0, 0, 0]);
  });

  // The CPU before #63 made about 30% of its lines with quads here.
  test("clears mostly quads while nobody attacks", () => {
    const clears = [1, 2, 3, 4, 5].flatMap((seed) => play({ preset, level, rows: [], pieces: "" }, 100, seed));
    const total = clears.reduce((sum, lines) => sum + lines, 0);
    const quads = clears.filter((lines) => lines === 4).length * 4;
    expect(quads / total).toBeGreaterThan(0.5);
  });
});
