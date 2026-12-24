// GDD 2.4. Timings the GDD doesn't give are in the decision log.
import { describe, expect, test } from "vitest";
import { builtBoards } from "../../src/core/board";
import { PANEL_OPENER_SWAPS } from "../../src/core/tuning";
import { Button } from "../support/drive";
import { CALM, PanelDriver, panelSetup, printPanels } from "../support/panel";
import { percentages } from "../support/percentages";
import { DOUBLE, EMPTY_BLOB, EMPTY_TETRA, QUAD, VersusDriver } from "../support/versus";

const PRESETS = [
  { preset: "classic", colors: 5, rise: 180, idle: 60, delay: 12, interval: 4 },
  { preset: "modern", colors: 4, rise: 240, idle: 120, delay: 10, interval: 2 },
] as const;

/** Eleven rows that never match, and one more on top. */
const HIGH = ["RGBYRG", "GBYRGB", "RGBYRG", "GBYRGB", "RGBYRG", "GBYRGB", "RGBYRG", "GBYRGB", "RGBYRG", "GBYRGB", "RGBYRG"];
/** One column of eleven panels that never match. A row below it brings it to the top. */
const TOWER = Array.from({ length: 11 }, (_, i) => (i % 2 ? "B....." : "G....."));
const attacks = (d: PanelDriver) => d.of("attack").map(({ units, sameGame }) => sameGame ?? [units]);

describe.each(PRESETS)("$preset", ({ preset, colors, rise, idle, delay, interval }) => {
  test("6 × 12 with 1 hidden row, 5 rows at the start, and this many colors", () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const { view, panels, clears } = new PanelDriver(undefined, preset, seed).frames(1);
      expect([view.width, view.visibleHeight, view.height]).toEqual([6, 12, 13]);
      expect(panels).toHaveLength(5);
      expect(panels.join("")).toMatch(/^[RGBYP]{30}$/);
      expect(clears, "a ready-made match").toHaveLength(0);
      for (const tile of view.cells) if (tile > 0) seen.add(tile);
    }
    expect(seen.size).toBe(colors);
  });

  test("the stack rises a row at a time, the cursor with it", () => {
    const d = new PanelDriver(["RGBYRG"], preset).frames(rise - 1);
    expect(d.panels).toHaveLength(1);
    expect(d.cursor).toBe("2,4");
    d.frames(1);
    expect(d.panels).toEqual(["RGBYRG", "RGBYRG"]);
    expect(d.cursor).toBe("2,5");
    expect(d.frames(rise).panels).toHaveLength(3);
  });

  test("rising rows never bring a ready-made match", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const d = new PanelDriver(undefined, preset, seed).frames(rise * 7);
      expect(d.panels).toHaveLength(12);
      expect(d.clears).toHaveLength(0);
    }
  });

  test("touching the top loses after this many idle frames", () => {
    const d = new PanelDriver(["RGBYRG", ...HIGH], preset).frames(idle - 1);
    expect(d.view.alive).toBe(true);
    expect(d.frames(1).view.alive).toBe(false);
    expect(d.of("toppedOut")).toHaveLength(1);
  });

  test("one row below the top is safe until the stack rises", () => {
    const d = new PanelDriver(HIGH, preset);
    expect(d.until(() => !d.view.alive)).toBe(rise + idle - 1);
  });

  test("cursor repeat", () => {
    const d = new PanelDriver(["RGBYRG"], preset);
    d.frames(1, Button.Left);
    expect(d.cursor).toBe("1,4");
    d.frames(delay - 1, Button.Left);
    expect(d.cursor).toBe("1,4");
    d.frames(1, Button.Left);
    expect(d.cursor).toBe("0,4");
    d.frames(1).frames(1, Button.Up).frames(delay, Button.Up);
    expect(d.cursor).toBe("0,6");
    d.frames(interval - 1, Button.Up);
    expect(d.cursor).toBe("0,6");
    d.frames(1, Button.Up);
    expect(d.cursor).toBe("0,7");
  });
});

