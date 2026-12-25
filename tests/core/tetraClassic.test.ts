// GDD 2.1, Classic column. Expected values are typed from the GDD, not read from the rule data.
import { describe, expect, test } from "vitest";
import { Button, SoloDriver } from "../support/drive";

describe("board and pieces", () => {
  test("the board is 10 × 20 visible plus 2 hidden rows", () => {
    const { view } = new SoloDriver();
    expect([view.width, view.visibleHeight, view.height]).toEqual([10, 20, 22]);
  });

  test("one next piece is shown", () => {
    expect(new SoloDriver().view.next).toHaveLength(1);
  });

  test("the next piece becomes the falling piece", () => {
    const d = new SoloDriver({ rows: [], pieces: "TI" });
    expect(d.view.next[0]?.cells).toHaveLength(4);
    d.dropPiece();
    expect(d.falling).toEqual(["3,20", "4,20", "5,20", "6,20"]);
  });

  test.each([
    ["I", ["3,20", "4,20", "5,20", "6,20"]],
    ["J", ["3,20", "3,21", "4,20", "5,20"]],
    ["L", ["3,20", "4,20", "5,20", "5,21"]],
    ["O", ["4,20", "4,21", "5,20", "5,21"]],
    ["S", ["3,20", "4,20", "4,21", "5,21"]],
    ["T", ["3,20", "4,20", "4,21", "5,20"]],
    ["Z", ["3,21", "4,20", "4,21", "5,20"]],
  ])("%s spawns in its SRS orientation in the hidden rows", (piece, cells) => {
    expect(new SoloDriver({ rows: [], pieces: piece }).falling).toEqual(cells);
  });

  test("the randomizer is uniform: repeats happen, and every piece is about equally common", () => {
    const counts = new Map<number, number>();
    let repeats = 0;
    const total = 7000;
    let last = -1;
    for (let seed = 0; seed < total; seed++) {
      const { view } = new SoloDriver(undefined, seed);
      const first = view.falling[0]?.tile ?? -1;
      counts.set(first, (counts.get(first) ?? 0) + 1);
      if (view.next[0]?.cells[0]?.tile === first) repeats++;
      last = first;
    }
    expect(last).toBeGreaterThan(0);
    expect(counts.size).toBe(7);
    for (const count of counts.values()) expect(Math.abs(count - 1000)).toBeLessThan(150);
    expect(Math.abs(repeats - 1000)).toBeLessThan(150);
  });
});

describe("movement timings", () => {
  test("gravity is 48 frames per row", () => {
    const d = new SoloDriver({ rows: [], pieces: "O" });
    d.frames(47);
    expect(d.lowestFallingRow).toBe(20);
    d.frames(1);
    expect(d.lowestFallingRow).toBe(19);
    d.frames(47);
    expect(d.lowestFallingRow).toBe(19);
    d.frames(1);
    expect(d.lowestFallingRow).toBe(18);
  });

  test("soft drop is 2 frames per row", () => {
    const d = new SoloDriver({ rows: [], pieces: "O" });
    d.frames(20, Button.SoftDrop);
    expect(d.lowestFallingRow).toBe(10);
  });

  test("sideways repeat starts after 16 frames and then runs every 6", () => {
    const d = new SoloDriver({ rows: [], pieces: "O" });
    const left = () => d.fallingColumns[0];
    d.frames(1, Button.Left);
    expect(left()).toBe(3);
    d.frames(15, Button.Left);
    expect(left()).toBe(3);
    d.frames(1, Button.Left);
    expect(left()).toBe(2);
    d.frames(5, Button.Left);
    expect(left()).toBe(2);
    d.frames(1, Button.Left);
    expect(left()).toBe(1);
  });

  test("the direction pressed last wins while both are held", () => {
    const d = new SoloDriver({ rows: [], pieces: "O" });
    d.frames(1, Button.Left).frames(1, Button.Left | Button.Right);
    expect(d.fallingColumns).toEqual([4, 5]);
  });

  test("walls stop sideways movement", () => {
    const d = new SoloDriver({ rows: [], pieces: "O" });
    d.tap(Button.Left, 9);
    expect(d.fallingColumns).toEqual([0, 1]);
    d.tap(Button.Right, 15);
    expect(d.fallingColumns).toEqual([8, 9]);
  });
});

