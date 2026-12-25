// The animations of #106 at exact frames of prepared boards. animationsInPlay.test.ts has them in whole rounds.
import { describe, expect, test } from "vitest";
import { EffectTimeline } from "../../src/app/render/boardEffects";
import type { BoardSetup } from "../../src/core/board";
import type { MatchEvent } from "../../src/core/events";
import type { GameMode } from "../../src/core/gameModes";
import { ALL_GAMES, Animated, FULL, REDUCED } from "../support/animated";
import { Button } from "../support/drive";

const board = (gameMode: GameMode, rows: string[], pieces: string): BoardSetup => ({ gameMode, rulePreset: "modern", start: { rows, pieces } });
const fusion = (rows: string[], pieces: string, games: GameMode[] = ALL_GAMES): BoardSetup => ({ gameMode: "fusion", games, start: { rows, pieces } });

describe("Tetra", () => {
  const clear = () => new Animated(board("tetra", ["J.........", "LLL....LLL"], "IO")).frames(1, Button.HardDrop);

  test("full rows are white for 16 frames, then what is above drops in the last 4", () => {
    const d = clear();
    expect(d.look(0, 0)).toMatchObject({ white: 0.35, alpha: 1, up: 0 });
    d.frames(6);
    expect(d.look(5, 0)!.white).toBeCloseTo(0.95);
    expect(d.look(0, 1)).toBeUndefined();
    d.frames(10);
    expect(d.look(5, 0)!.alpha).toBe(0);
    const heights = Array.from({ length: 4 }, () => {
      const up = d.look(0, 1)!.up;
      d.frames(1);
      return up;
    });
    expect(heights).toEqual([-0, -0.25, -0.5, -0.75]);
    // The rules have moved it now.
    expect(d.view.cells[0]).not.toBe(0);
    expect(d.effects().looks.size).toBe(0);
  });

  test("a hard drop leaves a trail and a line, and shakes only boards of players here", () => {
    const d = new Animated(board("tetra", [], "OI")).frames(1, Button.HardDrop);
    expect(d.effects().drop).toMatchObject({ columns: [{ x: 4, top: 2 }, { x: 5, top: 2 }], bottom: 0, trail: 1, line: 1 });
    expect(d.effects().shake.y).toBeCloseTo(1 / 6);
    expect(d.effects({ ...FULL, isHere: false })).toMatchObject({ shake: { x: 0, y: 0 }, drop: { trail: 1 } });
    expect(d.effects(REDUCED)).toMatchObject({ shake: { x: 0, y: 0 }, drop: null });
    d.frames(12);
    expect(d.effects()).toMatchObject({ shake: { x: 0, y: 0 }, drop: null });
  });

  test("garbage that lands with the piece takes the trail up with the stack", () => {
    const d = new Animated(board("tetra", [], "OI")).frames(1, 0, 12).frames(1, Button.HardDrop);
    expect(d.view.cells.slice(0, 20).filter((tile) => tile !== 0)).toHaveLength(18);
    expect(d.effects().drop).toMatchObject({ bottom: 2, columns: [{ x: 4, top: 4 }, { x: 5, top: 4 }] });
  });
});

describe("Blob", () => {
  test("a loose half falls one row per frame, springs within its cell, and then grows together with its neighbor", () => {
    // The satellite lies over a gap of 3 rows beside the pivot.
    const d = new Animated(board("blob", ["..G...", "..B...", "..R..."], "BGRG")).tap(Button.RotateCw).frames(1, Button.HardDrop);
    const satellite = d.view.falling.length === 0 && d.events.findLast((event) => event.type === "tilesSettled")!.fell.find(({ y, from }) => from > y)!;
    expect(satellite).toMatchObject({ x: 3, y: 0, from: 3 });
    const heights = Array.from({ length: 4 }, () => {
      const { up } = d.look(3, 0)!;
      d.frames(1);
      return up;
    });
    expect(heights).toEqual([3, 2, 1, 0]);
    for (let i = 0; i < 12; i++, d.frames(1)) {
      const { width, height, up } = d.look(3, 0)!;
      expect(up).toBe(0);
      expect(width).toBeLessThanOrEqual(1);
      expect(height).toBeLessThanOrEqual(1);
    }
  });

  test("bridges to equal neighbors grow after the landing", () => {
    const d = new Animated(board("blob", ["R....."], "RGBY")).tap(Button.Left).frames(1, Button.HardDrop);
    const grown = Array.from({ length: 10 }, () => {
      const joined = d.look(1, 0)!.joined;
      d.frames(1);
      return joined;
    });
    expect(grown.slice(0, 3)).toEqual([0, 0, 0]);
    expect(grown[5]).toBeCloseTo(3 / 7);
    expect(grown[9]).toBe(1);
  });

  const pop = () => new Animated(board("blob", ["RRR..."], "RGBY")).tap(Button.Right).frames(1, Button.HardDrop);

  test("what pops flashes 5 times within the 42 frames, and shrinks away afterwards", () => {
    const d = pop();
    const bright: boolean[] = [];
    for (let i = 0; i < 42; i++, d.frames(1)) bright.push(d.look(0, 0)!.white > 0.5);
    expect(bright.filter((isBright, i) => isBright && !bright[i - 1])).toHaveLength(5);
    const sizes = Array.from({ length: 8 }, () => {
      const { gone } = d.effects();
      d.frames(1);
      return gone.length === 0 ? 0 : gone[0]!.size;
    });
    expect(d.events.some((event) => event.type === "blobsPopped")).toBe(true);
    expect(sizes[0]).toBe(1);
    expect(sizes[3]).toBeCloseTo(4 / 7);
    expect(sizes[7]).toBe(0);
  });
});

