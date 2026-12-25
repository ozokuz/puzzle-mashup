// #65: strong Tetra CPUs with the playstyles for them take perfect clears and long combos on Modern.
import { describe, expect, test } from "vitest";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import { CpuAlone, type AloneOptions, type TetraClear } from "../../support/cpu";

const LEVELS: CpuLevel[] = [5, 6];

/** Which placement clears first. Infinity if none does. */
const placementOf = (clears: (TetraClear | null)[]) => {
  const first = clears.findIndex((clear) => clear !== null);
  return first < 0 ? Infinity : first + 1;
};
const longestCombo = (clears: (TetraClear | null)[]) => Math.max(...clears.map((clear) => clear?.combo ?? 0));

const ALL_CLEARER: AloneOptions = { personality: { playstyle: "allClearer" } };
const FOUR_WIDE: AloneOptions = { personality: { playstyle: "fourWide" } };

const times = (count: number, row: string) => Array.from({ length: count }, () => row);

/** What each placement of a CPU that plays alone cleared. */
function play(level: CpuLevel, rows: string[], pieces: string, placements: number, options: AloneOptions): (TetraClear | null)[] {
  return new CpuAlone({ gameMode: "tetra", rulePreset: "modern", start: { rows, pieces } }, level, options).clears(placements);
}

describe.each(LEVELS)("a level %i Tetra CPU on Modern", (level) => {
  test.each([
    { gap: "two rows for two O pieces", rows: times(2, "JJJJJJ...."), pieces: "OOTSZLJ", count: 2 },
    { gap: "four rows for two L and two O pieces", rows: times(4, "JJJJJJ...."), pieces: "OLLOTSZ", count: 4 },
    { gap: "a gap for six pieces", rows: times(4, "JJJJ......"), pieces: "OLJOLJT", count: 6 },
  ])("makes a perfect clear with $gap", ({ rows, pieces, count }) => {
    // Holding may leave one piece for later, but never costs another placement.
    expect(play(level, rows, pieces, count, ALL_CLEARER).at(-1)).toMatchObject({ perfectClear: true });
  });

  test("prefers a perfect clear to waiting for a quad", () => {
    // Without the O that empties the board, it would keep these rows for a quad.
    expect(play(level, times(2, "JJJJJJJJ.."), "OTSZL", 1, ALL_CLEARER)).toMatchObject([{ lines: 2, perfectClear: true }]);
  });

  // Twelve rows have room for twelve clears. The pieces of each case allow that with hold.
  test.each([
    { seed: "JJJ.", pieces: "JTOIZSLSTJIOZL" },
    { seed: "JJJ.", pieces: "TILSJZOJILOSZT" },
    { seed: "JJ.J", pieces: "ZSOITLJSTIJOZL" },
    { seed: "JJ.J", pieces: "LJOSZITILSJOZT" },
  ])("clears with every piece in a 4-wide, from $seed with $pieces", ({ seed, pieces }) => {
    const clears = play(level, [...times(11, "JJJJJJ...."), `JJJJJJ${seed}`], pieces, 12, FOUR_WIDE);
    expect(clears.map((clear) => clear?.combo)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  test("starts the combo of a finished 4-wide even when the pieces that show don't allow a long one", () => {
    // Straight drops alone allow 6 clears in a row, from the first piece on.
    const clears = play(level, [...times(11, "JJJJJJ...."), "JJJJJJJJ.J"], "LTZJOSIOJSLZIT", 6, FOUR_WIDE);
    expect(clears.map((clear) => clear?.combo)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  // The CPU before #65 never got past 4 here.
  test("builds a 4-wide itself in some rounds", () => {
    const longest = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => longestCombo(play(level, [], "", 120, { ...FOUR_WIDE, seed, garbageEvery: 600 })));
    expect(longest.filter((combo) => combo >= 8).length).toBeGreaterThanOrEqual(2);
  });

  test("builds up a 4-wide with little garbage waiting, and clears at once with much", () => {
    const rows = times(6, "JJJJJJ....");
    const calm = play(level, rows, "LJOTZSILTJOSZI", 10, { ...FOUR_WIDE, garbage: 6 });
    expect(placementOf(calm)).toBeGreaterThan(4);
    expect(longestCombo(calm)).toBeGreaterThanOrEqual(5);
    expect(placementOf(play(level, rows, "LJOTZSILTJOSZI", 10, { ...FOUR_WIDE, garbage: 60 }))).toBeLessThanOrEqual(2);
  });

  test("gives up a perfect clear with much garbage waiting", () => {
    const clears = play(level, times(4, "JJJJ......"), "OLJOLJT", 6, { ...ALL_CLEARER, garbage: 60 });
    expect(clears).toHaveLength(6);
    expect(placementOf(clears)).toBeLessThanOrEqual(2);
    expect(clears.some((clear) => clear?.perfectClear)).toBe(false);
  });
});
