// #89: what the HUD shows of a player's round. Expected numbers are worked out by hand from the ticket's formulas and the table in GDD 7.
import { describe, expect, test } from "vitest";
import type { GameBoardSetup } from "../../src/core/board";
import { DEFAULT_HANDLING } from "../../src/core/handling";
import { createMatch, restoreMatch, type Match } from "../../src/core/match";
import { BlobDriver } from "../support/blob";
import { Button, SoloDriver } from "../support/drive";
import { PanelDriver } from "../support/panel";
import { CapsuleDriver } from "../support/capsule";
import { percentages } from "../support/percentages";
import { game, SwapDriver } from "../support/swap";
import { DOUBLE, EMPTY_TETRA, QUAD, VersusDriver } from "../support/versus";

const PLAIN = percentages({ tetra: { tetra: 100 } });
const tetra = (rows: string[], pieces: string) => new SoloDriver({ rows, pieces }, 1, "modern");
/** Plays on until this many frames of the round are over. */
const upTo = (match: Match, frames: number) => {
  while (match.roundFrame < frames) match.step([]);
  return match;
};

describe("pace", () => {
  test("before the first frame and before the first piece, everything is zero", () => {
    const d = tetra([], "OOOO");
    const nothing = { pace: 0, paceOf: "pieces", score: 0, apm: 0, vs: 0 };
    expect(d.match.stats(0)).toEqual(nothing);
    expect(d.frames(1).match.stats(0)).toEqual(nothing);
  });

  test("pieces per second counts locked pieces over the round's seconds", () => {
    const d = tetra([], "OOOO").tap(Button.HardDrop, 3);
    expect(upTo(d.match, 120).stats(0)).toMatchObject({ pace: 1.5, paceOf: "pieces" });
  });

  test("Panel counts swaps instead", () => {
    const d = new PanelDriver(["RGBYRG"]).swapAt(2, 0).frames(9).swapAt(2, 0);
    expect(upTo(d.match, 240).stats(0)).toMatchObject({ pace: 0.5, paceOf: "swaps" });
  });

  test("it stands still once the player is out", () => {
    const d = new VersusDriver(EMPTY_TETRA, EMPTY_TETRA);
    d.frames(59).frames(1, Button.HardDrop);
    d.match.step([], [], [], [{ seat: 0, frame: 60 }]);
    d.frames(100);
    expect(d.match.stats(0).pace).toBe(1);
  });

  test("a new round starts from zero", () => {
    const { match } = tetra([], "OOOO").tap(Button.HardDrop, 3);
    expect(createMatch(match.setup, 2).stats(0)).toMatchObject({ pace: 0, score: 0 });
  });
});

describe("in Swap", () => {
  const tetraFirst: GameBoardSetup[] = [game("tetra", [], "OOOO"), game("panel", ["RGBYRG"])];

  test("each board shows its own pace, over the time on boards of that sort", () => {
    const d = new SwapDriver([tetraFirst, tetraFirst], 120);
    d.tap(Button.HardDrop).tap(Button.HardDrop).toSwap();
    // The clock of the round shows the swap from the next frame on.
    expect(d.match.stats(0)).toMatchObject({ pace: 1, paceOf: "pieces" });
    // The cursor starts over the empty part of the stack.
    for (let i = 0; i < 4; i++) d.tap(Button.SoftDrop);
    d.tap(Button.Swap);
    while (d.match.roundFrame < 180) d.frames(1);
    expect(d.of("panelsSwapped", 1)).toHaveLength(1);
    expect(d.match.stats(0)).toMatchObject({ pace: 1, paceOf: "swaps" });
    d.toSwap().frames(120);
    // 240 frames of Tetra now.
    expect(d.match.stats(0)).toMatchObject({ pace: 0.5, paceOf: "pieces" });
  });

  test("the VS Score counts pieces and swaps of all boards together", () => {
    const boards = [game("tetra", ["####..####", "####..####", "....##...."], "OOOO"), game("panel", ["RGBYRG"])];
    const d = new SwapDriver([boards, [game("tetra"), game("blob")]], 120, { ...PLAIN, openerPlacements: 0 });
    d.tap(Button.HardDrop).toSwap();
    for (let i = 0; i < 4; i++) d.tap(Button.SoftDrop);
    d.tap(Button.Swap);
    // One row sent and two garbage rows cleared, with one piece and one swap.
    expect(d.of("garbageSent").map(({ units }) => units)).toEqual([6]);
    expect(d.match.stats(0).vs).toBe(150);
  });
});

