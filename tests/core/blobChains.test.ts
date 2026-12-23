// GDD 2.2: settling, popping, score, attack, all clear, the hidden row; GDD 3.1 and 3.3: garbage.
import { describe, expect, test } from "vitest";
import { linkPoints } from "../../src/core/blob/blobScore";
import { BlobDriver, Button, filler } from "../support/blob";

const PRESETS = ["classic", "modern"] as const;

/** A red in column 4 pops the reds, and the green above them falls between the other greens. */
const TWO_CHAIN = ["..G...", "..R...", "..R...", "GGRG.."];
/** A red in column 1 sets off eleven links of four blobs each. */
const ELEVEN_CHAIN = [
  ".R.BR.",
  ".G.RB.",
  ".YRYRY",
  ".GBBGY",
  ".GYRGB",
  ".RYBBR",
  ".YRGBG",
  ".GBYRB",
  ".RGBYR",
  ".RGBYR",
  ".RGBYR",
];

describe.each(PRESETS)("%s popping", (preset) => {
  const pops = (d: BlobDriver) => d.of("blobsPopped");
  const units = (d: BlobDriver) => d.of("attack").map((e) => e.units);

  test("four connected blobs of one color pop. Three don't, nor do diagonal ones", () => {
    const four = new BlobDriver(preset, ["RR...."], "RR").place();
    expect(four.stack).toEqual([]);
    expect(pops(four)).toMatchObject([{ chain: 1, blobs: 4 }]);
    expect(new BlobDriver(preset, [".R...."], "RR").place().stack).toEqual(["..R...", ".RR..."]);
    expect(new BlobDriver(preset, ["RRB..."], "RR").place().stack).toEqual(["..R...", "..R...", "RRB..."]);
  });

  test("the first pop comes 18 frames after the lock, and the next pair 24 after the last pop", () => {
    const d = new BlobDriver(preset, ["RR...."], "RR").dropPiece();
    expect(pops(d.frames(17))).toHaveLength(0);
    expect(pops(d.frames(1))).toHaveLength(1);
    expect(d.frames(23).view.falling).toEqual([]);
    expect(d.frames(1).view.falling).toHaveLength(2);
  });

  test("links are 24 frames apart, and the chain is shown while it runs", () => {
    const d = new BlobDriver(preset, TWO_CHAIN, "RB").tap(Button.Right).dropPiece();
    expect(d.view.clearing.map((c) => `${c.x},${c.y}`).sort()).toEqual(["2,0", "2,1", "2,2", "3,1"]);
    d.frames(18);
    expect(d.stack).toEqual(["...B..", "GGGG.."]);
    expect(pops(d.frames(23))).toHaveLength(1);
    expect(d.view.streaks).toEqual([]);
    expect(pops(d.frames(1))).toMatchObject([{ chain: 1 }, { chain: 2 }]);
    expect(d.view.streaks).toEqual([{ kind: "chain", length: 2 }]);
    d.frames(24);
    expect(d.view.streaks).toEqual([]);
    expect(d.stack).toEqual(["...B.."]);
  });

  test("a placement that pops nothing settles for 18 frames, and buttons do nothing meanwhile", () => {
    const d = new BlobDriver(preset, [], "RG").dropPiece();
    d.frames(17, Button.Left | Button.RotateCw);
    expect(d.view.falling).toEqual([]);
    expect(d.stack).toEqual(["..G...", "..R..."]);
    expect(d.frames(1).pair).toEqual(["2,11", "2,12"]);
  });

  test("garbage beside a pop disappears. Diagonal garbage and garbage beside garbage stay", () => {
    const d = new BlobDriver(preset, ["#..#..", "##.#..", "RR.#.."], "RR").place();
    expect(d.stack).toEqual(["#..#.."]);
    expect(pops(d)).toMatchObject([{ blobs: 4, garbage: 4, points: 40 }]);
  });

  test.each([
    [4, 40], [5, 100], [6, 180], [7, 280], [8, 400], [9, 540], [10, 700], [11, 1100], [12, 1200],
  ])("a group of %i scores %i", (size, points) => {
    const rows = Array.from({ length: Math.ceil((size - 2) / 2) }, (_, i) => (i === 0 && size % 2 === 1 ? "R....." : "RR...."));
    expect(new BlobDriver(preset, rows, "RR").place().points).toEqual([points]);
  });

  test("two colors popping together score as one link, with a bonus of 3", () => {
    const d = new BlobDriver(preset, ["GG.G..", "RR.R.."], "RG").place();
    expect(pops(d)).toMatchObject([{ chain: 1, blobs: 8, points: 240 }]);
  });

  test("chain power grows as listed, and every 70 points send 1 garbage with the rest carried over", () => {
    const d = new BlobDriver(preset, ELEVEN_CHAIN, "RB").tap(Button.Left, 2).place();
    expect(d.points).toEqual([40, 320, 640, 1280, 2560, 3840, 5120, 6400, 7680, 8960, 10_240]);
    expect(units(d)).toEqual([5, 9, 18, 37, 55, 73, 91, 110, 128, 146]);
  });

  test("points under 70 carry over to a later chain", () => {
    const d = new BlobDriver(preset, ["RR....", "BYB..."], "RRRRRR").place();
    expect(units(d)).toEqual([]);
    d.place().place();
    expect(d.points).toEqual([40, 40]);
    expect(units(d)).toEqual([1]);
  });

  test("blobs in the hidden row don't match until they fall out of it", () => {
    const reds = ["...R..", "...R..", "...R..", "...R.."];
    const still = new BlobDriver(preset, [...reds, ...filler(9, 3)], "BY").place();
    expect(pops(still)).toHaveLength(0);
    expect(still.stack).toHaveLength(13);
    const blues = ["...B..", "...B..", "...B..", "...B.."];
    const falls = new BlobDriver(preset, [...reds, ...blues, ...filler(5, 3)], "GY").place();
    expect(pops(falls)).toMatchObject([{ chain: 1, blobs: 4 }, { chain: 2, blobs: 4 }]);
  });

  test("garbage in the hidden row isn't beside a pop", () => {
    const d = new BlobDriver(preset, ["...#..", "...R..", "...R..", "...R..", "...R..", ...filler(8, 3)], "BY").place();
    expect(pops(d)).toMatchObject([{ blobs: 4, garbage: 0 }]);
    expect(d.stack[0]).toBe("...#..");
  });

  test("waiting garbage lands after a placement that pops nothing, spread over the columns", () => {
    const d = new BlobDriver(preset, ["RR...."], "RRBY").place(8);
    expect(d.of("garbageLanded")).toHaveLength(0);
    expect(d.view.waitingGarbage).toBe(8);
    d.place();
    expect(d.of("garbageLanded")).toMatchObject([{ units: 8 }]);
    expect(d.view.waitingGarbage).toBe(0);
    const heights = Array.from({ length: 6 }, (_, x) => d.stack.filter((row) => row[x] === "#").length);
    expect(heights.sort()).toEqual([1, 1, 1, 1, 2, 2]);
  });

  test("garbage lands once the pair has settled and settles for 18 frames itself", () => {
    const d = new BlobDriver(preset, [], "RG").frames(1, 0, 6).dropPiece().frames(17);
    expect(d.of("garbageLanded")).toHaveLength(0);
    expect(d.frames(1).of("garbageLanded")).toHaveLength(1);
    expect(d.stack).toEqual(["..#...", "..G...", "##R###"]);
    expect(d.frames(17).view.falling).toEqual([]);
    expect(d.frames(1).view.falling).toHaveLength(2);
  });

  test("at most 24 land at once", () => {
    const d = new BlobDriver(preset, [], "RG").place(30);
    expect(d.of("garbageLanded")).toMatchObject([{ units: 24 }]);
    expect(d.view.waitingGarbage).toBe(6);
  });

  test("garbage above the hidden row loses", () => {
    expect(new BlobDriver(preset, filler(9, 5), "RG").place(24).view.alive).toBe(true);
    const over = new BlobDriver(preset, filler(10, 5), "RG").place(24);
    expect(over.view.alive).toBe(false);
    expect(over.of("toppedOut")).toHaveLength(1);
  });

  test("garbage lands in different places, and never changes the coming pairs", () => {
    const boards = Array.from({ length: 30 }, (_, seed) => new BlobDriver(preset, [], "RG", seed).place(1).stack.join());
    expect(new Set(boards).size).toBe(6);
    const quiet = new BlobDriver(preset, [], "", 7).place().place();
    const pressed = new BlobDriver(preset, [], "", 7).place(5).place(3);
    expect(pressed.view.next).toEqual(quiet.view.next);
  });

  test(preset === "modern" ? "an all clear adds 30 to the first pop of the next chain only" : "an all clear is worth nothing", () => {
    const d = new BlobDriver(preset, ["RR...."], "RRGGRRRGGRRRRR").place();
    expect(d.stack).toEqual([]);
    expect(units(d)).toEqual([]);
    d.tap(Button.RotateCw).tap(Button.Left, 2).place().place().place();
    d.tap(Button.Right).place();
    expect(d.points).toEqual([40, 40, 320]);
    expect(d.stack).toEqual([]);
    expect(units(d)).toEqual(preset === "modern" ? [31, 4] : [1, 4]);
    expect(pops(d).map((e) => e.allClear)).toEqual(preset === "modern" ? [true, false, true] : [false, false, false]);
    d.place().place(); // 50 + 40 points
    expect(units(d).at(-1)).toBe(preset === "modern" ? 31 : 1);
  });

  test("an all clear needs the garbage gone too", () => {
    const d = new BlobDriver(preset, ["RR...#"], "RR").place();
    expect(pops(d)[0]!.allClear).toBe(false);
  });
});

/** Cases that no real board reaches, or only with a very long setup. */
describe("score table", () => {
  const groups = (...sizes: number[]) => sizes.map((size, i) => ({ tile: i, cells: Array.from({ length: size }, (_, n) => n) }));

  test("chain power stops growing at 512", () => {
    expect([17, 18, 19, 20, 30].map((link) => linkPoints(link, groups(4)))).toEqual([17_920, 19_200, 20_480, 20_480, 20_480]);
  });

  test("the color bonus for 1 to 5 colors is 0, 3, 6, 12 and 24", () => {
    // In link 2, so that chain power 8 keeps the bracket above its minimum.
    const bonus = [1, 2, 3, 4, 5].map((n) => linkPoints(2, groups(...Array<number>(n).fill(4))) / (40 * n) - 8);
    expect(bonus).toEqual([0, 3, 6, 12, 24]);
  });

  test("the bracket is at least 1 and at most 999", () => {
    expect(linkPoints(1, groups(4))).toBe(40);
    const many = Array.from({ length: 60 }, () => groups(11)[0]!);
    expect(linkPoints(19, many)).toBe(10 * 660 * 999);
  });
});