describe("rotation", () => {
  test("clockwise and counterclockwise follow the SRS shapes", () => {
    const d = new SoloDriver({ rows: [], pieces: "T" });
    d.tap(Button.RotateCw);
    expect(d.falling).toEqual(["4,19", "4,20", "4,21", "5,20"]);
    d.tap(Button.RotateCw);
    expect(d.falling).toEqual(["3,20", "4,19", "4,20", "5,20"]);
    d.tap(Button.RotateCcw, 3);
    expect(d.falling).toEqual(["3,20", "4,19", "4,20", "4,21"]);
  });

  test("I rotates within its four-wide box", () => {
    const d = new SoloDriver({ rows: [], pieces: "I" });
    d.tap(Button.RotateCw);
    expect(d.falling).toEqual(["5,18", "5,19", "5,20", "5,21"]);
    d.tap(Button.RotateCw).tap(Button.RotateCw);
    expect(d.falling).toEqual(["4,18", "4,19", "4,20", "4,21"]);
  });

  test("holding a rotate button turns the piece once", () => {
    const d = new SoloDriver({ rows: [], pieces: "T" });
    d.frames(30, Button.RotateCw);
    expect(d.falling).toEqual(["4,19", "4,20", "4,21", "5,20"]);
  });

  test("there are no kicks: a rotation into a wall fails", () => {
    const d = new SoloDriver({ rows: [], pieces: "T" });
    d.tap(Button.RotateCw).tap(Button.Left, 9);
    expect(d.fallingColumns).toEqual([0, 1]);
    const before = d.falling;
    d.tap(Button.RotateCw);
    expect(d.falling).toEqual(before);
  });

  test("180° rotation, hard drop and hold do nothing, and there is no ghost", () => {
    const d = new SoloDriver({ rows: [], pieces: "TI" });
    const before = d.falling;
    d.tap(Button.Rotate180).tap(Button.HardDrop).tap(Button.Hold);
    expect(d.falling).toEqual(before);
    expect(d.stack).toEqual([]);
    expect(d.view.ghost).toEqual([]);
    expect(d.view.hold).toBeNull();
  });
});

describe("lock and clears", () => {
  test("a piece locks on a failed gravity step, not on touching the floor", () => {
    const d = new SoloDriver({ rows: [], pieces: "OI" });
    d.frames(48 * 20);
    expect(d.lowestFallingRow).toBe(0);
    d.frames(47);
    expect(d.of("pieceLocked")).toHaveLength(0);
    d.frames(1);
    expect(d.of("pieceLocked")).toHaveLength(1);
    expect(d.stack).toEqual(["....OO....", "....OO...."]);
  });

  test("a grounded piece can still slide before the failed step", () => {
    const d = new SoloDriver({ rows: [], pieces: "O" });
    d.frames(48 * 20).tap(Button.Left);
    d.frames(48);
    expect(d.stack).toEqual(["...OO.....", "...OO....."]);
  });

  test("full lines disappear and the rows above come down", () => {
    const d = new SoloDriver({ rows: ["JJ........", "LLL....LLL"], pieces: "IO" });
    d.dropPiece().frames(20);
    expect(d.stack).toEqual(["JJ........"]);
  });

  test.each([
    [1, 0],
    [2, 1],
    [3, 2],
    [4, 4],
  ])("clearing %i lines attacks with %i rows", (lines, rows) => {
    const start = { rows: Array.from({ length: lines }, () => "ZZZZZ.ZZZZ"), pieces: "I" };
    const d = new SoloDriver(start);
    d.tap(Button.RotateCw).dropPiece();
    expect(d.of("linesCleared").map((e) => e.lines)).toEqual([lines]);
    // Six units equal one Tetra row (GDD 3.1).
    expect(d.of("attack").reduce((sum, e) => sum + e.units, 0)).toBe(rows * 6);
  });

  test("consecutive clears and quads earn no combo, back-to-back or perfect clear bonus", () => {
    const d = new SoloDriver({ rows: Array.from({ length: 8 }, () => "ZZZZZ.ZZZZ"), pieces: "II" });
    d.tap(Button.RotateCw).dropPiece().frames(20);
    d.tap(Button.RotateCw).dropPiece().frames(20);
    expect(d.stack).toEqual([]);
    expect(d.of("attack").map((e) => e.units)).toEqual([24, 24]);
    expect(d.view.streaks).toEqual([]);
  });

  test("a T-spin is worth no more than any other clear", () => {
    const d = new SoloDriver({ rows: ["...#......", "###...####", "####.#####"], pieces: "T" });
    d.tap(Button.RotateCw).lowerTo(0).tap(Button.RotateCw).dropPiece();
    expect(d.of("linesCleared")).toMatchObject([{ lines: 2, spin: "none" }]);
    expect(d.of("attack").map((e) => e.units)).toEqual([6]);
  });
});

