// GDD 2.3. Expected values are typed from the GDD.
// Rows: capital letters are viruses, small ones single halves. 1 2 3 are red, yellow and blue left halves
// whose partner is the letter to the right; 4 5 6 are bottom halves whose partner is the letter above.
import { describe, expect, test } from "vitest";
import type { BoardSetup } from "../../src/core/board";
import { colorOf, isVirus } from "../../src/core/capsule/capsuleCells";
import { Button, CapsuleDriver, FOUR_LINES } from "../support/capsule";
import { percentages } from "../support/percentages";
import { EMPTY_BLOB, EMPTY_TETRA, QUAD, TWO_CHAIN, VersusDriver } from "../support/versus";

const PRESETS = ["classic", "modern"] as const;
const SAFE = "R......B";
const tall = (count: number, row = "R......."): string[] => Array.from({ length: count }, (_, i) => (i % 2 === 0 ? row : row.replace(/R/g, "B")));

/** Capsules for column 4, red below blue. They clear 1, 2, 3 and 5 lines, with cascades where there are more than 2. FOUR_LINES is one more. */
const ONE_LINE = ["rrr....."];
const TWO_LINES = ["bbb.....", "rrr....."];
const THREE_LINES = ["y.......", "y.......", "y.......", "bbb.....", "rrr.....", "yybb...."];
const FIVE_LINES = ["yyy.....", "yyy.....", "yyy.....", "bbb.....", "rrr.....", "yyyb...."];

/** Whether four or more equal colors stand in a line, checked cell by cell. */
function hasLine(cells: Uint8Array): boolean {
  const color = (x: number, y: number) => (x < 8 && y < 16 && cells[y * 8 + x] ? colorOf(cells[y * 8 + x]!) : -1);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 8; x++) {
      const own = color(x, y);
      if (own < 0) continue;
      if ([1, 2, 3].every((i) => color(x + i, y) === own) || [1, 2, 3].every((i) => color(x, y + i) === own)) return true;
    }
  }
  return false;
}

describe.each([
  { preset: "classic" as const, shown: 1, gravity: 36, delay: 12, interval: 4 },
  { preset: "modern" as const, shown: 3, gravity: 30, delay: 10, interval: 2 },
])("$preset", ({ preset, shown, gravity, delay, interval }) => {
  test("the board is 8 × 16 plus 2 hidden rows, and a capsule appears lying in the middle", () => {
    const d = new CapsuleDriver(preset, [], "RB");
    expect(d.view).toMatchObject({ width: 8, visibleHeight: 16, height: 18, hold: null });
    expect(d.capsule).toEqual(["3,15 R", "4,15 B"]);
  });

  test(`${shown} next capsules are shown, and they arrive in order`, () => {
    const d = new CapsuleDriver(preset, [], "RYYBBRRBYR");
    expect(d.view.next).toHaveLength(shown);
    const upcoming = d.view.next.map((p) => p.cells.map((c) => c.tile));
    for (const tiles of upcoming) expect(d.place().view.falling.map((c) => c.tile)).toEqual(tiles);
  });

  test("it starts with 12 viruses in the bottom 6 rows, and never with a match", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { cells } = new CapsuleDriver(preset, undefined, "", seed).view;
      expect(cells.filter((tile) => tile > 0)).toHaveLength(12);
      expect(cells.subarray(48).every((tile) => tile === 0)).toBe(true);
      expect(new Set([...cells].filter(Boolean).map(colorOf)).size).toBe(3);
      expect(hasLine(cells), `seed ${seed}`).toBe(false);
    }
  });

  test("three colors are dealt evenly", () => {
    const count = [0, 0, 0];
    for (let seed = 1; seed <= 400; seed++) {
      for (const { tile } of new CapsuleDriver(preset, [], "", seed).view.falling) count[colorOf(tile)]!++;
    }
    for (const n of count) expect(Math.abs(n - 800 / 3)).toBeLessThan(60);
  });

  test(`gravity is ${gravity} frames per row`, () => {
    const d = new CapsuleDriver(preset, []).frames(gravity - 1);
    expect(d.lowestFallingRow).toBe(15);
    expect(d.frames(1).lowestFallingRow).toBe(14);
    expect(d.frames(gravity - 1).lowestFallingRow).toBe(14);
    expect(d.frames(1).lowestFallingRow).toBe(13);
  });

  test(`sideways repeat starts after ${delay} frames and then runs every ${interval}`, () => {
    const d = new CapsuleDriver(preset, []);
    const xAfter = (frames: number) => d.frames(frames, Button.Right).fallingColumns[0];
    expect(xAfter(1)).toBe(4);
    expect(xAfter(delay - 1)).toBe(4);
    expect(xAfter(1)).toBe(5);
    expect(xAfter(interval - 1)).toBe(5);
    expect(xAfter(1)).toBe(6);
    expect(xAfter(30)).toBe(6);
  });
});