describe("attack", () => {
  test("APM is the rows sent per minute, and VS Score the rows per 100 pieces", () => {
    const d = new VersusDriver(QUAD, EMPTY_TETRA, PLAIN).drop(0);
    expect(d.of("garbageSent", 0).map(({ units }) => units)).toEqual([24]);
    upTo(d.match, 600);
    // 4 rows in 10 seconds with one piece. The four lines were garbage rows.
    expect(d.match.stats(0)).toMatchObject({ apm: 24, vs: 800 });
    expect(d.match.stats(1)).toMatchObject({ apm: 0, vs: 0 });
  });

  test("cancelled garbage counts for the VS Score and not for APM", () => {
    const d = new VersusDriver(QUAD, EMPTY_TETRA, { ...PLAIN, openerPlacements: 0 }).give(0, 12).drop(0);
    upTo(d.match, 600);
    expect(d.of("garbageCancelled", 0).map(({ units }) => units)).toEqual([12]);
    // 2 rows sent, 2 cancelled and 4 cleared.
    expect(d.match.stats(0)).toMatchObject({ apm: 12, vs: 800 });
  });

  test("garbage that is cleared away counts too, a row for a row", () => {
    // Two garbage rows with a gap for the O, and nothing sent to anybody who is alone.
    const d = tetra(["####..####", "####..####", "....##...."], "OOOO").tap(Button.HardDrop);
    expect(d.match.stats(0).vs).toBe(200);
  });

  test("so do Blob's garbage and Panel's blocks", () => {
    // Two pieces of garbage beside the reds are a third of a row.
    const blob = new BlobDriver("modern", ["##....", "RRR..#"], "RRYGYG").place();
    expect(blob.of("blobsPopped")).toMatchObject([{ garbage: 2 }]);
    expect(blob.match.stats(0).vs).toBeCloseTo(100 / 3);

    const panel = new PanelDriver(["######", "RRGRYG"]).swapAt(2, 0);
    panel.until(() => panel.clears.length > 0);
    expect(panel.match.stats(0).vs).toBe(100);
  });

  test("with no piece yet, the VS Score is 0 whatever else happened", () => {
    const d = new VersusDriver(EMPTY_TETRA, EMPTY_TETRA);
    const saved = d.frames(60).match.save();
    saved.state.round.seats[0]!.tally.sent = 12;
    const { apm, vs } = restoreMatch(saved).stats(0);
    expect([apm, vs]).toEqual([120, 0]);
  });
});

