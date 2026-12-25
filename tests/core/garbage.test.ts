// GDD 3: garbage between two players. Units everywhere; 6 are one Tetra row.
import { describe, expect, test } from "vitest";
import type { BoardSetup } from "../../src/core/board";
import { restoreMatch } from "../../src/core/match";
import { DEFAULT_TUNING, setMatchup } from "../../src/core/tuning";
import { FOUR_LINES } from "../support/capsule";
import { Button, printStack } from "../support/drive";
import { panelSetup, printPanels } from "../support/panel";
import { percentages } from "../support/percentages";
import { DOUBLE, EMPTY_BLOB, EMPTY_TETRA, QUAD, start, TWO_CHAIN, VersusDriver } from "../support/versus";

const MINUTE = 3600;
/** Round percentages for rules that don't depend on the balance. */
const PLAIN = percentages({ tetra: { tetra: 100, blob: 50 }, blob: { tetra: 100, blob: 100 } });
const FOUR_LINES_CAPSULE = start("capsule", FOUR_LINES, "RBYRBYRR");
const EMPTY_CAPSULE = start("capsule", ["R......B"], "RBYRBYRR");
const EMPTY_PANEL = panelSetup(["RGBYRG"]);
const classic = (setup: BoardSetup): BoardSetup => ({ ...setup, rulePreset: "classic" }) as BoardSetup;
const totalSent = (d: VersusDriver, seat: number) => d.of("garbageSent", seat).reduce((sum, e) => sum + e.units, 0);

describe("matchup percentages (GDD 3.2)", () => {
  test("the whole table for each rule preset", () => {
    expect(DEFAULT_TUNING.matchups).toEqual({
      classic: {
        tetra: { tetra: 100, blob: 35, capsule: 75, panel: 120 },
        blob: { tetra: 50, blob: 15, capsule: 45, panel: 20 },
        capsule: { tetra: 175, blob: 45, capsule: 240, panel: 150 },
        panel: { tetra: 90, blob: 10, capsule: 45, panel: 70 },
      },
      modern: {
        tetra: { tetra: 100, blob: 15, capsule: 25, panel: 40 },
        blob: { tetra: 30, blob: 12, capsule: 33, panel: 25 },
        capsule: { tetra: 200, blob: 90, capsule: 200, panel: 170 },
        panel: { tetra: 120, blob: 35, capsule: 50, panel: 70 },
      },
    });
  });

  test("Fusion has a single percentage (GDD 4.3)", () => {
    expect(DEFAULT_TUNING.fusionPercent).toBe(100);
  });

  test("the receiver's rule preset decides which percentage counts, for sending and for cancelling", () => {
    const blob = { gameMode: "blob" } as const;
    const tuning = setMatchup(setMatchup(DEFAULT_TUNING, "tetra", { ...blob, rulePreset: "classic" }, 100), "tetra", { ...blob, rulePreset: "modern" }, 50);
    // A double is 6 units on both presets. Classic has no hard drop.
    const attack = (sender: BoardSetup, receiver: BoardSetup, waiting: number) => {
      const d = new VersusDriver(sender, receiver, { ...tuning, openerPlacements: 0 }).give(0, waiting);
      d.until(() => d.frames(1, Button.SoftDrop).of("attack", 0).length > 0);
      return [d.of("attack", 0)[0]!.units, d.of("garbageCancelled", 0)[0]?.units, d.of("garbageSent", 0)[0]?.units];
    };
    for (const sender of [DOUBLE, classic(DOUBLE)]) {
      expect(attack(sender, EMPTY_BLOB, 2)).toEqual([6, 2, 1]);
      expect(attack(sender, classic(EMPTY_BLOB), 2)).toEqual([6, 2, 4]);
      expect(attack(sender, EMPTY_BLOB, 6)).toEqual([6, 3, undefined]);
      expect(attack(sender, classic(EMPTY_BLOB), 6)).toEqual([6, 6, undefined]);
    }
  });

  test("a Tetra quad is 24 units to Tetra, and 8 to Classic and 3 to Modern Blob", () => {
    expect(new VersusDriver(QUAD, EMPTY_TETRA).drop(0).waiting).toEqual([0, 24]);
    expect(new VersusDriver(QUAD, classic(EMPTY_BLOB)).drop(0).waiting).toEqual([0, 8]); // 35% is 8.4
    expect(new VersusDriver(QUAD, EMPTY_BLOB).drop(0).waiting).toEqual([0, 3]); // 15% is 3.6
  });

  test("a 5-unit Blob link is 2 to Classic and 1 to Modern Tetra, and to Blob a fraction that waits for the next attack", () => {
    for (const [board, units] of [[classic(EMPTY_TETRA), 2], [EMPTY_TETRA, 1], [classic(EMPTY_BLOB), 0], [EMPTY_BLOB, 0]] as const) {
      const d = new VersusDriver(TWO_CHAIN, board).drop(0);
      d.until(() => d.of("attack", 0).length > 0);
      expect(d.of("attack", 0)).toMatchObject([{ units: 5 }]);
      expect(d.waiting).toEqual([0, units]);
    }
  });
});