describe("locking", () => {
  const landed = (d: CapsuleDriver) => {
    while (d.lowestFallingRow > 0) d.frames(1, Button.SoftDrop);
    return d;
  };
  const locks = (d: CapsuleDriver) => d.of("pieceLocked").length;

  test("Classic locks on the failed gravity step", () => {
    const d = landed(new CapsuleDriver("classic", []));
    expect(locks(d.frames(35))).toBe(0);
    expect(locks(d.frames(1))).toBe(1);
  });

  test("Modern locks after 30 grounded frames, and moving doesn't restart them", () => {
    const d = landed(new CapsuleDriver("modern", []));
    expect(locks(d.frames(20).frames(1, Button.Left).frames(8))).toBe(0);
    expect(locks(d.frames(1))).toBe(1);
  });

  test("only Modern has a ghost and a hard drop", () => {
    const modern = new CapsuleDriver("modern", [SAFE]);
    expect(modern.view.ghost.map((c) => `${c.x},${c.y}`)).toEqual(["3,0", "4,0"]);
    expect(locks(modern.frames(1, Button.HardDrop))).toBe(1);
    const classic = new CapsuleDriver("classic", [SAFE]);
    expect(classic.view.ghost).toEqual([]);
    expect(locks(classic.frames(1, Button.HardDrop))).toBe(0);
  });
});

describe.each(PRESETS)("%s rotation", (preset) => {
  test("both ways, with the bottom left cell always filled", () => {
    const seen = (button: number) => {
      const d = new CapsuleDriver(preset, [], "RB").lowerTo(8);
      return Array.from({ length: 4 }, () => d.tap(button).capsule);
    };
    expect(seen(Button.RotateCw)).toEqual([["3,8 B", "3,9 R"], ["3,8 B", "4,8 R"], ["3,8 R", "3,9 B"], ["3,8 R", "4,8 B"]]);
    expect(seen(Button.RotateCcw)).toEqual([["3,8 R", "3,9 B"], ["3,8 B", "4,8 R"], ["3,8 B", "3,9 R"], ["3,8 R", "4,8 B"]]);
  });

  test("lying down against the right wall moves it one cell left", () => {
    const d = new CapsuleDriver(preset, [], "RB").tap(Button.RotateCw).tap(Button.Right, 4);
    expect(d.capsule).toEqual(["7,15 B", "7,16 R"]);
    expect(d.tap(Button.RotateCw).capsule).toEqual(["6,15 B", "7,15 R"]);
  });
});

test("a capsule stuck upright in a gap: Classic can't turn, and Modern climbs out or flips with one press", () => {
  const well = tall(5, "R.R.R.R.");
  const classic = new CapsuleDriver("classic", well, "RB").tap(Button.RotateCw).lowerTo(4);
  expect(classic.tap(Button.RotateCw).capsule).toEqual(["3,4 B", "3,5 R"]);
  expect(classic.tap(Button.Rotate180).capsule).toEqual(["3,4 B", "3,5 R"]);
  const modern = new CapsuleDriver("modern", well, "RB").tap(Button.RotateCw).lowerTo(4);
  expect(modern.tap(Button.Rotate180).capsule).toEqual(["3,4 R", "3,5 B"]);
  expect(modern.tap(Button.RotateCw).capsule).toEqual(["3,5 R", "4,5 B"]);
});

