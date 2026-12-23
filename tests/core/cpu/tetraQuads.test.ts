// #63: strong Tetra CPUs play for quads, and survive first when they have to.
import { describe, expect, test } from "vitest";
import type { MatchEvent } from "../../../src/core/events";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import { createCpu } from "../../../src/core/cpu/cpuPlayer";
import { RULE_PRESETS, type RulePreset } from "../../../src/core/gameModes";
import { createMatch } from "../../../src/core/match";

const LEVELS: CpuLevel[] = [4, 5];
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
function play({ preset, level, rows, pieces, garbage }: Prepared, placements: number, seed = 1): number[] {
  const board = { gameMode: "tetra" as const, rulePreset: preset, start: { rows, pieces } };
  const match = createMatch({ matchType: "versus", seats: [{ board }] }, seed);
  const cpu = createCpu(board, level, seed, 0);
  const lines: number[] = [];
  let deliveries = garbage ? [{ seat: 0, units: garbage, frame: 0 }] : [];
  // The first frame only delivers the garbage, so that the CPU sees it from the start.
  let buttons = 0;
  while (lines.length < placements && match.phase === "playing") {
    const events: MatchEvent[] = match.step([buttons], deliveries);
    deliveries = [];
    if (events.some(({ type }) => type === "pieceLocked")) {
      lines.push(events.reduce((sum, event) => sum + (event.type === "linesCleared" ? event.lines : 0), 0));
    }
    buttons = cpu.buttons(match.view(0));
  }
  return lines;
}

const firstClear = (lines: number[]) => ({ placement: lines.findIndex((count) => count > 0) + 1, lines: lines.find((count) => count > 0) });

describe.each(strong)("a level $level Tetra CPU on $preset", ({ preset, level }) => {
  test("takes a quad that is ready", () => {
    // With hold, another piece may go first.
    const { placement, lines } = firstClear(play({ preset, level, rows: QUAD_READY, pieces: "IOTSZ" }, 3));
    expect(lines).toBe(4);
    expect(placement).toBeLessThanOrEqual(2);
  });

  test("waits for the I piece and clears nothing meanwhile", () => {
    expect(play({ preset, level, rows: QUAD_READY, pieces: "OLJTI" + "OLJ" }, 5).filter((lines) => lines > 0)).toEqual([4]);
  });

  test("makes room on a high stack instead of waiting", () => {
    // The O fits the gap on the left. The well on the right would take quads.
    const rows = [...times(2, "..JJJJJJJJ"), ...times(12, "JJJJJJJJJ.")];
    const { placement, lines } = firstClear(play({ preset, level, rows, pieces: "OTSZL" }, 3));
    expect(lines).toBe(2);
    expect(placement).toBeLessThanOrEqual(2);
  });

  test("clears at once with much garbage waiting, which it wouldn't otherwise", () => {
    // The O fits the gap, but clearing two lines wastes them for a quad. The block on top keeps it from being a perfect clear.
    const rows = ["J.........", ...times(2, "JJJJJJJJ..")];
    const prepared = { preset, level, rows, pieces: "OTSZL" };
    const { placement, lines } = firstClear(play({ ...prepared, garbage: 60 }, 3));
    expect(lines).toBe(2);
    expect(placement).toBeLessThanOrEqual(2);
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
