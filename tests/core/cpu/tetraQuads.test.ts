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

describe.each(strong)("a level $level Tetra CPU on $preset", ({ preset, level }) => {
  test("takes a quad that is ready", () => {
    expect(play({ preset, level, rows: QUAD_READY, pieces: "IOTSZ" }, 1)).toEqual([4]);
  });

  // Without hold, a CPU that wants the quad can only stack beside the well until the I comes.
  test("waits for the I piece and clears nothing meanwhile", () => {
    expect(play({ preset, level, rows: QUAD_READY, pieces: "OLJTI" + "OLJ" }, 5).filter((lines) => lines > 0)).toEqual([4]);
  });

  test("clears what it can on a high stack instead of waiting", () => {
    // The gap on the left takes the O at once. The right one would be a quad.
    const rows = [...times(2, "..JJJJJJJJ"), ...times(12, "JJJJJJJJJ.")];
    expect(play({ preset, level, rows, pieces: "OTSZL" }, 1)).toEqual([2]);
  });

  test("clears with much garbage waiting, though a quad is near", () => {
    const rows = ["..JJJJJJJJ", "..JJJJJJJJ", ...times(3, "JJJJJJJJJ.")];
    expect(play({ preset, level, rows, pieces: "OTSZL", garbage: 60 }, 1)).toEqual([2]);
    expect(play({ preset, level, rows: ["..JJJJJJJ.", "..JJJJJJJ.", ...times(3, "JJJJJJJJJ.")], pieces: "OTSZL" }, 1)).toEqual([0]);
  });

  test("clears mostly quads while nobody attacks", () => {
    const clears = [1, 2, 3, 4, 5].flatMap((seed) => play({ preset, level, rows: [], pieces: "" }, 100, seed));
    const total = clears.reduce((sum, lines) => sum + lines, 0);
    const quads = clears.filter((lines) => lines === 4).length * 4;
    console.log(preset, level, quads / total, [1,2,3].map(n=>clears.filter(l=>l===n).length));
    expect(quads / total).toBeGreaterThan(0.8);
  });
});
