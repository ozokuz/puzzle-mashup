// GDD 3: garbage between two players. Units everywhere; 6 are one Tetra row.
import { describe, expect, test } from "vitest";
import type { BoardSetup } from "../../src/core/board";
import { restoreMatch } from "../../src/core/match";
import { DEFAULT_TUNING } from "../../src/core/tuning";
import { Button, printStack } from "../support/drive";
import { panelSetup, printPanels } from "../support/panel";
import { DOUBLE, EMPTY_BLOB, EMPTY_TETRA, QUAD, start, TWO_CHAIN, VersusDriver } from "../support/versus";

const MINUTE = 3600;
/** Round percentages for rules that don't depend on the balance. */
const PLAIN = { matchups: { tetra: { tetra: 100, blob: 50 }, blob: { tetra: 100, blob: 100 } } };
const totalSent = (d: VersusDriver, seat: number) => d.of("garbageSent", seat).reduce((sum, e) => sum + e.units, 0);

describe("matchup percentages (GDD 3.2)", () => {
  test("the whole table", () => {
    const { matchups } = DEFAULT_TUNING;
    expect(matchups.tetra).toEqual({ tetra: 100, blob: 35, capsule: 75, panel: 25 });
    expect(matchups.blob).toEqual({ tetra: 45, blob: 10, capsule: 33, panel: 10 });
    expect(matchups.capsule).toEqual({ tetra: 200, blob: 60, capsule: 275, panel: 40 });
    expect(matchups.panel).toEqual({ tetra: 100, blob: 40, capsule: 60, panel: 50 });
    expect(matchups.fusion).toEqual({ fusion: 100 }); // GDD 4.3
  });

  test("a Tetra quad is 24 units to Tetra and 8 to Blob", () => {
    expect(new VersusDriver(QUAD, EMPTY_TETRA).drop(0).waiting).toEqual([0, 24]);
    expect(new VersusDriver(QUAD, EMPTY_BLOB).drop(0).waiting).toEqual([0, 8]); // 35% is 8.4
  });

  test("a 5-unit Blob link is 2 to Tetra, and to Blob a fraction that waits for the next attack", () => {
    for (const [board, units] of [[EMPTY_TETRA, 2], [EMPTY_BLOB, 0]] as const) {
      const d = new VersusDriver(TWO_CHAIN, board).drop(0);
      d.until(() => d.of("attack", 0).length > 0);
      expect(d.of("attack", 0)).toMatchObject([{ units: 5 }]);
      expect(d.waiting).toEqual([0, units]);
    }
  });
});

