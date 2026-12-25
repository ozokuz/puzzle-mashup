// GDD 2.1, Modern column and extras. Expected values are typed from the GDD, not read from the rule data.
import { describe, expect, test } from "vitest";
import { Button, SoloDriver } from "../support/drive";

const modern = (rows: string[] = [], pieces?: string, seed = 1) =>
  new SoloDriver({ rows, ...(pieces ? { pieces } : {}) }, seed, "modern");

const ROW = 6; // units, GDD 3.1

describe("pieces", () => {
  test("5 next pieces are shown", () => {
    expect(modern().view.next).toHaveLength(5);
  });

  test("the 7-bag deals every piece once in each group of seven", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const d = modern([], undefined, seed);
      const dealt: number[] = [];
      for (let i = 0; i < 4; i++) {
        dealt.push(d.view.falling[0]!.tile);
        d.tap(Button.HardDrop);
      }
      // Spread out by hand, so the board never fills: read the rest from the preview.
      dealt.push(d.view.falling[0]!.tile, ...d.view.next.map((p) => p.cells[0]!.tile));
      expect(new Set(dealt.slice(0, 7)).size).toBe(7);
      expect(new Set(dealt.slice(7, 10)).size).toBe(3);
    }
  });

  test("bags are shuffled", () => {
    const firsts = new Set(Array.from({ length: 60 }, (_, seed) => modern([], undefined, seed).view.falling[0]!.tile));
    expect(firsts.size).toBe(7);
  });
});

describe("movement", () => {
  test("gravity is 42 frames per row", () => {
    const d = modern([], "O").frames(41);
    expect(d.lowestFallingRow).toBe(20);
    expect(d.frames(1).lowestFallingRow).toBe(19);
    expect(d.frames(41).lowestFallingRow).toBe(19);
    expect(d.frames(1).lowestFallingRow).toBe(18);
  });

  test("soft drop is 2 frames per row", () => {
    expect(modern([], "O").frames(20, Button.SoftDrop).lowestFallingRow).toBe(10);
  });

  test("sideways repeat starts after 10 frames and then runs every 2", () => {
    const d = modern([], "O");
    const leftAfter = (frames: number) => d.frames(frames, Button.Left).fallingColumns[0];
    expect(leftAfter(1)).toBe(3);
    expect(leftAfter(9)).toBe(3);
    expect(leftAfter(1)).toBe(2);
    expect(leftAfter(1)).toBe(2);
    expect(leftAfter(1)).toBe(1);
    expect(leftAfter(2)).toBe(0);
  });

  test("hard drop lands and locks on the same frame", () => {
    const d = modern([], "OI").frames(1, Button.HardDrop);
    expect(d.stack).toEqual(["....OO....", "....OO...."]);
    expect(d.of("pieceLocked")).toHaveLength(1);
    d.frames(20, Button.HardDrop);
    expect(d.of("pieceLocked"), "holding it drops one piece").toHaveLength(1);
  });

  test("the ghost shows where the piece would land", () => {
    const d = modern(["....Z....."], "O");
    expect(d.view.ghost.map((c) => `${c.x},${c.y}`).sort()).toEqual(["4,1", "4,2", "5,1", "5,2"]);
    d.tap(Button.Right, 2);
    expect(d.view.ghost.map((c) => `${c.x},${c.y}`).sort()).toEqual(["6,0", "6,1", "7,0", "7,1"]);
  });
});

describe("hold", () => {
  const tileOf = (letter: string) => modern([], letter).view.falling[0]!.tile;
  const held = (d: SoloDriver) => d.view.hold?.piece?.cells[0]?.tile;

  test("stores the piece and brings in the next one, then swaps", () => {
    const d = modern([], "TIOSZ");
    expect(d.view.hold).toEqual({ piece: null, available: true });
    d.tap(Button.Hold);
    expect(held(d)).toBe(tileOf("T"));
    expect(d.falling).toEqual(["3,20", "4,20", "5,20", "6,20"]);
    d.tap(Button.HardDrop).tap(Button.Hold);
    expect(held(d)).toBe(tileOf("O"));
    expect(d.falling, "T returns in its spawn orientation").toEqual(["3,20", "4,20", "4,21", "5,20"]);
  });

  test("works once per piece", () => {
    const d = modern([], "TIO").tap(Button.Hold);
    expect(d.view.hold?.available).toBe(false);
    d.tap(Button.Hold);
    expect(held(d)).toBe(tileOf("T"));
    d.tap(Button.HardDrop);
    expect(d.view.hold?.available).toBe(true);
  });
});

