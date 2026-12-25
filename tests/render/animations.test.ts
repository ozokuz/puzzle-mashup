// The animations of #106 at exact frames of prepared boards. animationsInPlay.test.ts has them in whole rounds.
import { describe, expect, test } from "vitest";
import { EffectTimeline, type EffectOptions } from "../../src/app/render/boardEffects";
import type { MatchEvent } from "../../src/core/events";
import { Animated, FULL, fusionBoard, fusionSwap, modernBoard, panelAtBottom, REDUCED } from "../support/animated";
import { Button } from "../support/drive";

describe("Tetra", () => {
  const clear = () => new Animated(modernBoard("tetra", ["J.........", "LLL....LLL"], "IO")).frames(1, Button.HardDrop);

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

  test("a hard drop leaves a trail and a line, and nudges only boards of players here", () => {
    const d = new Animated(modernBoard("tetra", [], "OI")).frames(1, Button.HardDrop);
    expect(d.effects().drop).toMatchObject({ columns: [{ x: 4, top: 2 }, { x: 5, top: 2 }], bottom: 0, trail: 1, line: 1 });
    expect(d.effects().shake).toBeCloseTo(1 / 20);
    expect(d.effects({ ...FULL, isHere: false })).toMatchObject({ shake: 0, drop: { trail: 1 } });
    expect(d.effects(REDUCED)).toMatchObject({ shake: 0, drop: null });
    const nudges = Array.from({ length: 6 }, () => d.frames(1).effects().shake);
    expect(nudges).toEqual([...nudges].sort((a, b) => b - a));
    expect(nudges[5]).toBe(0);
    d.frames(4);
    expect(d.effects().drop).toBeNull();
  });

  test("only Tetra pieces leave a trail and a line, in Fusion too, and every piece nudges the board", () => {
    const drops = [
      new Animated(modernBoard("blob", [], "RGBY")),
      new Animated(modernBoard("capsule", [], "RYRY")).frames(1),
      new Animated(fusionBoard([], "uv O O O")),
      new Animated(fusionBoard([], "O uv O O")),
    ].map((d) => d.frames(1, Button.HardDrop).effects());
    expect(drops.map(({ drop }) => drop !== null)).toEqual([false, false, false, true]);
    for (const { shake } of drops) expect(shake).toBeCloseTo(1 / 20);
  });

  test("garbage that lands with the piece takes the trail up with the stack", () => {
    const d = new Animated(modernBoard("tetra", [], "OI")).frames(1, 0, 12).frames(1, Button.HardDrop);
    expect(d.view.cells.slice(0, 20).filter((tile) => tile !== 0)).toHaveLength(18);
    expect(d.effects().drop).toMatchObject({ bottom: 2, columns: [{ x: 4, top: 4 }, { x: 5, top: 4 }] });
  });
});

describe("Blob", () => {
  test("a loose half falls one row per frame, springs within its cell, and then grows together with its neighbor", () => {
    // The satellite lies over a gap of 3 rows beside the pivot.
    const d = new Animated(modernBoard("blob", ["..G...", "..B...", "..R..."], "BGRG")).tap(Button.RotateCw).frames(1, Button.HardDrop);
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
    const d = new Animated(modernBoard("blob", ["R....."], "RGBY")).tap(Button.Left).frames(1, Button.HardDrop);
    const grown = Array.from({ length: 10 }, () => {
      const joined = d.look(1, 0)!.joined;
      d.frames(1);
      return joined;
    });
    expect(grown.slice(0, 3)).toEqual([0, 0, 0]);
    expect(grown[5]).toBeCloseTo(3 / 7);
    expect(grown[9]).toBe(1);
  });

  const pop = () => new Animated(modernBoard("blob", ["RRR..."], "RGBY")).tap(Button.Right).frames(1, Button.HardDrop);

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
    const d = new Animated(modernBoard("capsule", ["bbb.....", "RRR....."], "RYRY")).frames(1);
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
    const d = new Animated(modernBoard("capsule", [], "RYRY")).frames(1, 0, 2).frames(1, Button.HardDrop).until("garbageLanded");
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
  test("swapped panels slide past each other and are in place on the third frame", () => {
    const d = panelAtBottom(["RG....", "GR...."]);
    d.frames(1, Button.Swap);
    const slides = Array.from({ length: 4 }, () => {
      const [left, right] = [d.look(0, 0)?.across ?? 0, d.look(1, 0)?.across ?? 0];
      expect(left).toBeCloseTo(-right);
      d.frames(1);
      return left;
    });
    expect(slides).toEqual([4 / 9, 1 / 9, 0, 0].map((left) => expect.closeTo(left)));
  });

  test("a clear flashes once, then its panels pop one by one, and all are gone 13 frames before the clear is over", () => {
    const d = panelAtBottom(["R.....", "R.....", "GRB..."]);
    d.frames(1, Button.Swap).until("panelsCleared");
    const popped: number[][] = [[], [], []];
    const white: number[] = [];
    let goneAt = 0;
    for (let i = 0; i < 42; i++, d.frames(1)) {
      white.push(d.look(0, 0)!.white);
      if (d.look(0, 0)!.width > 0) goneAt = i + 1;
      [2, 1, 0].forEach((y, place) => {
        if (d.look(0, y)!.width < 1) popped[place]!.push(i);
      });
    }
    expect(popped.map((frames) => frames[0])).toEqual([17, 21, 25]);
    expect(goneAt).toBe(29);
    [0.9, 0.7875, 0.675].forEach((expected, i) => expect(white[i]).toBeCloseTo(expected));
    expect(d.view.clearing).toEqual([]);
  });
});