test("standing up under an overhang: Classic can't, and Modern moves aside", () => {
  // The virus at column 4 leaves one row of room above the floor.
  const rows = ["...R....", "........"];
  const under = (preset: "classic" | "modern") =>
    new CapsuleDriver(preset, rows, "RB").tap(Button.Right).lowerTo(0).tap(Button.Left).tap(Button.RotateCw).capsule;
  expect(under("classic")).toEqual(["3,0 R", "4,0 B"]);
  expect(under("modern")).toEqual(["4,0 B", "4,1 R"]);
});

describe.each(PRESETS)("%s clearing and falling", (preset) => {
  test("four in a straight line clear, across or up, and viruses count", () => {
    const across = new CapsuleDriver(preset, ["Rr...B.."], "RR").tap(Button.Left).place();
    expect(across.stack).toEqual([".....B.."]);
    const up = new CapsuleDriver(preset, ["...r....", "...R...B"], "RR").tap(Button.RotateCw).place();
    expect(up.stack).toEqual([".......B"]);
  });

  test("three don't, and neither do four around a corner", () => {
    const d = new CapsuleDriver(preset, ["...R....", "..RB...."], "RR").tap(Button.RotateCw).place();
    expect(d.of("capsulesCleared")).toEqual([]);
  });

  test("the first clear comes 18 frames after the lock and the next 36 later", () => {
    const d = new CapsuleDriver(preset, THREE_LINES, "RBYB").tap(Button.RotateCcw).dropPiece();
    const lines = () => d.of("capsulesCleared").map((e) => e.totalLines);
    expect(d.frames(17).of("capsulesCleared")).toEqual([]);
    expect(d.view.clearing).toHaveLength(8);
    expect((d.frames(1), lines())).toEqual([2]);
    expect((d.frames(35), lines())).toEqual([2]);
    expect((d.frames(1), lines())).toEqual([2, 3]);
    expect(d.view.streaks).toEqual([{ kind: "chain", length: 2 }]);
    expect(d.frames(23).view.falling).toEqual([]);
    expect(d.frames(1).view.falling).toHaveLength(2);
  });

  test("linked halves rest on either one, and fall separately once one is cleared", () => {
    const linked = new CapsuleDriver(preset, ["...1b...", "...R....", "........"], "YY").tap(Button.Left, 3).place();
    expect(linked.stack.at(-3)).toBe("...1b...");
    // Four red clear the left half, and the blue one falls to the floor.
    const split = new CapsuleDriver(preset, ["...1b...", "...R...B", "...R...."], "RY").tap(Button.RotateCw).place();
    expect(split.of("capsulesCleared")).toEqual([]);
    const cut = new CapsuleDriver(preset, ["...1b...", "...R...B", "...R...."], "YR").tap(Button.RotateCw).place();
    expect(cut.of("capsulesCleared")).toHaveLength(1);
    expect(cut.stack).toEqual([".......B", "...yb..."]);
  });

  test("viruses don't fall", () => {
    const d = new CapsuleDriver(preset, ["...B....", "R.......", "R.......", "R......."], "RY").tap(Button.RotateCcw).tap(Button.Left, 3).place();
    expect(d.stack).toEqual(["...B....", "........", "........", "y......."]);
  });

  test("a player loses when a new capsule has no room", () => {
    const d = new CapsuleDriver(preset, tall(14, "...R...."), "BYBYBY");
    expect(d.place().view.alive).toBe(true);
    expect(new CapsuleDriver(preset, tall(15, "...R...."), "YYBYBY").place().view.alive).toBe(false);
  });
});