describe("Capsule vs Panel (GDD 3.1 and 3.2)", () => {
  const OWN = percentages({ capsule: { panel: 40 }, panel: { capsule: 60 } });

  test("by default 12 units are 20 to Modern and 18 to Classic Panel, and 6 and 5 to Capsule", () => {
    for (const [board, units] of [[EMPTY_PANEL, 20], [classic(EMPTY_PANEL), 18]] as const) {
      const d = new VersusDriver(FOUR_LINES_CAPSULE, board).frames(1, Button.RotateCcw).frames(1).frames(1, Button.HardDrop);
      d.until(() => d.of("attack", 0).length > 0);
      expect(d.of("attack", 0)).toMatchObject([{ units: 12 }]);
      expect(d.of("garbageSent", 0)).toMatchObject([{ units }]); // 170% is 20.4 and 150% is 18
    }
    for (const [board, units] of [[EMPTY_CAPSULE, 6], [classic(EMPTY_CAPSULE), 5]] as const) {
      const d = new VersusDriver(panelSetup(["RRRGGG", "BBBYYY"]), board).frames(1);
      expect(d.of("attack", 0)).toMatchObject([{ units: 12 }]);
      expect(d.of("garbageSent", 0)).toMatchObject([{ units }]); // 50% is 6 and 45% is 5.4
    }
  });

  test("a Capsule clear reaches Panel at its percentage, as a solid block", () => {
    const d = new VersusDriver(FOUR_LINES_CAPSULE, EMPTY_PANEL, OWN).frames(1, Button.RotateCcw).frames(1).frames(1, Button.HardDrop);
    d.until(() => d.of("attack", 0).length > 0);
    expect(d.of("attack", 0)).toMatchObject([{ units: 12 }]);
    expect(d.of("garbageSent", 0)).toMatchObject([{ units: 4 }]);
    d.frames(60);
    expect(d.of("garbageLanded", 1)).toMatchObject([{ units: 4 }]);
    expect(printPanels(d.view(1))).toEqual([expect.stringMatching(/^\.*####\.*$/), "RGBYRG"]);
  });

  test("a virus is worth 2 units to Panel before scaling", () => {
    const virus = start("capsule", ["bbb.....", "Rrr....."], "RBYRBYRR");
    const d = new VersusDriver(virus, EMPTY_PANEL, OWN).frames(1, Button.RotateCcw).frames(1).frames(1, Button.HardDrop);
    d.until(() => d.of("attack", 0).length > 0);
    // Two lines (4), a virus (2) and an emptied bottle (12).
    expect(d.of("attack", 0)).toMatchObject([{ units: 18 }]);
    expect(d.of("garbageSent", 0)).toMatchObject([{ units: 7 }]);
  });

  test("a Panel combo reaches Capsule at its percentage, as loose halves", () => {
    // Twelve panels at once: 6 + 6 units. 60% is 7.2, and the fraction waits for the next attack.
    const twelve = panelSetup(["RRRGGG", "BBBYYY"]);
    const d = new VersusDriver(twelve, EMPTY_CAPSULE, OWN).frames(1);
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
  test("an attack is scaled before it cancels the sender's waiting garbage, and the rest is sent", () => {
    const d = new VersusDriver(QUAD, EMPTY_BLOB, PLAIN).give(0, 8).drop(0);
    expect(d.of("attack", 0)).toMatchObject([{ units: 24 }]);
    expect(d.of("garbageCancelled", 0)).toMatchObject([{ units: 8 }]);
    expect(d.waiting).toEqual([0, 4]); // half of 24 is 12
  });

  describe("an attack cancels as much as it would send, for every pair of games", () => {
    const attackers = { tetra: QUAD, blob: TWO_CHAIN, capsule: FOUR_LINES_CAPSULE, panel: panelSetup(["RRRGGG", "BBBYYY"]) };
    const receivers = { tetra: EMPTY_TETRA, blob: EMPTY_BLOB, capsule: EMPTY_CAPSULE, panel: EMPTY_PANEL };

    /** Each pair has its own, so that none passes with another's. */
    const OWN = percentages({
      tetra: { tetra: 100, blob: 35, capsule: 75, panel: 25 },
      blob: { tetra: 45, blob: 10, capsule: 33, panel: 10 },
      capsule: { tetra: 200, blob: 60, capsule: 275, panel: 40 },
      panel: { tetra: 100, blob: 40, capsule: 60, panel: 50 },
    });

    /** Seat 0 clears once with this much waiting. Returns what it cancelled and sent. */
    function clear(from: keyof typeof attackers, to: keyof typeof receivers, waiting: number): number[] {
      const d = new VersusDriver(attackers[from], receivers[to], { ...OWN, multiplierPercent: 300, openerPlacements: 0 });
      // Panel clears on the first frame. The others need a drop, turned first in Capsule.
      if (from === "capsule") d.frames(1, Button.RotateCcw).frames(1);
      if (from === "tetra") d.frames(1, Button.RotateCw);
      const garbage = waiting > 0 ? [{ seat: 0, units: waiting, frame: d.match.roundFrame }] : [];
      d.events.push(...d.match.step([from === "panel" ? 0 : Button.HardDrop], garbage));
      d.until(() => d.of("attack", 0).length > 0);
      return [d.of("garbageCancelled", 0).reduce((sum, e) => sum + e.units, 0), totalSent(d, 0)];
    }

    // At three times the strength, so that the small ones count too.
    test.each([
      ["tetra", "tetra", 72], ["tetra", "blob", 25], ["tetra", "capsule", 54], ["tetra", "panel", 18], // of 24 units
      ["blob", "tetra", 6], ["blob", "blob", 1], ["blob", "capsule", 4], ["blob", "panel", 1], // of 5
      ["capsule", "tetra", 72], ["capsule", "blob", 21], ["capsule", "panel", 14], // of 12
      ["capsule", "capsule", 33], // of 4 pieces
      ["panel", "tetra", 36], ["panel", "blob", 14], ["panel", "capsule", 21], ["panel", "panel", 18], // of 12
    ] as const)("%s against %s: %i", (from, to, units) => {
      expect(clear(from, to, 0)).toEqual([0, units]);
      expect(clear(from, to, 100)).toEqual([units, 0]);
      expect(clear(from, to, units)).toEqual([units, 0]);
      if (units > 1) expect(clear(from, to, units - 1)).toEqual([units - 1, 1]);
    });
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
    d.frames(20).drop(0); // The first double takes 20 frames to go.
    expect(d.of("attack", 0)).toMatchObject([{ units: 6 }, { units: 6 }]);
    expect(d.waiting).toEqual([0, 3]);
  });

  test.each([
    [1, 1, 2], // Cancels 1 of 1. The other half joins the next 1.5.
    [2, 2, 1], // Cancels 1, then 1 of the next 2.
    [9, 3, 0],
  ])("fractions carry over from cancelling too: with %i waiting it cancels %i and sends %i", (waiting, cancelled, sent) => {
    const rows = Array<string>(4).fill("####..####");
    const twice: BoardSetup = { ...DOUBLE, start: { rows: [...rows, "....##...."], pieces: "OOO" } };
    const d = new VersusDriver(twice, EMPTY_BLOB, { ...PLAIN, multiplierPercent: 50, openerPlacements: 0 }).give(0, waiting);
    d.drop(0).frames(20).drop(0);
    expect(d.of("attack", 0)).toMatchObject([{ units: 6 }, { units: 6 }]);
    expect(d.of("garbageCancelled", 0).reduce((sum, e) => sum + e.units, 0)).toBe(cancelled);
    expect(totalSent(d, 0)).toBe(sent);
  });

  test("an attack too small to send anything cancels nothing yet", () => {
    const d = new VersusDriver(TWO_CHAIN, EMPTY_BLOB, percentages({ blob: { blob: 10 } })).give(0, 5).drop(0); // 10% of 5 units
    d.until(() => d.of("attack", 0).length > 0);
    expect(d.of("garbageCancelled", 0)).toEqual([]);
    expect(d.waiting).toEqual([5, 0]);
  });

  test("attacks on the same frame cancel out after each has cancelled its sender's waiting garbage", () => {
    const d = new VersusDriver(QUAD, QUAD, { openerPlacements: 0 }).give(0, 10).drop(0, 1);
    expect(d.of("garbageCancelled", 0)).toMatchObject([{ units: 10 }]);
    expect(d.waiting).toEqual([10, 0]); // 14 against 24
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

  test("the scaled attack is what counts as smaller", () => {
    // 24 units are 12 to Blob here.
    expect(new VersusDriver(QUAD, EMPTY_BLOB, PLAIN).give(0, 30).drop(0).waiting).toEqual([6, 0]);
    expect(new VersusDriver(QUAD, EMPTY_BLOB, PLAIN).give(0, 13).drop(0).waiting).toEqual([0, 0]);
    expect(new VersusDriver(QUAD, EMPTY_BLOB, PLAIN).give(0, 12).drop(0).waiting).toEqual([0, 0]);
    expect(new VersusDriver(QUAD, EMPTY_BLOB, PLAIN).give(0, 11).drop(0).waiting).toEqual([0, 1]);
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

  test("cancelling grows as much as sending", () => {
    const at = (frame: number) => {
      const d = new VersusDriver(QUAD, EMPTY_TETRA, { openerPlacements: 0 }).skipTo(frame).give(0, 50).drop(0);
      return d.of("garbageCancelled", 0).map((e) => e.units);
    };
    expect(at(3 * MINUTE)).toEqual([24]);
    expect(at(4 * MINUTE)).toEqual([35]);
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