describe("score", () => {
  test("a hard drop is 2 points a row, and a soft drop 1", () => {
    const d = tetra([], "OOOO").frames(1, Button.HardDrop);
    // From the hidden rows, 20 and 21, to the floor.
    expect(d.match.stats(0).score).toBe(40);
    const soft = tetra([], "OOOO").lowerTo(10);
    expect(soft.match.stats(0).score).toBe(10);
  });

  test("an instant soft drop counts every row, and none again on the floor", () => {
    const handling = { ...DEFAULT_HANDLING, sdf: "instant" as const };
    const match = createMatch({ matchType: "versus", seats: [{ board: { gameMode: "tetra", rulePreset: "modern", start: { rows: [], pieces: "OOOO" } }, handling }] }, 1);
    for (let i = 0; i < 5; i++) match.step([Button.SoftDrop]);
    // The rows that a hard drop gives 40 for.
    expect(match.stats(0).score).toBe(20);
  });

  test("Tetra: 300 for a double and 800 for a quad", () => {
    const drop = (d: SoloDriver) => d.of("hardDropped").reduce((sum, { rows }) => sum + rows * 2, 0);
    const double = new SoloDriver(DOUBLE.start, 1, "modern").tap(Button.HardDrop);
    expect(double.match.stats(0).score - drop(double)).toBe(300);
    const quad = new SoloDriver(QUAD.start, 1, "modern").tap(Button.RotateCw).tap(Button.HardDrop);
    expect(quad.match.stats(0).score - drop(quad)).toBe(800);
  });

  test("Blob: the points of GDD 2.2, link by link", () => {
    const d = new BlobDriver("modern", ["B.....", "RR....", "BBB..Y"], "RRYGYGYG");
    d.frames(1, Button.HardDrop).until(() => d.of("blobsPopped").length === 2);
    const rows = d.of("hardDropped")[0]!.rows;
    // 4 blobs at power 1, then 4 more at chain power 8.
    expect(d.match.stats(0).score - rows * 2).toBe(40 + 320);
  });

  test("Panel: 10 a panel, more for a combo, times the chain", () => {
    const three = new PanelDriver(["RRGR.."]).swapAt(2, 0);
    three.until(() => three.clears.length > 0);
    expect(three.match.stats(0).score).toBe(30);
    const four = new PanelDriver(["R.....", "GR....", "RB....", "RY...."]).swapAt(0, 2);
    four.until(() => four.clears.length > 0);
    expect(four.clears).toMatchObject([{ panels: 4 }]);
    expect(four.match.stats(0).score).toBe(60);
  });

  const lastClear = (d: SoloDriver, act: () => unknown) => {
    const before = d.match.stats(0).score;
    const drops = d.of("hardDropped").length;
    act();
    return d.match.stats(0).score - before - d.of("hardDropped").slice(drops).reduce((sum, { rows }) => sum + rows * 2, 0);
  };

  test("Tetra: a second quad in a row is worth half as much again, and 50 for the combo", () => {
    const d = tetra([...Array<string>(8).fill("#####.####"), "....##...."], "IIOO");
    const quad = () => d.tap(Button.RotateCw).tap(Button.HardDrop);
    expect(lastClear(d, quad)).toBe(800);
    d.frames(20);
    expect(lastClear(d, quad)).toBe(1200 + 50);
  });

  test("Tetra: 800 for a T-spin single, 200 for a mini, and 2,000 more for an empty board", () => {
    const slot = ["...#......", "###...####", "####.####."];
    const spin = (turn: number) => {
      const d = tetra(slot, "TOO");
      d.tap(Button.RotateCw).lowerTo(0);
      return lastClear(d, () => d.tap(turn).tap(Button.HardDrop));
    };
    expect(spin(Button.RotateCw)).toBe(800);
    expect(spin(Button.RotateCcw)).toBe(200);
    const d = tetra(["####..####", "####..####"], "OOO");
    expect(lastClear(d, () => d.tap(Button.HardDrop))).toBe(300 + 2000);
  });

  test("Capsule: lines as in Tetra, 100 for a virus, times the link, and 2,000 for the last virus", () => {
    const d = new CapsuleDriver("modern", [".......B", "RRR....."], "RRYY");
    expect(lastClear(d, () => d.tap(Button.HardDrop).until(() => d.of("capsulesCleared").length > 0))).toBe(100 + 300);
    const last = new CapsuleDriver("modern", ["RRR....."], "RRYY");
    expect(lastClear(last, () => last.tap(Button.HardDrop).until(() => last.of("capsulesCleared").length > 0))).toBe(400 + 2000);
  });

  test("Fusion: 10 a tile and the lines of Tetra, times the shared chain", () => {
    const d = createMatch({ matchType: "fusion", seats: [{ board: { gameMode: "fusion", games: ["tetra", "blob"], start: { rows: ["III..III", "III..III"], pieces: "O O O" } } }] }, 1);
    const events = d.step([Button.HardDrop]);
    const { rows } = events.find((event) => event.type === "hardDropped")!;
    expect(upTo(d, 60).stats(0)).toMatchObject({ pace: 1, score: rows * 2 + 160 + 300 });
  });
});

test("the checksum that computers compare doesn't depend on the tally", () => {
  const { match } = tetra([], "OOOO").tap(Button.HardDrop);
  const saved = match.save();
  saved.state.round.seats[0]!.tally.score += 5;
  const other = restoreMatch(saved);
  expect(other.stats(0).score).toBe(match.stats(0).score + 5);
  expect([other.checksum(), other.checksum(0)]).toEqual([match.checksum(), match.checksum(0)]);
});