describe("Capsule", () => {
  test("after a clear, loose halves hover for 9 frames and then fall one row per frame", () => {
    const d = new Animated(board("capsule", ["bbb.....", "RRR....."], "RYRY")).frames(1);
    d.tap(Button.HardDrop).until("capsulesCleared");
    const settled = d.events.findLast((event) => event.type === "tilesSettled")!;
    expect(settled.gone).toHaveLength(4);
    const [half] = settled.fell;
    const heights = Array.from({ length: 12 }, () => {
      const up = d.look(half!.x, half!.y)?.up ?? 0;
      d.frames(1);
      return up;
    });
    const rows = half!.from - half!.y;
    expect(heights.slice(0, 10)).toEqual(Array(10).fill(rows));
    expect(heights[10]).toBe(rows - 1);
  });

  test("garbage falls in from above at once", () => {
    const d = new Animated(board("capsule", [], "RYRY")).frames(1, 0, 2).frames(1, Button.HardDrop).until("garbageLanded");
    const garbage = d.events.findLast((event) => event.type === "tilesSettled")!.fell[0]!;
    expect(garbage.from).toBe(d.view.height);
    const heights = Array.from({ length: 18 }, () => {
      const up = d.look(garbage.x, garbage.y)?.up ?? 0;
      d.frames(1);
      return up;
    });
    heights.slice(1).forEach((up, i) => expect(heights[i]! - up).toBeCloseTo(1));
    expect(d.view.falling.length).toBeGreaterThan(0);
  });
});

describe("Panel", () => {
  test("swapped panels slide past each other in 4 frames", () => {
    const d = new Animated(board("panel", ["RG....", "GR...."], "RGBYRG".repeat(8))).tap(Button.Left, Button.Left);
    for (let i = 0; i < 8 && d.view.cursor!.y !== 0; i++) d.tap(Button.SoftDrop);
    d.frames(1, Button.Swap);
    const slides = Array.from({ length: 4 }, () => {
      const [left, right] = [d.look(0, 0)?.across ?? 0, d.look(1, 0)?.across ?? 0];
      expect(left).toBeCloseTo(-right);
      d.frames(1);
      return left;
    });
    expect(slides).toEqual([0.75, 0.5, 0.25, 0]);
  });

  test("a clear flashes once, then its panels pop one by one, the last at the end of the clear", () => {
    const d = new Animated(board("panel", ["R.....", "R.....", "GRB..."], "RGBYRG".repeat(8))).tap(Button.Left, Button.Left);
    for (let i = 0; i < 8 && d.view.cursor!.y !== 0; i++) d.tap(Button.SoftDrop);
    d.frames(1, Button.Swap).until("panelsCleared");
    const popped: number[][] = [[], [], []];
    const white: number[] = [];
    for (let i = 0; i < 42; i++, d.frames(1)) {
      white.push(d.look(0, 0)!.white);
      [2, 1, 0].forEach((y, place) => {
        if (d.look(0, y)!.width < 1) popped[place]!.push(i);
      });
    }
    expect(popped.map((frames) => frames[0])).toEqual([21, 29, 37]);
    [0.9, 0.81, 0.72].forEach((expected, i) => expect(white[i]).toBeCloseTo(expected));
    expect(d.view.clearing).toEqual([]);
  });
});

describe("Fusion", () => {
  test("a swap slides for 4 frames, and what has no support falls after that", () => {
    const d = new Animated(fusion(["1.......", "I......."], "O O O O O")).frames(1);
    const swap = Button.FreezePiece;
    for (let i = 0; i < 20 && (d.view.cursor?.x ?? 9) !== 0; i++) d.frames(1, swap | Button.Left).frames(1, swap);
    d.frames(1, swap | Button.Swap);
    expect(d.events.at(-1)).toMatchObject({ type: "tilesSettled", frames: 0, fell: [{ x: 1, y: 0, from: 1 }] });
    const way = Array.from({ length: 5 }, () => {
      const look = d.look(1, 0)!;
      d.frames(1, swap);
      return [look.across, look.up];
    });
    expect(way).toEqual([[-0.75, 1], [-0.5, 1], [-0.25, 1], [-0, 1], [0, 0]].map(([across, up]) => [expect.closeTo(across!), up]));
  });

  test("a hard drop's trail ends where a Tetra piece has sunk to", () => {
    const d = new Animated(fusion(["...rr...", "...gg..."], "O O O O O")).frames(1, Button.HardDrop);
    const { drop, crushed } = d.effects();
    expect(crushed).toHaveLength(4);
    expect(drop).toMatchObject({ bottom: 0, columns: [{ x: 3, top: 2 }, { x: 4, top: 2 }] });
  });
});

test("nothing is animated any more once a player or the round is out", () => {
  const timeline = new EffectTimeline();
  const { view } = new Animated(board("tetra", [], "OI"));
  const drop = (seat: number): MatchEvent => ({ type: "hardDropped", rows: 3, cells: [{ x: 0, y: 0, tile: 1 }], seat });
  timeline.add([drop(0), drop(1), { type: "toppedOut", seat: 0 }], 10);
  expect([0, 1].map((seat) => timeline.at(10, seat, 0, view, FULL).drop !== null)).toEqual([false, true]);
  timeline.add([{ type: "roundOver", winners: [1], finish: [[1], [0]] }], 11);
  expect(timeline.at(11, 1, 0, view, FULL).drop).toBeNull();
});
