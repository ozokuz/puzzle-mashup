// #105, GDD 2.1 to 2.3: how long clears take, to the frame. Expected values are typed from the ticket's table, not read from the rules.
import { describe, expect, test } from "vitest";
import type { FusionBoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { BlobDriver } from "../support/blob";
import { CapsuleDriver } from "../support/capsule";
import { Button, SoloDriver } from "../support/drive";
import { VersusDriver } from "../support/versus";

const PRESETS = ["classic", "modern"] as const;
const at = (cells: readonly { x: number; y: number }[]) => cells.map(({ x, y }) => `${x},${y}`).sort();
const nothingInPlay = ({ falling, ghost }: BoardView) => falling.length === 0 && ghost.length === 0;

describe.each(PRESETS)("Tetra %s", (preset) => {
  const tetra = (rows: string[], pieces: string) => new SoloDriver({ rows, pieces }, 1, preset);

  test("full rows stay for 20 frames, marked as clearing, and then the next piece appears", () => {
    const d = tetra(["JJ........", "LLL....LLL"], "IOT").dropPiece();
    const full = Array.from({ length: 10 }, (_, x) => `${x},0`);
    for (let frame = 0; frame < 20; frame++) {
      expect(d.stack, `${frame} frames after the lock`).toEqual(["JJ........", "LLLIIIILLL"]);
      expect(at(d.view.clearing)).toEqual(full);
      expect(nothingInPlay(d.view)).toBe(true);
      d.frames(1);
    }
    expect(d.stack).toEqual(["JJ........"]);
    expect(d.view.clearing).toEqual([]);
    expect(d.falling).toEqual(["4,20", "4,21", "5,20", "5,21"]);
  });

  test("the clear and its attack count on the frame of the lock", () => {
    const d = tetra(Array<string>(4).fill("ZZZZZ.ZZZZ"), "IO").tap(Button.RotateCw).dropPiece();
    expect(d.events.slice(-3).map(({ type }) => type)).toEqual(["pieceLocked", "linesCleared", "attack"]);
    expect(d.of("linesCleared")).toMatchObject([{ lines: 4, perfectClear: preset === "modern" }]);
    // A quad is 4 rows, and Modern's perfect clear 6 more. A row is 6 units.
    expect(d.sent).toBe(preset === "modern" ? 60 : 24);
    d.frames(40);
    expect(d.of("linesCleared")).toHaveLength(1);
    expect(d.of("attack")).toHaveLength(1);
  });

  test("a lock without a clear waits for nothing, also with garbage", () => {
    for (const garbage of [0, 12]) {
      const d = tetra([], "OI").frames(1, 0, garbage).dropPiece();
      expect(d.falling).toEqual(["3,20", "4,20", "5,20", "6,20"]);
      expect(d.view.clearing).toEqual([]);
      expect(d.stack).toHaveLength(2 + garbage / 6);
    }
  });

  test("rotate, hold and drops do nothing meanwhile, and a press then is lost", () => {
    const d = tetra(["LLL....LLL"], "ITO").dropPiece().frames(1);
    const before = d.events.length;
    const all = Button.RotateCw | Button.Rotate180 | Button.Hold | Button.HardDrop;
    for (let i = 0; i < 9; i++) d.tap(all);
    // Held on, they still need a new press.
    d.frames(3, all);
    expect(d.events.slice(before)).toEqual([]);
    expect(d.falling).toEqual(["3,20", "4,20", "4,21", "5,20"]);
    expect(d.view.hold?.piece ?? null).toBeNull();
    d.frames(1).frames(1, Button.RotateCw);
    expect(d.of("pieceRotated")).toHaveLength(1);
  });

  test("a direction held keeps its repeat, so the next piece moves at once", () => {
    const d = tetra(["LLL....LLL"], "IOT").dropPiece();
    d.frames(20, Button.Left);
    expect(d.fallingColumns).toEqual([4, 5]);
    // The next move is due 16 frames after the press and then every 6 in Classic, and after 10 and every 2 in Modern.
    const columns = Array.from({ length: 5 }, () => d.frames(1, Button.Left).fallingColumns[0]);
    expect(columns).toEqual(preset === "classic" ? [4, 4, 3, 3, 3] : [3, 3, 2, 2, 1]);
  });

  test("a next piece without room loses after the delay", () => {
    // The O fills row 20, above a tower. What is left of it then drops into the way of the next piece.
    const d = tetra(["ZZZZ..ZZZZ", ...Array<string>(20).fill("....ZZ....")], "OT").dropPiece();
    expect(d.of("linesCleared")).toHaveLength(1);
    expect(d.frames(19).view.alive).toBe(true);
    expect(d.frames(1).view.alive).toBe(false);
  });
});

/** Frames until the next one of these events, with nothing held. */
function framesUntil(d: BlobDriver | CapsuleDriver, type: "blobsPopped" | "capsulesCleared" | "garbageLanded"): number {
  const before = d.of(type).length;
  return d.until(() => d.of(type).length > before);
}
const untilNextPiece = (d: BlobDriver | CapsuleDriver) => d.until(() => d.view.falling.length > 0);

describe.each(PRESETS)("Blob %s", (preset) => {
  test("each pop of a chain comes 42 frames after what led to it, and the next pair 24 after the last", () => {
    const d = new BlobDriver(preset, ["..G...", "..R...", "..R...", "GGRG.."], "RB").tap(Button.Right).dropPiece();
    expect(at(d.view.clearing)).toEqual(["2,0", "2,1", "2,2", "3,1"]);
    expect(framesUntil(d, "blobsPopped")).toBe(42);
    expect(at(d.view.clearing)).toEqual(["0,0", "1,0", "2,0", "3,0"]);
    expect(framesUntil(d, "blobsPopped")).toBe(42);
    expect(d.view.clearing).toEqual([]);
    expect(untilNextPiece(d)).toBe(24);
  });

  test("without a pop, the pair and garbage settle for 18 frames each", () => {
    expect(untilNextPiece(new BlobDriver(preset, [], "RG").dropPiece())).toBe(18);
    const d = new BlobDriver(preset, [], "RG").frames(1, 0, 6).dropPiece();
    expect(framesUntil(d, "garbageLanded")).toBe(18);
    expect(untilNextPiece(d)).toBe(18);
  });
});

describe.each(PRESETS)("Capsule %s", (preset) => {
  test("the first clear comes 18 frames after the lock, a later link 36 after the one before, and the next capsule 24 after the last", () => {
    const d = new CapsuleDriver(preset, ["y.......", "y.......", "y.......", "bbb.....", "rrr.....", "yybb...."], "RBYB").tap(Button.RotateCcw).dropPiece();
    expect(framesUntil(d, "capsulesCleared")).toBe(18);
    expect(d.view.clearing).toHaveLength(4);
    expect(framesUntil(d, "capsulesCleared")).toBe(36);
    expect(d.view.clearing).toEqual([]);
    expect(untilNextPiece(d)).toBe(24);
  });

  test("a clear made by the garbage that landed comes 36 frames after it", () => {
    let clears = 0;
    for (let seed = 1; seed <= 30; seed++) {
      // Every half that lands on its own color completes a line of four.
      const d = new CapsuleDriver(preset, Array<string>(3).fill("RYRY.YRY"), "BBBB", seed).tap(Button.RotateCw).tap(Button.Right).frames(1, 0, 4).dropPiece();
      expect(framesUntil(d, "garbageLanded")).toBe(18);
      if (d.view.clearing.length === 0) {
        expect(untilNextPiece(d), `seed ${seed}`).toBe(18);
        continue;
      }
      clears++;
      expect(framesUntil(d, "capsulesCleared"), `seed ${seed}`).toBe(36);
      const again = d.view.clearing.length > 0;
      if (again) expect(framesUntil(d, "capsulesCleared"), `seed ${seed}`).toBe(36);
      else expect(untilNextPiece(d), `seed ${seed}`).toBe(24);
    }
    expect(clears).toBeGreaterThan(5);
    expect(clears).toBeLessThan(30);
  });

  test("without a clear, the capsule settles for 18 frames, and so does garbage", () => {
    expect(untilNextPiece(new CapsuleDriver(preset, ["R......."], "YB").dropPiece())).toBe(18);
    const d = new CapsuleDriver(preset, ["R......."], "YB").frames(1, 0, 1).dropPiece();
    expect(framesUntil(d, "garbageLanded")).toBe(18);
    expect(untilNextPiece(d)).toBe(18);
  });
});

test("Fusion keeps its waits: 18 frames before the first link and after garbage, and 24 after each link", () => {
  const fusion = (rows: string[], pieces: string): FusionBoardSetup => ({ gameMode: "fusion", games: ["tetra", "blob"], start: { rows, pieces } });
  const start = (rows: string[], pieces: string) => new VersusDriver(fusion(rows, pieces), fusion([], "O"), {}, 1);
  const chain = start(["..g.....", "..r.....", "..r.....", "ggrg...."], "rb O").frames(1, Button.HardDrop);
  expect([1, 2].map((links) => chain.until(() => chain.of("fusionCleared", 0).length === links))).toEqual([18, 24]);
  expect(chain.until(() => chain.view(0).falling.length > 0)).toBe(24);
  const calm = start([], "O O").frames(1, Button.HardDrop);
  expect(calm.until(() => calm.view(0).falling.length > 0)).toBe(18);
  const garbage = start([], "O O").give(0, 8).frames(1, Button.HardDrop);
  expect(garbage.until(() => garbage.of("garbageLanded", 0).length > 0)).toBe(18);
  expect(garbage.until(() => garbage.view(0).falling.length > 0)).toBe(18);
});