describe("Capsule vs Panel (GDD 3.1 and 3.2)", () => {
  /** Column 4 gets red below blue: four lines, which are 12 units to another game. */
  const FOUR_LINES = start("capsule", ["yy......", "yy......", "yy......", "bbb.....", "rrr.....", "yybb...."], "RBYRBYRR");
  const EMPTY_CAPSULE = start("capsule", ["R......B"], "RBYRBYRR");
  const EMPTY_PANEL = panelSetup(["RGBYRG"]);

  test("a Capsule clear reaches Panel at 40%, as a solid block", () => {
    const d = new VersusDriver(FOUR_LINES, EMPTY_PANEL).frames(1, Button.RotateCcw).frames(1).frames(1, Button.HardDrop);
    d.until(() => d.of("attack", 0).length > 0);
    expect(d.of("attack", 0)).toMatchObject([{ units: 12 }]);
    expect(d.of("garbageSent", 0)).toMatchObject([{ units: 4 }]);
    d.frames(60);
    expect(d.of("garbageLanded", 1)).toMatchObject([{ units: 4 }]);
    expect(printPanels(d.view(1))).toEqual([expect.stringMatching(/^\.*####\.*$/), "RGBYRG"]);
  });

  test("a virus is worth 2 units to Panel before scaling", () => {
    const virus = start("capsule", ["bbb.....", "Rrr....."], "RBYRBYRR");
    const d = new VersusDriver(virus, EMPTY_PANEL).frames(1, Button.RotateCcw).frames(1).frames(1, Button.HardDrop);
    d.until(() => d.of("attack", 0).length > 0);
    // Two lines (4), a virus (2) and an emptied bottle (12).
    expect(d.of("attack", 0)).toMatchObject([{ units: 18 }]);
    expect(d.of("garbageSent", 0)).toMatchObject([{ units: 7 }]);
  });

  test("a Panel combo reaches Capsule at 60%, as loose halves", () => {
    // Twelve panels at once: 6 + 6 units. 60% is 7.2, and the fraction waits for the next attack.
    const twelve = panelSetup(["RRRGGG", "BBBYYY"]);
    const d = new VersusDriver(twelve, EMPTY_CAPSULE).frames(1);
    expect(d.of("attack", 0)).toMatchObject([{ units: 12 }]);
    expect(d.of("garbageSent", 0)).toMatchObject([{ units: 7 }]);
    d.frames(30).frames(1, 0, Button.HardDrop);
    d.until(() => d.of("garbageLanded", 1).length > 0);
    expect(d.of("garbageLanded", 1)).toMatchObject([{ units: 4 }]);
    expect(d.view(1).waitingGarbage).toBe(3);
  });

  test("Capsule takes at most 4 halves at once and Panel at most 4 full rows", () => {
    const d = new VersusDriver(EMPTY_CAPSULE, EMPTY_PANEL).give(0, 10).give(1, 40);
    d.frames(1, Button.HardDrop);
    d.until(() => d.of("garbageLanded", 0).length > 0 && d.of("garbageLanded", 1).length > 0);
    d.frames(10);
    expect(d.of("garbageLanded", 0)).toMatchObject([{ units: 4 }]);
    expect(d.of("garbageLanded", 1).reduce((sum, e) => sum + e.units, 0)).toBe(24);
  });
});

describe("from clear to landing (GDD 3.3)", () => {
  test("an attack cancels the sender's waiting garbage before it is scaled", () => {
    const d = new VersusDriver(QUAD, EMPTY_BLOB, PLAIN).give(0, 12).drop(0);
    expect(d.of("attack", 0)).toMatchObject([{ units: 24 }]);
    expect(d.of("garbageCancelled", 0)).toMatchObject([{ units: 12 }]);
    expect(d.waiting).toEqual([0, 6]); // half of the 12 left over
  });

  test("garbage on its way can be cancelled too", () => {
    const d = new VersusDriver(QUAD, QUAD).drop(0);
    expect(d.waiting).toEqual([0, 24]);
    d.drop(1);
    expect(d.waiting).toEqual([0, 0]);
  });

  test("the host's multiplier counts, and fractions carry over to the next attack", () => {
    const rows = Array<string>(4).fill("####..####");
    const twice: BoardSetup = { ...DOUBLE, start: { rows: [...rows, "....##...."], pieces: "OOO" } };
    // A double and then a double with combo index 1: 6 units each, 1.5 after scaling.
    const d = new VersusDriver(twice, EMPTY_BLOB, { ...PLAIN, multiplierPercent: 50 }).drop(0);
    expect(d.waiting).toEqual([0, 1]);
    d.drop(0);
    expect(d.of("attack", 0)).toMatchObject([{ units: 6 }, { units: 6 }]);
    expect(d.waiting).toEqual([0, 3]);
  });

  test("attacks on the same frame cancel out, whoever sits where", () => {
    expect(new VersusDriver(QUAD, QUAD).drop(0, 1).waiting).toEqual([0, 0]);
    expect(new VersusDriver(QUAD, DOUBLE).drop(0, 1).waiting).toEqual([0, 18]);
    expect(new VersusDriver(DOUBLE, QUAD).drop(0, 1).waiting).toEqual([18, 0]);
  });

  test("attacks between different games cancel out after scaling", () => {
    const alone = new VersusDriver(TWO_CHAIN, EMPTY_TETRA, PLAIN).drop(0);
    alone.until(() => alone.of("attack", 0).length > 0);
    const hit = alone.match.roundFrame - 1;
    for (const blobSeat of [0, 1]) {
      const boards = blobSeat === 0 ? ([TWO_CHAIN, QUAD] as const) : ([QUAD, TWO_CHAIN] as const);
      const d = new VersusDriver(...boards, PLAIN).drop(blobSeat);
      d.frames(hit - 1 - d.match.roundFrame).drop(1 - blobSeat);
      expect(d.of("attack", blobSeat)).toHaveLength(1);
      expect(d.waiting[blobSeat]).toBe(12 - 5);
      expect(d.waiting[1 - blobSeat]).toBe(0);
    }
  });

  test("an attack travels for 20 frames before it can land", () => {
    for (const [wait, landed] of [[19, 0], [20, 1]] as const) {
      const d = new VersusDriver(QUAD, EMPTY_TETRA).drop(0);
      d.frames(wait - 1).frames(1, 0, Button.HardDrop);
      expect(d.of("garbageLanded", 1), `${wait} frames later`).toHaveLength(landed);
    }
    const slow = new VersusDriver(QUAD, EMPTY_TETRA, { travelFrames: 40 }).drop(0).frames(30).frames(1, 0, Button.HardDrop);
    expect(slow.of("garbageLanded", 1)).toHaveLength(0);
  });

  test("what is over the limit keeps waiting, and an attack keeps its hole", () => {
    const limits = { ...DEFAULT_TUNING.landingLimits, tetra: 12 };
    const d = new VersusDriver(QUAD, EMPTY_TETRA, { landingLimits: limits }).drop(0).frames(20, 0, 0);
    d.frames(1, 0, Button.HardDrop);
    expect(d.waiting).toEqual([0, 12]);
    d.frames(1).frames(1, 0, Button.HardDrop);
    expect(d.waiting).toEqual([0, 0]);
    const garbage = printStack(d.view(1)).filter((row) => row.includes("#"));
    expect(garbage).toHaveLength(4);
    expect(new Set(garbage).size).toBe(1);
  });

  test("the limits are 8 rows, 24, 4 and 4 full rows, and 16 in Fusion", () => {
    expect(DEFAULT_TUNING.landingLimits).toEqual({ tetra: 48, blob: 24, capsule: 4, panel: 24, fusion: 16 });
  });
});

describe("opener protection (GDD 3.3)", () => {
  test("a smaller attack cancels double, and nothing of it is sent", () => {
    expect(new VersusDriver(DOUBLE, EMPTY_TETRA).give(0, 20).drop(0).waiting).toEqual([8, 0]);
    expect(new VersusDriver(DOUBLE, EMPTY_TETRA).give(0, 8).drop(0).waiting).toEqual([0, 0]);
  });

  test("an attack as large as the waiting garbage cancels normally", () => {
    expect(new VersusDriver(DOUBLE, EMPTY_TETRA).give(0, 6).drop(0).waiting).toEqual([0, 0]);
    expect(new VersusDriver(QUAD, EMPTY_TETRA).give(0, 18).drop(0).waiting).toEqual([0, 6]);
  });

  test.each([[14, 8], [15, 14]])("placement %i leaves %i of 20", (placement, left) => {
    const board: BoardSetup = { ...DOUBLE, start: { rows: ["####..####", "####..####"], pieces: "O".repeat(16) } };
    const d = new VersusDriver(board, EMPTY_TETRA);
    for (let i = 1; i < placement; i++) {
      const [button, taps] = ([[Button.Left, 4], [Button.Left, 2], [Button.Right, 2], [Button.Right, 4]] as const)[i % 4]!;
      for (let tap = 0; tap < taps; tap++) d.frames(1, button).frames(1);
      d.frames(1, Button.HardDrop);
    }
    d.give(0, 20).drop(0);
    expect(d.of("pieceLocked", 0)).toHaveLength(placement);
    expect(d.waiting).toEqual([left, 0]);
  });

  test("the host can turn it off", () => {
    expect(new VersusDriver(DOUBLE, EMPTY_TETRA, { openerPlacements: 0 }).give(0, 20).drop(0).waiting).toEqual([14, 0]);
  });
});

describe("long rounds (GDD 3.4)", () => {
  test.each([
    [3 * MINUTE - 10, 24],
    [3 * MINUTE, 24],
    [4 * MINUTE, 35], // 24 × 1.48 = 35.52
    [18 * MINUTE, 196], // 24 × 8.2 = 196.8
  ])("a quad %i frames in is %i units", (frame, units) => {
    expect(new VersusDriver(QUAD, EMPTY_TETRA).skipTo(frame).drop(0).waiting).toEqual([0, units]);
  });

  test.each([
    [0, 42 * 10],
    [3 * MINUTE + 1000, 42 * 10],
    [3 * MINUTE + 1800, 382], // 420 / 1.1, rounded up
    [18 * MINUTE, 105],
    [40 * MINUTE, 105], // no faster than 4 ×
  ])("ten rows take a Modern Tetra piece %i frames in %i frames", (frame, frames) => {
    const d = new VersusDriver(EMPTY_TETRA, EMPTY_TETRA).skipTo(frame);
    const row = () => Math.min(...d.view(0).falling.map((c) => c.y));
    const from = row();
    expect(d.until(() => row() === from - 10)).toBe(frames);
  });
});

test("waiting garbage is shown in the receiver's shape, on the way and then about to land", () => {
  const rows = new VersusDriver(QUAD, EMPTY_TETRA).drop(0).frames(1);
  expect(rows.view(1).incoming).toMatchObject([{ units: 24, onTheWay: true, shape: { width: 10, height: 4 } }]);
  expect(rows.view(1).incoming[0]!.shape.cells).toHaveLength(36);
  rows.frames(18);
  expect(rows.view(1).incoming).toMatchObject([{ units: 24, onTheWay: false }]);
  // The hole on show is where the hole will be.
  const shown = rows.view(1).incoming[0]!.shape.cells.filter((c) => c.y === 0).map((c) => c.x);
  rows.frames(1, 0, Button.HardDrop);
  const bottom = printStack(rows.view(1)).at(-1)!;
  expect([...bottom].flatMap((tile, x) => (tile === "#" ? [x] : []))).toEqual(shown);

  const loose = new VersusDriver(QUAD, EMPTY_BLOB, PLAIN).drop(0).frames(1).view(1).incoming;
  expect(loose).toMatchObject([{ units: 12, onTheWay: true, shape: { width: 6, height: 2 } }]);

  // Less than a row is waiting but has no shape yet.
  const part = new VersusDriver(EMPTY_TETRA, EMPTY_TETRA).give(0, 8).view(0);
  expect(part.waitingGarbage).toBe(8);
  expect(part.incoming).toMatchObject([{ units: 6 }]);
});

test("garbage already sent stays when its sender tops out, and never changes the next pieces", () => {
  const d = new VersusDriver(QUAD, EMPTY_TETRA);
  const quiet = new VersusDriver(EMPTY_TETRA, EMPTY_TETRA);
  d.drop(0).frames(20).frames(1, 0, Button.HardDrop);
  quiet.frames(22).frames(1, 0, Button.HardDrop);
  expect(d.of("garbageLanded", 1)).toHaveLength(1);
  expect(d.view(1).next).toEqual(quiet.view(1).next);
});

test("fractions and garbage on the way survive a save", () => {
  const d = new VersusDriver(QUAD, EMPTY_BLOB, { multiplierPercent: 75 }).drop(0);
  const copy = restoreMatch(JSON.parse(JSON.stringify(d.match.save())));
  for (let i = 0; i < 300; i++) {
    const buttons = [i % 9 === 0 ? Button.HardDrop : 0, i % 7 === 0 ? Button.HardDrop : 0];
    d.match.step(buttons);
    copy.step(buttons);
  }
  expect(copy.checksum()).toBe(d.match.checksum());
});