describe.each(PRESETS)("%s raising", (preset) => {
  const raises = (d: CapsuleDriver) => d.of("virusesRaised").length;

  test("moves everything up, the falling capsule included, and adds a row of 3 or 4 viruses", () => {
    const counts = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const d = new CapsuleDriver(preset, ["..1y....", "..B....."], "RB", seed);
      d.frames(1, Button.Raise);
      expect(d.capsule).toEqual(["3,16 R", "4,16 B"]);
      expect(d.stack.slice(0, 2)).toEqual(["..1y....", "..B....."]);
      counts.add(d.viruses - 1);
    }
    expect([...counts].sort()).toEqual([3, 4]);
  });

  test("a raised row is never a ready-made match", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const d = new CapsuleDriver(preset, ["RYBRYBRY", "RYBRYBRY", "RYBRYBRY"], "", seed).frames(1, Button.Raise);
      expect(hasLine(d.view.cells), `seed ${seed}`).toBe(false);
      d.frames(60, Button.Raise);
      expect(hasLine(d.view.cells), `seed ${seed}`).toBe(false);
    }
  });

  test("there is a second between raises", () => {
    const d = new CapsuleDriver(preset, []).frames(1, Button.Raise);
    expect(raises(d)).toBe(1);
    expect(raises(d.frames(59, Button.Raise))).toBe(1);
    expect(raises(d.frames(1, Button.Raise))).toBe(2);
  });

  test("a press while the board settles counts once the next capsule is there", () => {
    const d = new CapsuleDriver(preset, [SAFE]).dropPiece().tap(Button.Raise);
    expect(raises(d)).toBe(0);
    d.until(() => raises(d) === 1, 30);
  });

  test("pushing anything past the top loses", () => {
    const full = new CapsuleDriver(preset, tall(17));
    expect(full.view.alive).toBe(true);
    expect(full.frames(1, Button.Raise).view.alive).toBe(true);
    expect(full.frames(60, Button.Raise).view.alive).toBe(false);
  });
});

describe.each(PRESETS)("%s stall protection", (preset) => {
  const automatic = (d: CapsuleDriver, frames: number) => d.frames(frames).of("virusesRaised").length;

  test("after 10 seconds without viruses the board raises itself by one row", () => {
    const d = new CapsuleDriver(preset, ["r......."]);
    expect(automatic(d, 599)).toBe(0);
    d.until(() => d.of("virusesRaised").length > 0, 25);
    expect(automatic(d, 900)).toBe(1);
  });

  test("not while there are viruses, garbage waits or the stack is above half height", () => {
    expect(automatic(new CapsuleDriver(preset, [SAFE]), 700)).toBe(0);
    const halves = (count: number) => tall(count).map((row) => row.toLowerCase());
    expect(automatic(new CapsuleDriver(preset, halves(9)), 700)).toBe(0);
    expect(automatic(new CapsuleDriver(preset, halves(8)), 640)).toBe(1);
    // Garbage given just before the end of the 10 seconds waits until the capsule has landed.
    const d = new CapsuleDriver(preset, []);
    d.until(() => d.match.roundFrame >= 560 && d.view.falling.length > 0 && d.lowestFallingRow > 8);
    d.frames(1, 0, 2);
    d.until(() => d.of("garbageLanded").length > 0);
    expect(d.match.roundFrame).toBeGreaterThan(600);
    expect(d.of("virusesRaised")).toEqual([]);
  });
});

describe.each(PRESETS)("%s attack", (preset) => {
  const attacks = (rows: string[], pieces = "RB") =>
    new CapsuleDriver(preset, rows, pieces).tap(Button.RotateCcw).place().of("attack").map(({ units, sameGame }) => ({ units, sameGame }));

  test.each([
    ["2 lines", TWO_LINES, 4, 4],
    ["3 lines", THREE_LINES, 8, 8],
    ["4 lines", FOUR_LINES, 12, 12],
    ["5 lines", FIVE_LINES, 12, 12],
  ] as const)("%s, cascades counted together", (_, rows, units, pieces) => {
    expect(attacks([...rows])).toEqual([{ units, sameGame: [pieces] }]);
  });

  test("one line alone sends nothing", () => {
    expect(attacks(ONE_LINE)).toEqual([]);
  });

  test("each virus adds 2 units or 3 pieces, even with one line", () => {
    expect(attacks(["RRr....B"])).toEqual([{ units: 4, sameGame: [6] }]);
    expect(attacks(["bbb.....", "Rrr....Y"])).toEqual([{ units: 6, sameGame: [7] }]);
  });

  test("emptying the bottle adds 12 units or pieces, leaves the board alone and doesn't end the round", () => {
    const d = new CapsuleDriver(preset, ["Rrr...y."], "RB").tap(Button.RotateCcw).place();
    expect(d.of("attack")).toMatchObject([{ units: 2 + 12, sameGame: [3 + 12] }]);
    expect(d.of("capsulesCleared").map((e) => e.emptied)).toEqual([true]);
    expect(d.stack).toEqual(["...b..y."]);
    expect(d.match.phase).toBe("playing");
    // Without viruses, clearing on isn't emptying it again.
    expect(attacks(TWO_LINES)).toEqual([{ units: 4, sameGame: [4] }]);
  });
});

