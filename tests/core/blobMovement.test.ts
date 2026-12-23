// GDD 2.2: pieces, timing, rotation and top-out. Expected values are typed from the GDD.
import { describe, expect, test } from "vitest";
import { BlobDriver, Button, filler } from "../support/blob";

const PRESETS = ["classic", "modern"] as const;
const tiles = (d: BlobDriver) => d.view.falling.map((c) => c.tile);

describe.each([
  { preset: "classic" as const, colors: 5, shown: 2, gravity: 36, delay: 12, interval: 4 },
  { preset: "modern" as const, colors: 4, shown: 3, gravity: 30, delay: 10, interval: 2 },
])("$preset", ({ preset, colors, shown, gravity, delay, interval }) => {
  test("the board is 6 × 12 plus 1 hidden row, and a pair appears in column 3", () => {
    const d = new BlobDriver(preset);
    expect(d.view).toMatchObject({ width: 6, visibleHeight: 12, height: 13, hold: null });
    expect(d.pair).toEqual(["2,11", "2,12"]);
  });

  test(`${shown} next pairs are shown, and they arrive in order`, () => {
    const d = new BlobDriver(preset);
    expect(d.view.next).toHaveLength(shown);
    const upcoming = d.view.next.map((p) => [...p.cells].sort((a, b) => a.y - b.y).map((c) => c.tile));
    for (const pair of upcoming) expect(tiles(d.place())).toEqual(pair);
  });

  test(`${colors} colors are dealt, evenly`, () => {
    const count = new Map<number, number>();
    for (let seed = 1; seed <= 400; seed++) {
      for (const { tile } of new BlobDriver(preset, [], "", seed).view.falling) count.set(tile, (count.get(tile) ?? 0) + 1);
    }
    expect(count.size).toBe(colors);
    for (const n of count.values()) expect(Math.abs(n - 800 / colors)).toBeLessThan(60);
  });

  test(`gravity is ${gravity} frames per row and soft drop 2`, () => {
    const d = new BlobDriver(preset).frames(gravity - 1);
    expect(d.lowestFallingRow).toBe(11);
    expect(d.frames(1).lowestFallingRow).toBe(10);
    expect(d.frames(gravity - 1).lowestFallingRow).toBe(10);
    expect(d.frames(1).lowestFallingRow).toBe(9);
    expect(new BlobDriver(preset).frames(10, Button.SoftDrop).lowestFallingRow).toBe(6);
  });

  test(`sideways repeat starts after ${delay} frames and then runs every ${interval}`, () => {
    const d = new BlobDriver(preset);
    const xAfter = (frames: number) => d.frames(frames, Button.Right).fallingColumns[0];
    expect(xAfter(1)).toBe(3);
    expect(xAfter(delay - 1)).toBe(3);
    expect(xAfter(1)).toBe(4);
    expect(xAfter(interval - 1)).toBe(4);
    expect(xAfter(1)).toBe(5);
    expect(xAfter(30)).toBe(5);
  });
});

describe.each(PRESETS)("%s locking", (preset) => {
  const locks = (d: BlobDriver) => d.of("pieceLocked").length;

  test("a pair locks after 30 grounded frames", () => {
    const d = new BlobDriver(preset).lowerTo(1);
    while (d.lowestFallingRow > 0) d.frames(1);
    expect(locks(d.frames(29))).toBe(0);
    expect(locks(d.frames(1))).toBe(1);
  });

  test("a move restarts the 30 frames, up to 15 times", () => {
    const d = new BlobDriver(preset).lowerTo(1);
    while (d.lowestFallingRow > 0) d.frames(1);
    for (let i = 0; i < 15; i++) d.frames(20).frames(1, i % 2 === 0 ? Button.Right : Button.Left);
    expect(locks(d)).toBe(0);
    d.frames(20).frames(1, Button.Right);
    expect(locks(d.frames(8))).toBe(0);
    expect(locks(d.frames(1))).toBe(1);
  });

  test("the halves of a lying pair fall separately once it locks", () => {
    const d = new BlobDriver(preset, ["..R...", "..G..."], "BY").tap(Button.RotateCw);
    expect(d.pair).toEqual(["2,11", "3,11"]);
    d.dropPiece();
    expect(d.stack).toEqual(["..B...", "..R...", "..GY.."]);
  });
});