describe("the cursor and swapping", () => {
  test("the cursor stays on the visible board and covers two cells", () => {
    const d = new PanelDriver(["RGBYRG"]);
    expect(d.view.cursor!.width).toBe(2);
    d.tap(Button.Right, 9).tap(Button.Up, 15);
    expect(d.cursor).toBe("4,11");
    d.tap(Button.Left, 9).tap(Button.SoftDrop, 15);
    expect(d.cursor).toBe("0,0");
  });

  test("swaps the two panels under it, once per press", () => {
    const d = new PanelDriver(["RGBYRG"]).swapAt(2, 0);
    d.frames(30, Button.Swap);
    expect(d.panels).toEqual(["RGYBRG"]);
    expect(d.of("panelsSwapped")).toHaveLength(1);
  });

  test("a panel swapped into empty space falls", () => {
    const d = new PanelDriver(["..R...", "..G...", "..B..."]).swapAt(2, 2);
    expect(d.panels[0]).toBe("...R..");
    d.frames(40);
    expect(d.panels).toEqual(["..G...", "..BR.."]);
  });

  test("two empty cells don't count as a swap", () => {
    const d = new PanelDriver(["R....."]).swapAt(3, 0);
    expect(d.of("panelsSwapped")).toHaveLength(0);
  });

  test("garbage, clearing panels and panels in the air can't be swapped", () => {
    const garbage = new PanelDriver(["###...", "RGBYRG"]).swapAt(2, 1);
    expect(garbage.of("panelsSwapped")).toHaveLength(0);
    const clearing = new PanelDriver(["RRR.GB"]).frames(1).swapAt(2, 0);
    expect(clearing.of("panelsSwapped")).toHaveLength(0);
    const hovering = new PanelDriver(["..R...", "..G...", "..B..."]).swapAt(2, 1).frames(6).swapAt(2, 2);
    expect(hovering.of("panelsSwapped")).toHaveLength(1);
  });

  test("a panel pulled from under others lets them fall", () => {
    const d = new PanelDriver(["..R...", "..G...", "..B..."]).swapAt(2, 0).frames(40);
    expect(d.panels).toEqual(["..R...", "..GB.."]);
  });
});