describe.each(PRESETS)("%s receiving garbage", (preset) => {
  const landed = (d: CapsuleDriver) => d.of("garbageLanded").map((e) => e.units);
  const rows = (d: CapsuleDriver) => d.of("virusesRaised").filter((e) => e.garbage).length;
  const raises = (d: CapsuleDriver) => d.of("virusesRaised").filter((e) => !e.garbage).length;
  /** Garbage that can land only after this many frames. */
  const send = (d: CapsuleDriver, units: number, travel: number) => {
    const frame = d.match.roundFrame;
    d.events.push(...d.match.step([], [{ seat: 0, units, frame, readyFrame: frame + travel }]));
  };
  /** Capsules that don't clear anything when they pile up in the middle. */
  const CALM = "YBBYYBBYYBBYYBBYYBBY";

  test("at most 4 loose halves land after a placement that clears nothing, and the rest waits", () => {
    const d = new CapsuleDriver(preset, [SAFE], "YB").place(7);
    expect(landed(d)).toEqual([4]);
    expect(d.view.waitingGarbage).toBe(3);
    expect(d.stack.join("").replace(/[.RB1]/g, "").length).toBeGreaterThanOrEqual(4);
    d.place();
    expect(landed(d)).toEqual([4, 3]);
  });

  test("garbage also lands after a capsule that clears something", () => {
    const d = new CapsuleDriver(preset, ONE_LINE, "RBYY").tap(Button.RotateCcw).place(2);
    expect(d.of("capsulesCleared")).toHaveLength(1);
    expect(landed(d)).toEqual([2]);
  });

  test("4 pieces and a garbage row for 8 take turns, starting over with pieces once nothing waits", () => {
    const d = new CapsuleDriver(preset, [SAFE], CALM).place(40);
    for (let i = 1; i < 7; i++) d.place();
    expect(d.of("capsulesCleared")).toEqual([]);
    expect(landed(d)).toEqual([4, 8, 4, 8, 4, 8, 4]);
    expect(rows(d)).toBe(3);
    const again = new CapsuleDriver(preset, [SAFE], CALM).place(4).place(12).place();
    expect(landed(again)).toEqual([4, 4, 8]);
    // Also when more arrives while the last of it settles.
    const soon = new CapsuleDriver(preset, [SAFE], CALM).frames(1, 0, 4).dropPiece();
    soon.until(() => landed(soon).length > 0);
    soon.frames(1, 0, 12).until(() => soon.view.falling.length > 0);
    expect(landed(soon.place().place())).toEqual([4, 4, 8]);
  });

  test("a row also comes after a capsule that clears something, and moves the settled stack up", () => {
    const d = new CapsuleDriver(preset, ["RYBRYBRY"], "YBRYYYYYYB").place(12).place(0);
    expect(rows(d)).toBe(1);
    const clearing = new CapsuleDriver(preset, [...ONE_LINE, "BYBYBYBY", "BYBYBYBY"], "BYRBYYYY").tap(Button.Right, 4).place(12);
    clearing.tap(Button.RotateCcw).place();
    expect(clearing.of("capsulesCleared")).toHaveLength(1);
    expect(landed(clearing)).toEqual([4, 8]);
    expect(clearing.stack.slice(-3, -1)).toEqual(["BYBYBYBY", "BYBYBYBY"]);
  });

  test("with fewer than 8 ready, pieces land and the row stays due", () => {
    const d = new CapsuleDriver(preset, [SAFE], CALM).place(11).place();
    expect(landed(d)).toEqual([4, 4]);
    expect(rows(d)).toBe(0);
    expect(landed(d.place(5))).toEqual([4, 4, 8]);
    expect(d.view.waitingGarbage).toBe(0);
  });

  test("garbage still on the way doesn't pay for a row", () => {
    const d = new CapsuleDriver(preset, [SAFE], CALM).place(9);
    send(d, 10, 3000);
    d.place();
    expect(landed(d)).toEqual([4, 4]);
  });

  test("a row has 3 or 4 viruses and never makes a match by itself", () => {
    const counts = new Set<number>();
    for (let seed = 1; seed <= 100; seed++) {
      const d = new CapsuleDriver(preset, ["BRYBRYBR", "YBRYBRYB", ...Array<string>(3).fill("RYBRYBRY")], CALM, seed).place(12).dropPiece();
      d.until(() => rows(d) > 0);
      expect(d.view.clearing, `seed ${seed}`).toEqual([]);
      expect(hasLine(d.view.cells), `seed ${seed}`).toBe(false);
      counts.add(d.of("virusesRaised")[0]!.viruses);
      expect(d.viruses).toBe(40 + d.of("virusesRaised")[0]!.viruses);
    }
    expect([...counts].sort()).toEqual([3, 4]);
  });

  test("a row that pushes something past the top loses", () => {
    for (const [height, alive] of [[17, true], [18, false]] as const) {
      let tried = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const d = new CapsuleDriver(preset, tall(height), CALM, seed).place(12);
        if (!d.view.alive || d.view.cells[17 * 8 + 0] && height === 17) continue; // the pieces came down on the full column
        tried++;
        d.place();
        expect(d.view.alive, `${height} rows, seed ${seed}`).toBe(alive);
        expect(rows(d)).toBe(alive ? 1 : 0);
      }
      expect(tried).toBeGreaterThan(0);
    }
  });

  test("garbage rows change neither the next capsules, nor the wait between raises, nor in which columns a raise brings viruses", () => {
    const play = (garbage: number) => {
      const d = new CapsuleDriver(preset, [SAFE], "", 3).place(garbage).place();
      const next: unknown[] = [];
      for (let i = 0; i < 3; i++) {
        d.frames(i === 0 ? 1 : 60, Button.Raise);
        next.push(d.view.next, d.stack.at(-1)!.replace(/[RYB]/g, "V"));
      }
      return { next, raises: raises(d), rows: rows(d) };
    };
    const [quiet, hit] = [play(0), play(12)];
    expect(hit.next).toEqual(quiet.next);
    expect(quiet).toMatchObject({ raises: 3, rows: 0 });
    expect(hit).toMatchObject({ raises: 3, rows: 1 });
  });

  test("they come down in their own columns, apart from each other, in all colors", () => {
    const seen = { 1: new Set<string>(), 2: new Set<string>(), 3: new Set<string>(), 4: new Set<string>() };
    const colors = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      for (const count of [1, 2, 3, 4] as const) {
        // Viruses in a checkered row keep the halves apart from the floor and from matches.
        const d = new CapsuleDriver(preset, ["RYBRYBRY"], "YBRYRY", seed);
        d.frames(1, 0, count).dropPiece();
        d.until(() => landed(d).length > 0);
        const loose = d.stack.slice(0, -1);
        const columns = [0, 1, 2, 3, 4, 5, 6, 7].filter((x) => loose.some((row, i) => /[ryb]/.test(row[x]!) && !(i === loose.length - 1 && (x === 3 || x === 4))));
        expect(columns).toHaveLength(count);
        seen[count].add(columns.map((x) => x + 1).join());
        for (const letter of loose[0]!.replace(/[.1-3]/g, "")) colors.add(letter);
      }
    }
    expect([...seen[4]].sort()).toEqual(["1,3,5,7", "2,4,6,8"]);
    expect([...seen[3]].sort()).toEqual(["1,3,5", "2,4,6", "3,5,7", "4,6,8"]);
    expect([...seen[2]].sort()).toEqual(["1,5", "2,6", "3,7", "4,8"]);
    expect(seen[1].size).toBe(8);
    expect([...colors].sort()).toEqual(["b", "r", "y"]);
  });

  test("they look like what is waiting", () => {
    const d = new CapsuleDriver(preset, ["RYBRYBRY"], "YB").frames(1, 0, 4);
    const shown = d.view.incoming.flatMap((g) => g.shape.cells.map((c) => colorOf(c.tile)));
    d.dropPiece();
    const before = d.view.cells;
    d.until(() => landed(d).length > 0);
    const fresh = [...d.view.cells].flatMap((tile, i) => (tile !== before[i] ? [{ x: i % 8, color: colorOf(tile) }] : []));
    expect(fresh.sort((a, b) => a.x - b.x).map((c) => c.color)).toEqual(shown);
  });

  /** What is shown, soonest first: pieces as their number, rows as "row", and a "~" for what is on the way. */
  const shown = (d: CapsuleDriver) =>
    d.view.incoming.map((g) => `${g.onTheWay ? "~" : ""}${g.shape.cells.every((c) => isVirus(c.tile)) ? "row" : g.units}`);

  test("pieces and rows are shown in the order they will land", () => {
    const d = new CapsuleDriver(preset, [SAFE], CALM).frames(1, 0, 30);
    expect(shown(d)).toEqual(["4", "row", "4", "row", "4", "2"]);
    expect(d.view.incoming[1]).toMatchObject({ units: 8, shape: { width: 8, height: 1 } });
    expect(shown(d.place())).toEqual(["row", "4", "row", "4", "2"]);
    expect(shown(d.place())).toEqual(["4", "row", "4", "2"]);
  });

  test("a due row that isn't paid for yet comes after the pieces that land instead", () => {
    const d = new CapsuleDriver(preset, [SAFE], CALM).place(9);
    expect(shown(d)).toEqual(["4", "1"]);
    // By the capsule after next, what is on the way has arrived.
    send(d, 10, 3000);
    expect(shown(d)).toEqual(["4", "~row", "~3"]);
    const travelling = new CapsuleDriver(preset, [SAFE], CALM);
    send(travelling, 14, 3000);
    expect(shown(travelling)).toEqual(["~4", "~row", "~2"]);
  });

  test("what is shown first is what lands, down to a row's viruses", () => {
    let rowsSeen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const d = new CapsuleDriver(preset, undefined, "", seed);
      for (let i = 0; i < 12; i++) {
        d.until(() => d.view.falling.length > 0 || !d.view.alive);
        if (!d.view.alive) break;
        if (i % 3 === 0) d.frames(1, 0, 5 + ((seed * 7 + i) % 20));
        d.tap(i % 2 === 0 ? Button.Left : Button.Right, i % 4).dropPiece();
        const [before, cancelled] = [landed(d).length, d.of("garbageCancelled").length];
        let last = d.view;
        d.until(() => {
          if (landed(d).length > before || d.view.falling.length > 0 || !d.view.alive) return true;
          last = d.view;
          return false;
        });
        if (landed(d).length === before || d.of("garbageCancelled").length > cancelled || !d.view.alive) continue;
        const units = landed(d).at(-1)!;
        const [first] = last.incoming;
        expect(first!.onTheWay).toBe(false);
        if (first!.shape.cells.every((c) => isVirus(c.tile))) {
          rowsSeen++;
          expect(units).toBe(8);
          const bottom = [...d.view.cells.slice(0, 8)].flatMap((tile, x) => (tile ? [{ x, y: 0, tile }] : []));
          expect([...first!.shape.cells].sort((a, b) => a.x - b.x)).toEqual(bottom);
        } else expect(units).toBeLessThanOrEqual(4);
      }
    }
    expect(rowsSeen).toBeGreaterThan(20);
  });

  test("a column filled past the hidden rows loses", () => {
    const d = new CapsuleDriver(preset, tall(18, "R.R...R."), "YBYBYB");
    for (let i = 0; i < 12 && d.view.alive; i++) d.place(4);
    expect(d.view.alive).toBe(false);
  });
});

