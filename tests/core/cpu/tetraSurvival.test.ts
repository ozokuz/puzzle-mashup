// A strong Tetra CPU never takes a move that loses at once while another one doesn't.
import { describe, expect, test } from "vitest";
import { RULE_PRESETS } from "../../../src/core/gameModes";
import { CpuAlone } from "../../support/cpu";

const CPUS = RULE_PRESETS.flatMap((rulePreset) => ([4, 5] as const).map((level) => ({ rulePreset, level })));
const SEEDS = [1, 2, 3];

/** This many rows, each with one gap. The gaps of neighboring rows are in different columns, so only the top one is within reach. */
const rowsWithGaps = (count: number, ...gaps: [number, number]) =>
  Array.from({ length: count }, (_, i) => Array.from({ length: 10 }, (_, x) => (x === gaps[i % 2] ? "." : "J")).join(""));

describe.each(CPUS)("a level $level Tetra CPU on $rulePreset", ({ level, rulePreset }) => {
  /** The seeds on which the CPU loses with its first piece. */
  const losesAtOnce = (rows: string[], pieces: string, garbage = 0) => {
    const board = { gameMode: "tetra" as const, rulePreset, start: { rows, pieces } };
    return SEEDS.filter((seed) => new CpuAlone(board, level, { seed, garbage }).playPieces(1).of("toppedOut").length > 0);
  };

  test("clears a line when any other move lets garbage push the stack out at the top", () => {
    // Eight rows land unless the I fills the gap in the 16th row.
    expect(losesAtOnce(rowsWithGaps(16, 7, 6), "IIZSISS", 60)).toEqual([]);
  });
  test("keeps the cells free where the next piece appears", () => {
    // 21 rows are filled at the left. Most moves end in the middle, right where pieces appear.
    expect(losesAtOnce(["JJ........", ...rowsWithGaps(20, 9, 8)], "ZITZZSI")).toEqual([]);
  });
});