describe("clearing", () => {
  test.each([
    ["three in a row", ["RRR..."], 3],
    ["three in a column", ["R.....", "R.....", "R....."], 3],
    ["a cross", ["..R...", "RRRRR.", "GYRGY."], 7],
    ["both directions at once", ["R.....", "R.....", "RRR..."], 5],
    ["two colors at once", ["RRRGGG"], 6],
    ["not two", ["RR.RR."], 0],
    ["not a square or a diagonal", ["RRG...", "RRY..."], 0],
  ])("%s", (_, rows, panels) => {
    const d = new PanelDriver(rows).frames(1);
    expect(d.clears.map((c) => c.panels)).toEqual(panels > 0 ? [panels] : []);
  });

  test("three panels are gone after 42 frames, and what lay on them comes down", () => {
    const d = new PanelDriver(["G.....", "RRR.Y."]).frames(1);
    expect(d.view.clearing).toHaveLength(3);
    d.frames(41);
    expect(d.panels).toEqual(["G.....", "RRR.Y."]);
    d.frames(1);
    expect(d.panels).toEqual(["G.....", "....Y."]);
    expect(d.frames(12).panels).toEqual(["G...Y."]);
  });

  test.each([[4, 46], [6, 54]])("%i panels are gone after %i frames", (panels, frames) => {
    const d = new PanelDriver(["R".repeat(panels).padEnd(6, ".")]).frames(1);
    expect(d.until(() => d.view.clearing.length === 0)).toBe(frames);
  });

  test("a plain clear of three adds no pause: the stack rises on as soon as it is over", () => {
    const d = new PanelDriver(["RRR.Y."]).frames(1 + 42);
    expect(d.panels).toEqual(["....Y."]);
    // The rise has begun on the frame the panels went.
    d.frames(238);
    expect(d.panels).toHaveLength(1);
    expect(d.frames(1).panels).toHaveLength(2);
  });

  test("nor does a second clear of three beside it, which is no chain", () => {
    const d = new PanelDriver(["RRR...", "BBYBGY"]).frames(1).swapAt(2, 0);
    d.until(() => d.clears.length === 2);
    d.until(() => d.view.clearing.length === 0);
    expect(d.frames(238).panels).toHaveLength(1);
    expect(d.frames(1).panels).toHaveLength(2);
  });

  test("the stack stands still while something clears", () => {
    const d = new PanelDriver(["RRGRGG", "GBYBYG"]).frames(100).swapAt(2, 1);
    d.until(() => d.view.clearing.length > 0);
    const { sixteenths } = d.view.rising!;
    expect(sixteenths).toBeGreaterThan(0);
    while (d.view.clearing.length > 0) {
      expect(d.view.rising!.sixteenths).toBe(sixteenths);
      d.frames(1);
    }
  });

  test.each([[1, 60], [2, 120], [3, 180], [4, 180]])("%i combos at a time pause the rise for %i frames", (count, pause) => {
    // Each row clears six panels after one swap.
    const rows = ["RRGRGG", "BBYBYY", "RRGRGG", "BBYBYY"].slice(-count);
    const d = new PanelDriver([...rows, "RGBYRG"]);
    for (let y = count; y >= 1; y--) d.swapAt(2, y);
    d.until(() => d.clears.length === count);
    expect(d.clears.map((c) => c.panels)).toEqual(rows.map(() => 6));
    d.until(() => d.view.clearing.length === 0);
    const waited = d.until(() => d.panels.length > 1);
    // It rose for a while before the first clear.
    const first = new PanelDriver([...rows, "RGBYRG"]).swapAt(2, count);
    first.until(() => first.clears.length > 0);
    const risenBefore = first.match.roundFrame - 1;
    expect(waited + 1).toBe(pause + 240 - risenBefore);
  });

  test.each([
    ["a chain of two", ["..G...", "..R...", "..R...", "Y.RGGY"], 2, 60],
    ["a chain of three", ["..B...", "..G...", "..R...", "..R...", "BBRGG."], 3, 120],
  ])("%s pauses the rise once for each link from the second on", (_, rows, links, pause) => {
    const d = new PanelDriver(rows);
    d.until(() => d.clears.length === links);
    expect(d.clears.map((c) => c.panels)).toEqual(Array.from({ length: links }, () => 3));
    d.until(() => d.view.streaks.length === 0);
    const height = d.panels.length;
    expect(d.until(() => d.panels.length > height) + 1).toBe(pause + 240);
  });
});