describe("hidden rows and top-out", () => {
  const tower = (rows: number) => Array.from({ length: rows }, () => "....ZZ....");

  test("a piece can lock in the hidden rows without losing", () => {
    // The column reaches the top visible row, so the O rests entirely in the hidden rows.
    const rows = Array.from({ length: 20 }, () => "........ZZ");
    const d = new SoloDriver({ rows, pieces: "OT" });
    d.tap(Button.Right, 4).dropPiece();
    expect(d.stack.slice(0, 2)).toEqual(["........OO", "........OO"]);
    expect(d.stack).toHaveLength(22);
    expect(d.of("toppedOut")).toHaveLength(0);
    expect(d.view.alive).toBe(true);
  });

  test("blocks in the hidden rows come back down when lines clear below", () => {
    const rows = [...Array.from({ length: 19 }, () => "........ZZ"), "ZZZ....ZZZ"];
    const d = new SoloDriver({ rows, pieces: "OIT" });
    d.tap(Button.Right, 4).dropPiece();
    d.dropPiece().frames(20);
    expect(d.stack).toHaveLength(21);
    expect(d.stack[0]).toBe("........OO");
  });

  test("the player loses when a new piece can't spawn", () => {
    const d = new SoloDriver({ rows: tower(20), pieces: "OT" });
    d.dropPiece();
    expect(d.of("toppedOut")).toHaveLength(1);
    expect(d.view.alive).toBe(false);
    expect(d.of("roundOver")).toHaveLength(1);
    expect(d.match.phase).toBe("finished");
  });
});

describe("garbage given to the board", () => {
  test("lands after a placement that clears nothing, as rows sharing one hole", () => {
    const d = new SoloDriver({ rows: [], pieces: "OO" });
    d.frames(1, 0, 18);
    expect(d.stack).toEqual([]);
    d.dropPiece();
    expect(d.stack.slice(0, 2)).toEqual(["....OO....", "....OO...."]);
    const landed = d.stack.slice(2);
    expect(landed).toHaveLength(3);
    expect(new Set(landed).size).toBe(1);
    expect(landed[0]).toMatch(/^#*\.#*$/);
    expect(landed[0]).toHaveLength(10);
  });

  test("a placement that clears holds it back", () => {
    const d = new SoloDriver({ rows: ["LLL....LLL"], pieces: "IO" });
    d.frames(1, 0, 6).dropPiece().frames(20);
    expect(d.stack).toEqual([]);
    d.dropPiece();
    expect(d.stack).toHaveLength(3);
  });

  test("at most 8 rows land at once and the rest wait", () => {
    const d = new SoloDriver({ rows: [], pieces: "IIO" });
    d.frames(1, 0, 60).dropPiece();
    expect(d.stack).toHaveLength(9);
    d.dropPiece();
    expect(d.stack).toHaveLength(12);
  });

  test("garbage pushing blocks past the hidden rows tops the player out", () => {
    const d = new SoloDriver({ rows: Array.from({ length: 21 }, () => "Z........."), pieces: "OO" });
    d.frames(1, 0, 12).dropPiece();
    expect(d.of("toppedOut")).toHaveLength(1);
  });

  test("fewer than 6 units wait until they make a full row", () => {
    const d = new SoloDriver({ rows: [], pieces: "OOO" });
    d.frames(1, 0, 4).dropPiece();
    expect(d.stack).toHaveLength(2);
    d.frames(1, 0, 2).dropPiece();
    expect(d.stack).toHaveLength(5);
  });

  test("never changes the player's upcoming pieces", () => {
    const quiet = new SoloDriver(undefined, 77);
    const pressured = new SoloDriver(undefined, 77);
    for (let i = 0; i < 5; i++) {
      quiet.dropPiece();
      pressured.frames(1, 0, 6).dropPiece();
      expect(pressured.view.next).toEqual(quiet.view.next);
    }
  });
});