describe("Fusion", () => {
  test("a swap slides for 2 frames, and what has no support falls after that", () => {
    const d = fusionSwap();
    expect(d.events.at(-1)).toMatchObject({ type: "tilesSettled", frames: 0, fell: [{ x: 1, y: 0, from: 1 }] });
    const way = Array.from({ length: 5 }, () => {
      const look = d.look(1, 0)!;
      d.frames(1, Button.FreezePiece);
      return [look.across, look.up];
    });
    expect(way).toEqual([[-4 / 9, 1], [-1 / 9, 1], [-0, 1], [0, 0], [0, 0]].map(([across, up]) => [expect.closeTo(across!), up]));
  });

  test("another swap while something is about to clear goes on with its flashes", () => {
    const swap = Button.FreezePiece;
    const play = (options: EffectOptions) => {
      // A swap in the lower left corner makes three hearts in a column. Another one further right changes nothing.
      const d = new Animated(fusionBoard(["1.......", "1.......", "21....34"], "O O O O O")).frames(1);
      const to = (x: number) => {
        for (let i = 0; i < 30 && (d.view.cursor?.y !== 0 || d.view.cursor.x !== x); i++) {
          const { cursor } = d.view;
          const move = !cursor ? 0 : cursor.x > x ? Button.Left : cursor.x < x ? Button.Right : Button.SoftDrop;
          d.frames(1, swap | move).frames(1, swap);
        }
      };
      to(0);
      d.frames(1, swap | Button.Swap);
      expect(d.view.clearing).toHaveLength(3);
      const white = [d.look(0, 0, options)!.white];
      const watch = (buttons: number) => {
        d.frames(1, buttons);
        const look = d.look(0, 0, options);
        if (look?.clears) white.push(look.white);
      };
      for (let x = 0; x < 5; x++) [swap | Button.Right, swap].forEach(watch);
      watch(swap | Button.Swap);
      expect(d.events.filter(({ type }) => type === "panelsSwapped")).toHaveLength(2);
      while (d.view.clearing.length > 0) watch(swap);
      return white;
    };
    const reduced = play(REDUCED);
    expect(reduced.length).toBeGreaterThan(25);
    expect(reduced).toEqual([...reduced].sort((a, b) => a - b));
    const full = play(FULL);
    expect(full.filter((white, i) => white > 0 && !full[i - 1])).toHaveLength(2);
  });

  test("what falls while a Tetra piece sinks is seen falling", () => {
    // The capsule's left half lies over a gap of three rows, and the O crushes the right one.
    const d = new Animated(fusionBoard(["...b....", "...g....", "...b...."], "uv O O O")).tap(Button.Left).frames(1, Button.HardDrop).frames(40);
    let fell = false;
    for (let i = 0; i < 400 && !fell; i++) {
      const [event] = d.step([Button.SoftDrop]).filter((own) => own.type === "tilesSettled" && own.fell.some(({ x, y, from }) => x === 2 && from - y > 1));
      fell = event !== undefined;
    }
    expect(fell).toBe(true);
    expect(d.look(2, 0)!.up).toBe(3);
    d.frames(1);
    expect(d.look(2, 0)!.up).toBe(2);
  });

  test("a hard drop's trail ends where a Tetra piece has sunk to", () => {
    const d = new Animated(fusionBoard(["...rr...", "...gg..."], "O O O O O")).frames(1, Button.HardDrop);
    const { drop, crushed } = d.effects();
    expect(crushed).toHaveLength(4);
    expect(drop).toMatchObject({ bottom: 0, columns: [{ x: 3, top: 2 }, { x: 4, top: 2 }] });
  });
});

test("nothing is animated any more once a player or the round is out", () => {
  const timeline = new EffectTimeline();
  const { view } = new Animated(modernBoard("tetra", [], "OI"));
  const drop = (seat: number): MatchEvent => ({ type: "hardDropped", rows: 3, cells: [{ x: 0, y: 0, tile: 1 }], seat });
  timeline.add([drop(0), drop(1), { type: "toppedOut", seat: 0 }], 10);
  expect([0, 1].map((seat) => timeline.at(10, seat, 0, view, FULL).drop !== null)).toEqual([false, true]);
  timeline.add([{ type: "roundOver", winners: [1], finish: [[1], [0]] }], 11);
  expect(timeline.at(11, 1, 0, view, FULL).drop).toBeNull();
});