describe("raising the stack by hand", () => {
  test("a press brings in one whole row, and holding brings more", () => {
    const d = new PanelDriver(["RGBYRG"]).frames(1, Button.Raise).frames(15);
    expect(d.panels).toHaveLength(2);
    expect(d.frames(100).panels).toHaveLength(2);
    expect(d.frames(48, Button.Raise).panels).toHaveLength(5);
  });

  test("holding it during a clear raises as soon as that is over", () => {
    const d = new PanelDriver(["RRR.Y."]).frames(1 + 41, Button.Raise);
    expect(d.panels).toEqual(["RRR.Y."]);
    expect(d.frames(15, Button.Raise).panels).toHaveLength(1);
    expect(d.frames(1, Button.Raise).panels).toHaveLength(2);
  });

  test("presses during a clear bring in one row right after it, without its pause", () => {
    const d = new PanelDriver(["RRRRRR", "GBYBYG"]).frames(10).tap(Button.Raise, 3);
    d.until(() => d.view.clearing.length === 0);
    // The raise has begun on the frame the panels went.
    expect(d.frames(14).panels).toHaveLength(1);
    expect(d.frames(1).panels).toHaveLength(2);
    expect(d.frames(230).panels).toHaveLength(2);
  });

  test("a press while panels of a chain are in the air waits for the chain to end", () => {
    const d = new PanelDriver(["..G...", "..R...", "..R...", "Y.RGGY"]).frames(2);
    d.until(() => d.view.clearing.length === 0);
    d.tap(Button.Raise);
    d.until(() => d.clears.length === 2);
    expect(d.panels).toHaveLength(1);
    d.until(() => d.view.streaks.length === 0);
    expect(d.frames(15).panels).toHaveLength(2);
    expect(d.frames(230).panels).toHaveLength(2);
  });

  test("a raise under way when a clear starts is dropped", () => {
    const d = new PanelDriver(["RRGR.Y"]).swapAt(2, 1).tap(Button.SoftDrop).tap(Button.Raise).frames(1, Button.Swap);
    d.until(() => d.clears.length === 1);
    expect(d.panels).toHaveLength(1);
    d.until(() => d.view.clearing.length === 0);
    // A raise takes 16 frames at most. This is the rest of a normal rise.
    expect(d.until(() => d.panels.length === 2)).toBeGreaterThan(150);
  });

  test("a raise under way when a combo clears is dropped, and the combo's pause stays", () => {
    const d = new PanelDriver(["RRGRGG", "GBYBYG"]).swapAt(2, 2).tap(Button.SoftDrop).tap(Button.Raise).frames(1, Button.Swap);
    d.until(() => d.clears.length === 1);
    expect(d.clears).toMatchObject([{ panels: 6 }]);
    d.until(() => d.view.clearing.length === 0);
    const { rising } = d.view;
    expect(d.frames(59).view.rising).toEqual(rising);
    expect(d.until(() => d.panels.length === 2)).toBeGreaterThan(100);
  });

  test("a press during a clear still counts after an earlier raise was dropped", () => {
    const d = new PanelDriver(["RRGR.Y"]).swapAt(2, 1).tap(Button.SoftDrop).tap(Button.Raise).frames(1, Button.Swap);
    d.until(() => d.clears.length === 1);
    d.tap(Button.Raise);
    d.until(() => d.view.clearing.length === 0);
    expect(d.frames(16).panels).toHaveLength(2);
  });

  test("a button still held when its own row clears doesn't count as another press", () => {
    const d = new PanelDriver(["R.....", "R....."], "modern", 1, `RGBYRG${CALM}`).frames(16 + 10, Button.Raise);
    expect(d.clears).toHaveLength(1);
    d.until(() => d.view.clearing.length === 0);
    expect(d.frames(150).panels).toEqual([".GBYRG"]);
  });

  test("a press during a clear is forgotten when the stack is at the top after it", () => {
    const d = new PanelDriver([...TOWER, "BRRR.Y"]).frames(1).tap(Button.Raise);
    d.until(() => d.view.clearing.length === 0);
    expect(d.panels).toHaveLength(12);
    // Room again: the topmost panel comes down.
    d.swapAt(0, 11).frames(60);
    expect(d.panels).toHaveLength(11);
  });

  test("never pushes panels past the top", () => {
    const d = new PanelDriver(HIGH).frames(16, Button.Raise);
    expect(d.panels).toHaveLength(12);
    // The frame that brought the row in was the first one at the top.
    d.frames(118, Button.Raise);
    expect(d.view.alive).toBe(true);
    expect(d.frames(1, Button.Raise).view.alive).toBe(false);
  });
});

describe("time to act at the top", () => {
  /** Three panels that clear after a swap, far below the top. */
  const board = [...TOWER, "BRRGRY"];

  test("a clear holds the idle count, however short it is", () => {
    const d = new PanelDriver(board).swapAt(3, 0);
    d.until(() => d.clears.length === 1);
    const idleBefore = d.match.roundFrame - 1;
    d.frames(41);
    expect(d.view.clearing).toHaveLength(3);
    expect(d.view.alive).toBe(true);
    // The frame on which the clear ends is idle again.
    expect(d.frames(119 - idleBefore).view.alive).toBe(true);
    expect(d.frames(1).view.alive).toBe(false);
  });

  test("the player can swap during it, and coming down from the top starts the count again", () => {
    const d = new PanelDriver(board).swapAt(3, 0);
    d.until(() => d.clears.length === 1);
    d.swapAt(0, 11);
    d.until(() => d.panels.length === 11);
    expect(d.frames(200).view.alive).toBe(true);
  });
});