describe("lock", () => {
  const locks = (d: SoloDriver) => d.of("pieceLocked").length;

  test("a piece locks after 30 grounded frames", () => {
    const d = modern([], "OI");
    while (d.lowestFallingRow > 0) d.frames(1);
    d.frames(29);
    expect(locks(d)).toBe(0);
    d.frames(1);
    expect(locks(d)).toBe(1);
  });

  test("soft drop doesn't lock a grounded piece sooner", () => {
    const d = modern([], "OI");
    while (d.lowestFallingRow > 0) d.frames(1, Button.SoftDrop);
    d.frames(29, Button.SoftDrop);
    expect(locks(d)).toBe(0);
    expect(locks(d.frames(1, Button.SoftDrop))).toBe(1);
  });

  test.each([
    ["moves", [Button.Left, Button.Right]],
    ["rotations", [Button.Rotate180, Button.Rotate180]], // an upright T stays on the ground
  ])("%s start the 30 frames again, up to 15 times", (_, pair) => {
    const d = modern([], "TI").tap(Button.RotateCw).lowerTo(0);
    for (let i = 0; i < 15; i++) d.frames(1, pair[i % 2]).frames(28);
    expect(locks(d)).toBe(0);
    d.frames(1, pair[1]); // the 16th
    expect(locks(d), "no 16th reset").toBe(0);
    d.frames(1);
    expect(locks(d)).toBe(1);
  });

  test("a blocked move resets nothing", () => {
    const d = modern([], "OI").tap(Button.Left, 6);
    while (d.lowestFallingRow > 0) d.frames(1);
    d.frames(20).frames(1, Button.Left).frames(8);
    expect(locks(d)).toBe(0);
    expect(locks(d.frames(1))).toBe(1);
  });

  test("falling to a new lowest row gives the resets back", () => {
    // A shelf at columns 4-5. The O uses its resets there, then falls off the left side.
    const shelf = Array.from({ length: 5 }, () => "...ZZZ....");
    const d = modern(shelf, "OI").lowerTo(5);
    for (let i = 0; i < 14; i++) d.frames(1, i % 2 ? Button.Right : Button.Left).frames(20);
    d.tap(Button.Left, 3).lowerTo(0);
    for (let i = 0; i < 15; i++) d.frames(1, i % 2 ? Button.Right : Button.Left).frames(28);
    expect(locks(d)).toBe(0);
  });

  test("kicking the piece off the ground forever can't stop it from locking", () => {
    const d = modern(["####.#####", "####.#####"], "TI");
    d.lowerTo(2);
    let frames = 0;
    while (locks(d) === 0 && frames < 6000) {
      d.tap(Button.Rotate180);
      frames += 2;
    }
    expect(frames).toBeLessThan(6000);
  });
});

/** Quad well on the right: an I turned upright and moved right clears four lines. */
const WELL = "#########.";
const wells = (count: number) => Array.from({ length: count }, () => WELL);
/** Keeps a clear from being a perfect clear. */
const STRAY = "Z.........";
const quad = (d: SoloDriver) => d.tap(Button.RotateCw).tap(Button.Right, 6).tap(Button.HardDrop);
/** Full rows stay for 20 frames before the next piece comes. */
const CLEAR = 20;
const lastClear = (d: SoloDriver) => d.of("linesCleared").at(-1)!;