describe.each(PRESETS)("%s rotation", (preset) => {
  test("both ways, around the pivot", () => {
    const d = new BlobDriver(preset, [], "RG").lowerTo(5);
    const seen = (button: number) => Array.from({ length: 4 }, () => d.tap(button).pair[1]);
    expect(seen(Button.RotateCw)).toEqual(["3,5", "2,4", "1,5", "2,6"]);
    expect(seen(Button.RotateCcw)).toEqual(["1,5", "2,4", "3,5", "2,6"]);
    expect(d.pair[0]).toBe("2,5");
  });

  test("walls, blobs and the floor push the pair away", () => {
    const wall = new BlobDriver(preset).tap(Button.Right, 3).tap(Button.RotateCw);
    expect(wall.pair).toEqual(["4,11", "5,11"]);
    const blob = new BlobDriver(preset, filler(12, 1)).tap(Button.RotateCcw);
    expect(blob.pair).toEqual(["3,11", "2,11"]);
    const floor = new BlobDriver(preset).lowerTo(0).tap(Button.RotateCw, 2);
    expect(floor.pair).toEqual(["2,1", "2,0"]);
  });

  test("quick turn: pressing rotate twice flips a pair stuck in a one-wide gap", () => {
    for (const second of [Button.RotateCw, Button.RotateCcw]) {
      const d = new BlobDriver(preset, filler(12, 1, 3), "RG").tap(Button.RotateCw);
      expect(d.pair).toEqual(["2,11", "2,12"]);
      expect(d.tap(second).pair).toEqual(["2,11", "2,10"]);
    }
    const grounded = new BlobDriver(preset, [...filler(2, 1, 3), ...filler(3, 1, 2, 3)]).lowerTo(3);
    expect(grounded.tap(Button.RotateCw, 2).pair).toEqual(["2,4", "2,3"]);
    expect(grounded.tap(Button.RotateCw, 2).pair).toEqual(["2,4", "2,5"]);
  });

  test("one press doesn't flip the pair, not even after a press on the pair before", () => {
    const d = new BlobDriver(preset, filler(12, 1, 3), "RGBY").tap(Button.RotateCw).place();
    expect(d.pair).toEqual(["2,11", "2,12"]);
    expect(d.tap(Button.RotateCw).pair).toEqual(["2,11", "2,12"]);
  });
});

describe("Modern extras", () => {
  test("a half turn takes one press, also in a gap", () => {
    expect(new BlobDriver("modern").tap(Button.Rotate180).pair).toEqual(["2,11", "2,10"]);
    expect(new BlobDriver("modern", filler(12, 1, 3)).tap(Button.Rotate180).pair).toEqual(["2,11", "2,10"]);
    expect(new BlobDriver("modern").tap(Button.RotateCw).tap(Button.Rotate180).pair).toEqual(["2,11", "1,11"]);
  });

  test("the ghost shows where each half would land", () => {
    const d = new BlobDriver("modern", ["..R...", "..G..."], "BY").tap(Button.RotateCw);
    expect(d.view.ghost.map((c) => `${c.x},${c.y}`)).toEqual(["2,2", "3,0"]);
    expect(d.view.ghost.map((c) => c.tile)).toEqual(tiles(d));
    d.tap(Button.RotateCw);
    expect(d.view.ghost.map((c) => `${c.x},${c.y}`)).toEqual(["2,3", "2,2"]);
  });

  test("hard drop lands and locks on the same frame", () => {
    const d = new BlobDriver("modern", [], "RG").frames(1, Button.HardDrop);
    expect(d.stack).toEqual(["..G...", "..R..."]);
    expect(d.of("pieceLocked")).toHaveLength(1);
  });

  test("Classic has no ghost, hard drop or half turn", () => {
    const d = new BlobDriver("classic");
    expect(d.view.ghost).toEqual([]);
    d.tap(Button.HardDrop | Button.Rotate180);
    expect(d.pair).toEqual(["2,11", "2,12"]);
  });
});

describe.each(PRESETS)("%s top-out", (preset) => {
  test("a filled spawn cell after settling loses", () => {
    const d = new BlobDriver(preset, filler(10, 2), "PP").place();
    expect(d.view.alive).toBe(false);
    expect(d.of("toppedOut")).toHaveLength(1);
  });

  test("a full column elsewhere, or 11 blobs in column 3, doesn't", () => {
    const d = new BlobDriver(preset, filler(10, 3), "PP").tap(Button.Right).place();
    expect(d.stack).toHaveLength(12);
    expect(d.view.alive).toBe(true);
    const eleven = new BlobDriver(preset, filler(9, 2), "PP").place();
    expect(eleven.view.alive).toBe(true);
    expect(eleven.stack).toHaveLength(11);
  });

  test("a pop that empties the spawn cell saves the player", () => {
    const d = new BlobDriver(preset, ["..P...", "..P...", ...filler(8, 2)], "PP").place();
    expect(d.view.alive).toBe(true);
    expect(d.stack).toHaveLength(8);
  });
});