describe("chains", () => {
  test("the player swaps while panels clear and builds a chain that way", () => {
    // The G on the third R only makes three once G and Y have traded places.
    const still = new PanelDriver(["..G...", "RRRGYG"]).frames(200);
    expect(still.clears).toHaveLength(1);
    const d = new PanelDriver(["..G...", "RRRGYG"]).frames(1).swapAt(4, 0);
    expect(d.view.clearing).toHaveLength(3);
    d.until(() => d.clears.length === 2);
    expect(d.clears.map((c) => c.chain)).toEqual([1, 2]);
    expect(d.view.streaks).toEqual([{ kind: "chain", length: 2 }]);
    expect(attacks(d)).toEqual([]);
    d.frames(80);
    expect(attacks(d)).toEqual([[6]]);
    expect(d.view.streaks).toEqual([]);
  });

  test("a chain of three sends two full rows, once it is over", () => {
    // Red goes, green comes down to the other greens, and then blue to the blues.
    const d = new PanelDriver(["..B...", "..G...", "..R...", "..R...", "BBRGG."]);
    d.until(() => d.clears.length === 3);
    expect(attacks(d)).toEqual([]);
    d.frames(100);
    expect(d.clears.map((c) => c.chain)).toEqual([1, 2, 3]);
    expect(attacks(d)).toEqual([[12]]);
  });

  test("a clear that has nothing to do with the chain doesn't lengthen it", () => {
    const d = new PanelDriver(["RRR...", "BBYBGY"]).frames(1).swapAt(2, 0).frames(10);
    expect(d.clears.map((c) => c.chain)).toEqual([1, 1]);
    expect(attacks(d.frames(300))).toEqual([]);
  });
});

describe("combos", () => {
  test.each([
    [3, ["RRR..."], []],
    [4, ["RRRR.."], [3]],
    [5, ["RRRRR."], [4]],
    [6, ["RRRRRR"], [5]],
    [7, ["R.....", "R.....", "RRRRR."], [6]],
    [8, ["R.....", "R.....", "RRRRRR"], [3, 4]],
    [9, ["R.....", "R.....", "R.....", "RRRRRR"], [4, 5]],
    [10, ["R....R", "R....R", "RRRRRR"], [5, 5]],
    [11, ["R.....", "R....R", "R....R", "RRRRRR"], [6, 6]],
    [12, ["GGGGGG", "RRRRRR"], [6, 6]],
  ])("%i panels", (panels, rows, blocks) => {
    const d = new PanelDriver(rows).frames(1);
    expect(d.clears.map((c) => c.panels)).toEqual([panels]);
    expect(attacks(d)).toEqual(blocks.length > 0 ? [blocks] : []);
    expect(d.sent).toBe(blocks.reduce((sum, width) => sum + width, 0));
  });
});