describe("attack", () => {
  test.each([
    [1, 0],
    [2, 1],
    [3, 2],
    [4, 4],
  ])("a normal clear of %i lines sends %i rows", (lines, rows) => {
    const d = quad(modern([STRAY, ...wells(lines)], "I"));
    expect(lastClear(d)).toMatchObject({ lines, spin: "none", perfectClear: false });
    expect(d.sent).toBe(rows * ROW);
  });

  describe("T-spins", () => {
    const slot = (bottom: string) => ["...#......", "###...####", bottom];
    const intoSlot = (d: SoloDriver) => d.tap(Button.RotateCw).lowerTo(0);
    const triple = (bottom: string) => ["....#.....", "..........", "####.#####", "###..#####", bottom];
    const kickIn = (d: SoloDriver) =>
      d.tap(Button.Left, 2).lowerTo(3).tap(Button.Right).tap(Button.RotateCcw).tap(Button.HardDrop);

    test("a single sends 2 rows", () => {
      const d = intoSlot(modern(slot("####.####."), "T")).tap(Button.RotateCw).tap(Button.HardDrop);
      expect(lastClear(d)).toMatchObject({ lines: 1, spin: "tSpin" });
      expect(d.sent).toBe(2 * ROW);
    });

    test("a double sends 4 rows", () => {
      const d = intoSlot(modern(slot("####.#####"), "T")).tap(Button.RotateCw).tap(Button.HardDrop);
      expect(lastClear(d)).toMatchObject({ lines: 2, spin: "tSpin" });
      expect(d.sent).toBe(4 * ROW);
    });

    test("a triple, reached by a kick, sends 6 rows", () => {
      const d = kickIn(modern(triple("####.#####"), "T"));
      expect(lastClear(d)).toMatchObject({ lines: 3, spin: "tSpin" });
      expect(d.sent).toBe(6 * ROW);
    });

    test("one open front corner makes it a mini, which sends 0 rows for a single", () => {
      const d = intoSlot(modern(slot("####.####."), "T")).tap(Button.RotateCcw).tap(Button.HardDrop);
      expect(lastClear(d)).toMatchObject({ lines: 1, spin: "mini" });
      expect(d.sent).toBe(0);
    });

    test("the last kick makes a full T-spin even with an open front corner", () => {
      const d = kickIn(modern(triple("###..#####"), "T"));
      expect(lastClear(d)).toMatchObject({ lines: 2, spin: "tSpin" });
      expect(d.sent).toBe(4 * ROW);
    });

    test("fewer than three corners is no spin", () => {
      const d = intoSlot(modern(["###...####", "####.####."], "T")).tap(Button.RotateCw).tap(Button.HardDrop);
      expect(lastClear(d)).toMatchObject({ lines: 1, spin: "none" });
    });

    test("falling after the rotation cancels the spin", () => {
      // Three corners end up filled, but the T turned high above and only fell in.
      const d = modern(["####......", "####..####", "####.#####"], "T").tap(Button.RotateCw).tap(Button.HardDrop);
      expect(lastClear(d)).toMatchObject({ lines: 2, spin: "none" });
      expect(d.sent).toBe(1 * ROW);
    });

    test("a spin that clears nothing sends nothing", () => {
      const d = intoSlot(modern(["...#......", "###...###.", "####.####."], "T")).tap(Button.RotateCw).tap(Button.HardDrop);
      expect(d.of("pieceLocked")).toHaveLength(1);
      expect(d.of("attack")).toHaveLength(0);
    });
  });

  describe("spins with another piece", () => {
    test("an S that can't move sends 0 rows for a single", () => {
      const d = modern([STRAY, "####..####", ".##..#####"], "S");
      d.tap(Button.RotateCw).tap(Button.Left).lowerTo(1).tap(Button.RotateCw).tap(Button.HardDrop);
      expect(lastClear(d)).toMatchObject({ lines: 1, spin: "other" });
      expect(d.sent).toBe(0);
    });

    test("an S that can't move sends 1 row for a double", () => {
      const d = modern([STRAY, "####..####", "###..#####"], "S");
      d.tap(Button.RotateCw).tap(Button.Left).lowerTo(1).tap(Button.RotateCw).tap(Button.HardDrop);
      expect(lastClear(d)).toMatchObject({ lines: 2, spin: "other" });
      expect(d.sent).toBe(1 * ROW);
    });

    test("an L that can't move sends 2 rows for a triple", () => {
      const d = modern(["....#.....", "..........", "####.#####", "####.#####", "####..####"], "L");
      d.tap(Button.Right, 2).lowerTo(3).tap(Button.Left).tap(Button.RotateCw).tap(Button.HardDrop);
      expect(lastClear(d)).toMatchObject({ lines: 3, spin: "other" });
      expect(d.sent).toBe(2 * ROW);
    });

    test("a piece that can still move isn't a spin", () => {
      const d = modern([STRAY, "######...."], "I").lowerTo(1).tap(Button.RotateCw).tap(Button.RotateCcw);
      d.tap(Button.Right, 3).tap(Button.HardDrop);
      expect(lastClear(d).spin).toBe("none");
    });
  });

  test("combo adds min(4, floor(index / 2)) rows, the first clear having index 0", () => {
    // Singles send nothing themselves, so everything sent is combo.
    const rows = Array.from({ length: 11 }, () => "######....");
    const combo = modern([STRAY, ...rows], "I".repeat(11));
    const sent: number[] = [];
    for (let i = 0; i < 11; i++) {
      const before = combo.sent;
      combo.tap(Button.Right, 3).tap(Button.HardDrop).frames(CLEAR);
      sent.push((combo.sent - before) / ROW);
    }
    expect(sent).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4]);
  });

  test("a placement without a clear ends the combo", () => {
    const rows = Array.from({ length: 4 }, () => "######....");
    const d = modern([STRAY, ...rows], "IIOII");
    const clear = () => d.tap(Button.Right, 3).tap(Button.HardDrop).frames(CLEAR);
    clear();
    clear();
    expect(d.view.streaks).toContainEqual({ kind: "combo", length: 2 });
    d.tap(Button.Left, 4).tap(Button.HardDrop);
    expect(d.view.streaks).toEqual([]);
    clear();
    clear();
    expect(d.sent).toBe(0);
  });

  describe("back-to-back", () => {
    test("adds 1 row, plus one more unit for each further one", () => {
      const d = modern([STRAY, ...wells(16)], "IOIOIOI");
      const sent: number[] = [];
      for (let i = 0; i < 4; i++) {
        const before = d.sent;
        quad(d).frames(CLEAR);
        sent.push(d.sent - before);
        // A placement without a clear keeps the streak and ends the combo.
        if (i < 3) d.tap(Button.Left, 3).tap(Button.HardDrop);
      }
      expect(sent).toEqual([24, 24 + 6, 24 + 7, 24 + 8]);
      expect(d.view.streaks).toContainEqual({ kind: "backToBack", length: 4 });
    });

    test("a normal clear breaks it", () => {
      const broken = modern([STRAY, ...wells(9)], "IOL");
      quad(broken).frames(CLEAR);
      broken.tap(Button.HardDrop);
      expect(broken.view.streaks).toContainEqual({ kind: "backToBack", length: 1 });
      // An upright L clears the top of the well.
      broken.tap(Button.RotateCcw).tap(Button.Right, 8).tap(Button.HardDrop);
      expect(lastClear(broken)).toMatchObject({ lines: 2, backToBack: 0 });
      expect(broken.view.streaks.some((s) => s.kind === "backToBack")).toBe(false);
    });

    test("a T-spin continues a quad's streak", () => {
      // The quad comes down on the right; the slot below it waits for the T.
      const d = modern([...Array.from({ length: 4 }, () => "#########."), "...#.....#", "###...####", "####.#####"], "IT");
      quad(d).frames(CLEAR);
      expect(d.sent).toBe(24);
      d.tap(Button.RotateCw).lowerTo(0).tap(Button.RotateCw).tap(Button.HardDrop);
      // Double 4 rows, back-to-back 1 row, combo index 1 adds none.
      expect(d.sent - 24).toBe(5 * ROW);
      expect(lastClear(d)).toMatchObject({ spin: "tSpin", backToBack: 2, combo: 2 });
    });

    test("minis and other spins keep it going", () => {
      const mini = modern([...wells(4), "...#.....#", "###...####", "####.####."], "IT");
      quad(mini).frames(CLEAR);
      mini.tap(Button.RotateCw).lowerTo(0).tap(Button.RotateCcw).tap(Button.HardDrop);
      expect(lastClear(mini)).toMatchObject({ spin: "mini", backToBack: 2 });

      const other = modern([...wells(4), "Z........Z", "####..####", "###..#####"], "IS");
      quad(other).frames(CLEAR);
      other.tap(Button.RotateCw).tap(Button.Left).lowerTo(1).tap(Button.RotateCw).tap(Button.HardDrop);
      expect(lastClear(other)).toMatchObject({ spin: "other", backToBack: 2 });
      expect(other.sent - 24).toBe(2 * ROW);
    });

    test("a spin without a clear neither breaks nor extends it", () => {
      const d = modern([...wells(4), "...#.....#", "###...###.", "####.####."], "IT");
      quad(d).frames(CLEAR);
      d.tap(Button.RotateCw).lowerTo(0).tap(Button.RotateCw).tap(Button.HardDrop);
      expect(d.view.streaks).toEqual([{ kind: "backToBack", length: 1 }]);
    });
  });

  test("a perfect clear adds 6 rows", () => {
    const d = quad(modern(wells(4), "I")).frames(CLEAR);
    expect(d.stack).toEqual([]);
    expect(lastClear(d).perfectClear).toBe(true);
    expect(d.sent).toBe((4 + 6) * ROW);
  });
});