describe("against other games", () => {
  const start = (rows: string[], pieces = "RBYBYB"): BoardSetup => ({ gameMode: "capsule", rulePreset: "modern", start: { rows, pieces } });
  const EMPTY = start([]);
  const classic = (setup: BoardSetup): BoardSetup => ({ ...setup, rulePreset: "classic" }) as BoardSetup;
  /** Seat 0 clears, and this is what waits at seat 1 once the attack arrives. */
  function sent(own: string[], to: BoardSetup): number[] {
    const d = new VersusDriver(start(own), to).frames(1, Button.RotateCcw).frames(1).frames(1, Button.HardDrop);
    d.until(() => d.of("attack", 0).length > 0);
    return [d.waiting[1]!, d.of("garbageSent", 0)[0]!.units];
  }

  test("Modern Tetra gets 415% of the units and Blob 90%, and Capsule all of the pieces", () => {
    expect(sent(FOUR_LINES, EMPTY_TETRA)).toEqual([49, 49]); // of 12 units
    expect(sent(FOUR_LINES, EMPTY_BLOB)).toEqual([10, 10]);
    expect(sent(FOUR_LINES, EMPTY)).toEqual([12, 12]); // of 12 pieces
    expect(sent(["Rrr....."], EMPTY)).toEqual([15, 15]); // of 15 pieces
    expect(sent(["Rrr....."], EMPTY_BLOB)).toEqual([12, 12]); // of 14 units
  });

  test("Classic Tetra gets 200% of the units and Blob 52%, and Capsule all of the pieces", () => {
    expect(sent(FOUR_LINES, classic(EMPTY_TETRA))).toEqual([24, 24]); // of 12 units
    expect(sent(FOUR_LINES, classic(EMPTY_BLOB))).toEqual([6, 6]);
    expect(sent(FOUR_LINES, classic(EMPTY))).toEqual([12, 12]); // of 12 pieces
    expect(sent(["Rrr....."], classic(EMPTY))).toEqual([15, 15]); // of 15 pieces
    expect(sent(["Rrr....."], classic(EMPTY_BLOB))).toEqual([7, 7]); // of 14 units
  });

  test.each([
    ["Modern", EMPTY, 6, 1], // 25% of 24 and 35% of 5
    ["Classic", classic(EMPTY), 16, 2], // 68% and 45%
  ] as const)("a Tetra quad and a Blob chain reach %s Capsule at their percentages", (_preset, board, fromTetra, fromBlob) => {
    expect(new VersusDriver(QUAD, board).drop(0).waiting).toEqual([0, fromTetra]);
    const blob = new VersusDriver(TWO_CHAIN, board).drop(0);
    blob.until(() => blob.of("attack", 0).length > 0);
    expect(blob.waiting).toEqual([0, fromBlob]);
  });

  test("a clear cancels its own waiting garbage first, by pieces against another Capsule", () => {
    const d = new VersusDriver(start(FOUR_LINES), EMPTY, { ...percentages({ capsule: { capsule: 275 } }), openerPlacements: 0 }).give(0, 3);
    d.frames(1, Button.RotateCcw).frames(1).frames(1, Button.HardDrop);
    d.until(() => d.of("attack", 0).length > 0);
    expect(d.view(0).waitingGarbage).toBe(0);
    expect(d.waiting[1]).toBe(30); // 275% of 12 pieces is 33
  });

  test("a clear cancels waiting garbage before any of it lands", () => {
    const twice = percentages({ capsule: { tetra: 200 } });
    for (const [given, left] of [[24, 0], [26, 2]] as const) {
      const d = new VersusDriver(start(FOUR_LINES), EMPTY_TETRA, { ...twice, openerPlacements: 0 }).give(0, given);
      d.frames(1, Button.RotateCcw).frames(1).frames(1, Button.HardDrop);
      d.until(() => d.view(0).falling.length > 0);
      expect(d.of("garbageCancelled", 0)).toMatchObject([{ units: 24 }]); // 200% of 12
      expect(d.of("garbageLanded", 0).map((e) => e.units)).toEqual(left ? [left] : []);
    }
  });

  test("two Capsule players take turns between pieces and rows too", () => {
    const d = new VersusDriver(start(["R......B"], "YBBYYBBY"), EMPTY).give(0, 16);
    for (let i = 1; i <= 3; i++) {
      d.frames(1, Button.HardDrop).until(() => d.view(0).falling.length > 0);
    }
    expect(d.of("garbageLanded", 0).map((e) => e.units)).toEqual([4, 8, 4]);
    expect(d.of("virusesRaised", 0)).toHaveLength(1);
  });

  test("two Capsule players start with the same viruses and capsules", () => {
    const board = { gameMode: "capsule", rulePreset: "classic" } as const;
    const d = new VersusDriver(board, board);
    expect(d.view(0).cells).toEqual(d.view(1).cells);
    expect(d.view(0).next).toEqual(d.view(1).next);
  });
});