describe("garbage blocks", () => {
  test("a clear beside a block turns its bottom row into panels, one row at a time", () => {
    const d = new PanelDriver(["######", "######", "RRRGBG"]).frames(1);
    expect(d.clears[0]!.blocks).toBe(1);
    // 30 frames and 4 for each of 3 panels and the 6 cells of garbage that turn.
    d.frames(65);
    expect(d.panels.slice(0, 2)).toEqual(["######", "######"]);
    d.frames(1);
    expect(d.panels[0]).toBe("######");
    expect(d.panels[1]).toMatch(/^[RGBY]{6}$/);
    d.frames(60);
    expect(d.panels.filter((row) => row.includes("#"))).toEqual(["######"]);
  });

  test.each([
    ["a block of four rows takes no longer than one of a single row", ["######", "######", "######", "######", "RRRGBG"], 1, 66],
    ["a narrow block counts only its own cells", ["###...", "###...", "RRRGBG"], 1, 54],
    ["a block that turns because it touches another counts too", ["===...", "######", "RRRGBG"], 2, 78],
  ])("%s", (_, rows, blocks, frames) => {
    const d = new PanelDriver(rows).frames(1);
    expect(d.clears[0]!.blocks).toBe(blocks);
    expect(d.until(() => d.view.clearing.length === 0)).toBe(frames);
  });

  test("a clear that doesn't touch the block leaves it alone", () => {
    const d = new PanelDriver(["....##", "....##", "RRR.GB"]).frames(250);
    expect(d.clears[0]!.blocks).toBe(0);
    expect(d.panels.join("").match(/#/g)).toHaveLength(4);
  });

  test("blocks fall whole and rest on their highest support", () => {
    const d = new PanelDriver([".####.", ".R....", ".G...."]).frames(30);
    expect(d.panels).toEqual([".####.", ".R....", ".G...."]);
    d.swapAt(0, 1).frames(30);
    expect(d.panels).toEqual([".####.", "RG...."]);
  });

  test("panels made from garbage continue the chain", () => {
    // Whatever colors come, some seed makes a match of them.
    const chains = Array.from({ length: 40 }, (_, seed) =>
      Math.max(...new PanelDriver(["######", "######", "RRRGBG", "GBYGYB"], "modern", seed + 1).frames(400).clears.map((c) => c.chain)),
    );
    expect(Math.max(...chains)).toBeGreaterThanOrEqual(2);
  });
});

describe("garbage between Panel and other games (GDD 3)", () => {
  const EMPTY_PANEL = panelSetup(["RGBYRG"]);
  const SIX = panelSetup(["RRRRRR"]);
  const EIGHT = panelSetup(["R.....", "R.....", "RRRRRR"]);

  test("a quad arrives as one solid block of two rows, a double as a narrow one", () => {
    const half = percentages({ tetra: { panel: 50 }, panel: { tetra: 100 } });
    const quad = new VersusDriver(QUAD, EMPTY_PANEL, half).drop(0);
    expect(quad.waiting).toEqual([0, 12]);
    quad.frames(60);
    expect(quad.of("garbageLanded", 1)).toMatchObject([{ units: 12 }]);
    expect(printPanels(quad.view(1))).toEqual(["######", "######", "RGBYRG"]);
    const double = new VersusDriver(DOUBLE, EMPTY_PANEL, half).drop(0).frames(60);
    expect(printPanels(double.view(1))[0]!.replaceAll(".", "")).toBe("###");
  });

  test("less than 3 units wait for more, and the shape shows what comes", () => {
    const d = new VersusDriver(EMPTY_PANEL, EMPTY_TETRA).give(0, 2).frames(60);
    expect(d.view(0).waitingGarbage).toBe(2);
    expect(d.view(0).incoming).toEqual([]);
    d.give(0, 7);
    expect(d.of("garbageLanded", 0)).toHaveLength(0);
    d.frames(60);
    expect(d.of("garbageLanded", 0).map((e) => e.units)).toEqual([6, 3]);
  });

  test("at most 4 full rows at once from another game, and no limit from Panel", () => {
    const landedFirst = (opponent: typeof EMPTY_TETRA) => {
      const d = new VersusDriver(EMPTY_PANEL, opponent).give(0, 40);
      d.until(() => d.of("garbageLanded", 0).length > 0);
      d.frames(10);
      return d.of("garbageLanded", 0).reduce((sum, e) => sum + e.units, 0);
    };
    expect(landedFirst(EMPTY_TETRA)).toBe(24);
    expect(landedFirst(EMPTY_BLOB)).toBe(24);
    expect(landedFirst(EMPTY_PANEL)).toBe(40);
  });

  test("nothing lands while panels clear", () => {
    const d = new VersusDriver(panelSetup(["RRR.YG"]), EMPTY_TETRA).frames(1).give(0, 6);
    d.frames(40);
    expect(d.view(0).waitingGarbage).toBe(6);
    d.frames(30);
    expect(d.of("garbageLanded", 0)).toHaveLength(1);
  });

  test("a stack that touches the top holds nothing back, and garbage lands on top of all of it", () => {
    const atTop = new VersusDriver(panelSetup(["GBYRGB", ...HIGH]), EMPTY_TETRA).give(0, 6).frames(10);
    expect(atTop.of("garbageLanded", 0)).toMatchObject([{ units: 6 }]);
    expect(printPanels(atTop.view(0)).slice(0, 2)).toEqual(["######", "GBYRGB"]);

    const inHiddenRow = new VersusDriver(panelSetup(["RGBYRG", "GBYRGB", ...HIGH]), EMPTY_TETRA).give(0, 36).frames(80);
    expect(inHiddenRow.of("garbageLanded", 0).map((e) => e.units)).toEqual([24, 12]);
    expect(printPanels(inHiddenRow.view(0))[0]).toBe("RGBYRG");
  });

  test("another Panel player gets the combo's own blocks, others its units at their percentage", () => {
    const full = percentages({ panel: { panel: 100 } });
    expect(new VersusDriver(EIGHT, EMPTY_PANEL, full).frames(60).of("garbageLanded", 1).map((e) => e.units)).toEqual([3, 4]);
    const less = percentages({ panel: { panel: 50, tetra: 100, blob: 40 } });
    // At 50%, less than 3 units wait for more, so the two blocks become one of 3.
    expect(new VersusDriver(EIGHT, EMPTY_PANEL, less).frames(60).of("garbageLanded", 1).map((e) => e.units)).toEqual([3]);
    expect(new VersusDriver(EIGHT, EMPTY_TETRA, less).frames(1).waiting).toEqual([0, 7]);
    expect(new VersusDriver(SIX, EMPTY_BLOB, less).frames(1).waiting).toEqual([0, 2]); // 40% of 5
  });

  test("its attack cancels waiting garbage first", () => {
    const d = new VersusDriver(SIX, EMPTY_PANEL, { ...percentages({ panel: { panel: 50 } }), openerPlacements: 0 });
    d.give(0, 12);
    expect(d.of("garbageCancelled", 0)).toMatchObject([{ units: 2 }]); // 50% of 5
    expect(d.waiting).toEqual([10, 0]);
  });
});

describe("opener protection counts swaps", () => {
  /** Swaps this often, then clears six panels (5 units) against 20 waiting. */
  function cancelledAfter(swaps: number, tuning = {}): number {
    const d = new VersusDriver(panelSetup(["RRGRGG", "GBYBYG"]), EMPTY_TETRA, tuning);
    // The cursor goes to the bottom row, where these swaps change nothing for the row above.
    for (let i = 0; i < 4; i++) d.frames(1, Button.SoftDrop).frames(1);
    for (let i = 0; i < swaps - 1; i++) d.frames(1, Button.Swap).frames(5);
    if ((swaps - 1) % 2 === 1) throw new Error("Use an odd number of swaps");
    d.frames(1, Button.Up).frames(1);
    // On its way, so that it can be cancelled but doesn't land yet.
    d.match.step([], [{ seat: 0, units: 20, frame: d.match.roundFrame, readyFrame: d.match.roundFrame + 60 }]);
    d.frames(1, Button.Swap).frames(6);
    return d.of("garbageCancelled", 0).reduce((sum, e) => sum + e.units, 0);
  }

  test("a smaller attack cancels twice as much up to the measured number of swaps", () => {
    expect(PANEL_OPENER_SWAPS).toBeGreaterThanOrEqual(15);
    const last = PANEL_OPENER_SWAPS - (1 - (PANEL_OPENER_SWAPS % 2));
    const once = cancelledAfter(last + 2);
    expect(once).toBeGreaterThan(0);
    expect(cancelledAfter(last)).toBe(2 * once);
    expect(cancelledAfter(1, { openerPlacements: 0 })).toBe(once);
    // The host's setting works for Panel too: twice the placements, twice the swaps.
    expect(cancelledAfter(last + 2, { openerPlacements: 28 })).toBe(2 * once);
  });
});

test("Panel is built with both presets", () => {
  expect(builtBoards().filter((b) => b.gameMode === "panel").map((b) => b.rulePreset)).toEqual(["classic", "modern"]);
});
