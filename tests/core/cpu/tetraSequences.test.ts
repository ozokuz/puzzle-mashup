// #65: strong Tetra CPUs take perfect clears and long combos on Modern.
import { describe, expect, test } from "vitest";
import type { MatchEvent } from "../../../src/core/events";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import { createCpu } from "../../../src/core/cpu/cpuPlayer";
import { createMatch } from "../../../src/core/match";

const LEVELS: CpuLevel[] = [4, 5];
type Clear = Extract<MatchEvent, { type: "linesCleared" }>;

const placementOf = (clears: (Clear | null)[]) => clears.findIndex((clear) => clear !== null) + 1;
const longestCombo = (clears: (Clear | null)[]) => Math.max(...clears.map((clear) => clear?.combo ?? 0));

const times = (count: number, row: string) => Array.from({ length: count }, () => row);

/** What each placement of a CPU that plays alone cleared. `garbage` units wait from the start, and two rows come every so many frames. */
function play(level: CpuLevel, rows: string[], pieces: string, placements: number, { seed = 1, garbage = 0, garbageEvery = 0 } = {}): (Clear | null)[] {
  const board = { gameMode: "tetra" as const, rulePreset: "modern" as const, start: { rows, pieces } };
  const match = createMatch({ matchType: "versus", seats: [{ board }] }, seed);
  const cpu = createCpu(board, level, seed, 0);
  const clears: (Clear | null)[] = [];
  let deliveries = garbage > 0 ? [{ seat: 0, units: garbage, frame: 0 }] : [];
  let buttons = 0;
  while (clears.length < placements && match.phase === "playing") {
    const events = match.step([buttons], deliveries);
    const frame = match.roundFrame;
    deliveries = garbageEvery > 0 && frame % garbageEvery === 0 ? [{ seat: 0, units: 12, frame }] : [];
    if (events.some(({ type }) => type === "pieceLocked")) clears.push(events.find((event) => event.type === "linesCleared") ?? null);
    buttons = cpu.buttons(match.view(0));
  }
  return clears;
}

describe.each(LEVELS)("a level %i Tetra CPU on Modern", (level) => {
  test.each([
    { gap: "two rows for two O pieces", rows: times(2, "JJJJJJ...."), pieces: "OOTSZLJ", count: 2 },
    { gap: "four rows for two L and two O pieces", rows: times(4, "JJJJJJ...."), pieces: "OLLOTSZ", count: 4 },
    { gap: "a gap for six pieces", rows: times(4, "JJJJ......"), pieces: "OLJOLJT", count: 6 },
  ])("makes a perfect clear with $gap", ({ rows, pieces, count }) => {
    // Holding may leave one piece for later, but never costs another placement.
    expect(play(level, rows, pieces, count).at(-1)).toMatchObject({ perfectClear: true });
  });

  test("prefers a perfect clear to waiting for a quad", () => {
    // Without the O that empties the board, it would keep these rows for a quad.
    expect(play(level, times(2, "JJJJJJJJ.."), "OTSZL", 1)).toMatchObject([{ lines: 2, perfectClear: true }]);
  });

  // Twelve rows have room for twelve clears. The pieces of each case allow that with hold.
  test.each([
    { seed: "JJJ.", pieces: "JTOIZSLSTJIOZL" },
    { seed: "JJJ.", pieces: "TILSJZOJILOSZT" },
    { seed: "JJ.J", pieces: "ZSOITLJSTIJOZL" },
    { seed: "JJ.J", pieces: "LJOSZITILSJOZT" },
  ])("clears with every piece in a 4-wide, from $seed with $pieces", ({ seed, pieces }) => {
    const clears = play(level, [...times(11, "JJJJJJ...."), `JJJJJJ${seed}`], pieces, 12);
    expect(clears.map((clear) => clear?.combo)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  test("starts the combo of a finished 4-wide even when the pieces that show don't allow a long one", () => {
    // Straight drops alone allow 6 clears in a row, from the first piece on.
    const clears = play(level, [...times(11, "JJJJJJ...."), "JJJJJJJJ.J"], "LTZJOSIOJSLZIT", 6);
    expect(clears.map((clear) => clear?.combo)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  // The CPU before #65 never got past 4 here.
  test("builds a 4-wide itself in some rounds", () => {
    const longest = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => longestCombo(play(level, [], "", 120, { seed, garbageEvery: 600 })));
    expect(longest.filter((combo) => combo >= 8).length).toBeGreaterThanOrEqual(2);
  });

  test("builds up a 4-wide with little garbage waiting, and clears at once with much", () => {
    const rows = times(6, "JJJJJJ....");
    const calm = play(level, rows, "LJOTZSILTJOSZI", 10, { garbage: 6 });
    expect(placementOf(calm)).toBeGreaterThan(4);
    expect(longestCombo(calm)).toBeGreaterThanOrEqual(5);
    expect(placementOf(play(level, rows, "LJOTZSILTJOSZI", 10, { garbage: 60 }))).toBeLessThanOrEqual(2);
  });

  test("gives up a perfect clear with much garbage waiting", () => {
    const clears = play(level, times(4, "JJJJ......"), "OLJOLJT", 6, { garbage: 60 });
    expect(clears).toHaveLength(6);
    expect(placementOf(clears)).toBeLessThanOrEqual(2);
    expect(clears.some((clear) => clear?.perfectClear)).toBe(false);
  });
});
