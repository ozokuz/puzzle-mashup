// The seconds before a swap on every board, and the boards' way to their new places. They are only drawn.
import { beforeEach, describe, expect, test, vi } from "vitest";
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { EffectTimeline } from "../../src/app/render/boardEffects";
import { placeBoards, type BoardPlace } from "../../src/app/render/boardLayout";
import { BoardRenderer } from "../../src/app/render/boardRenderer";
import { SWAP_MOTION_FRAMES, swapMotion } from "../../src/app/render/swapMotion";
import type { Notice } from "../../src/app/ui/notices";
import type { BoardView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";
import { game, SwapDriver } from "../support/swap";

interface Text { text: string; x: number; y: number; size: number; strength: number }
const { drawn } = vi.hoisted(() => ({ drawn: { texts: [] as Text[], scaled: [] as [number, number, number][], rects: [] as unknown[][] } }));
vi.mock("../../src/app/render/spriteBatch", () => ({
  SpriteBatch: class {
    begin() {}
    end() {}
    picture() {}
    rect(...rect: unknown[]) {
      drawn.rects.push(rect);
    }
    scaled(x: number, y: number, scale: number, draw: () => void) {
      drawn.scaled.push([x, y, scale]);
      draw();
    }
    text(text: string, x: number, y: number, size: number, color: number[]) {
      drawn.texts.push({ text, x, y, size, strength: color[3]! });
    }
  },
}));

const [WIDTH, HEIGHT] = [1280, 800];
const GAMES = [game("tetra"), game("blob"), game("capsule"), game("panel")];
const INTERVAL = 600;
const renderer = new BoardRenderer({} as HTMLCanvasElement, drawnAssets);
beforeEach(() => vi.stubGlobal("window", { devicePixelRatio: 1, innerWidth: WIDTH, innerHeight: HEIGHT }));

const placesOf = (views: readonly BoardView[], here = 1): BoardPlace[] =>
  placeBoards({ width: WIDTH, height: HEIGHT, boards: views.map((view) => ({ ...view, others: view.swap!.others })), local: Array.from({ length: here }, (_, i) => i), captions: true });
function draw(views: readonly BoardView[], { isReduced = false, progress = 1, notice = null as Notice | null, here = 1 } = {}): BoardPlace[] {
  drawn.texts.length = drawn.scaled.length = drawn.rects.length = 0;
  const places = placesOf(views, here);
  renderer.draw({ views, notices: views.map(() => notice), places, swapProgress: () => progress }, isReduced);
  return places;
}
const countdowns = () => drawn.texts.filter(({ text }) => /^\d$/.test(text));

describe("the countdown", () => {
  const views = new SwapDriver([GAMES, GAMES]).frames(1).match.views();
  const at = (framesLeft: number) => views.map((view) => ({ ...view, streaks: [], swap: { ...view.swap!, framesLeft } }));

  test("shows 5 to 1 for a second each, on the frames before a swap and on no others, in the middle of both players' boards", () => {
    for (let framesLeft = INTERVAL; framesLeft >= 0; framesLeft--) {
      const places = draw(at(framesLeft));
      const seconds = framesLeft > 300 || framesLeft === 0 ? [] : Array(2).fill(String(Math.ceil(framesLeft / 60)));
      expect(countdowns().map(({ text }) => text), `${framesLeft} frames left`).toEqual(seconds);
      countdowns().forEach(({ x, y, size }, seat) => {
        const { width, height, visibleHeight } = views[seat]!;
        const place = places[seat]!;
        expect(x).toBeCloseTo(place.x + (width * place.cell) / 2);
        expect(y + size / 2).toBeCloseTo(place.y + (height - visibleHeight / 2) * place.cell);
      });
    }
  });

  test("pops in like a notice, and keeps its size in Reduced", () => {
    const sizes = (isReduced: boolean) => Array.from({ length: 60 }, (_, age) => (draw(at(300 - age), { isReduced }), countdowns()[0]!.size));
    const full = sizes(false);
    const [normal] = full.slice(-1);
    expect(full[0]).toBeCloseTo(normal! / 2);
    expect(Math.max(...full)).toBeCloseTo(normal! * 1.18);
    expect(new Set(sizes(true))).toEqual(new Set([normal]));
  });

  test("keeps clear of a notice, however long, at every size", () => {
    for (const lines of [["Single"], ["T-spin Double", "Back-to-back", "Combo 12", "Perfect clear"]]) {
      for (const here of [1, 2]) {
        const places = draw(at(270), { notice: { lines, strength: 1 }, here });
        const last = drawn.texts.filter(({ text }) => text === lines.at(-1));
        countdowns().forEach(({ y, size }, seat) => {
          expect(y).toBeGreaterThanOrEqual(last[seat]!.y + last[seat]!.size);
          expect(y + size).toBeLessThan(places[seat]!.y + views[seat]!.height * places[seat]!.cell);
        });
      }
    }
  });

  test("isn't on the board of a player who is out", () => {
    draw(at(200).map((view, seat) => ({ ...view, alive: seat === 1 })));
    expect(countdowns()).toHaveLength(1);
  });
});

describe("the boards' way at a swap", () => {
  const main = { middle: 200, floor: 700, height: 600 };
  const places = [0, 1, 2].map((i) => ({ middle: 450 + i * 60, floor: 700, height: 100 }));

  test("begins where each board stood, goes most of the way early, and ends in the new places", () => {
    expect(swapMotion(0, main, places)).toEqual({ active: places[0], others: [places[1], places[2], main] });
    expect(swapMotion(1, main, places)).toEqual({ active: main, others: places });
    const third = swapMotion(1 / 3, main, places);
    expect(third.active.height).toBeGreaterThan(100 + 500 * 0.7);
    expect(third.others[2]!.height).toBeLessThan(600 - 500 * 0.7);
    expect(third.others[0]!.middle).toBeGreaterThan(450);
    expect(third.others[0]!.middle).toBeLessThan(510);
  });

  test("the timeline starts it on the frame of the swap, and only for whoever swaps", () => {
    const timeline = new EffectTimeline();
    const events = (...seats: number[]) => seats.map((seat): MatchEvent => ({ type: "swapped", seat, board: 1 }));
    expect(timeline.swapProgress(100, 0)).toBe(1);
    timeline.add(events(0, 1), 100);
    const way = Array.from({ length: SWAP_MOTION_FRAMES }, (_, age) => timeline.swapProgress(100 + age, 0));
    expect(way[0]).toBeCloseTo(1 / SWAP_MOTION_FRAMES);
    expect(way).toEqual([...way].sort((a, b) => a - b));
    expect(way.indexOf(1)).toBe(SWAP_MOTION_FRAMES - 1);
    expect(timeline.swapProgress(104, 2)).toBe(1);
    // Who goes out sees at once how it ended, and so does everyone at the end of the round.
    timeline.add([{ type: "toppedOut", seat: 0 }], 104);
    expect([0, 1].map((seat) => timeline.swapProgress(104, seat) < 1)).toEqual([false, true]);
    timeline.add([{ type: "roundOver", winners: [1], finish: [[1], [0]] }], 105);
    expect(timeline.swapProgress(105, 1)).toBe(1);
  });

  const swapped = () => {
    const driver = new SwapDriver([GAMES, GAMES], INTERVAL).toSwap();
    const before = driver.events.length;
    driver.frames(1);
    return { driver, events: driver.events.slice(before) };
  };

  test("the new board and the one that was left are drawn on their way, the new one last", () => {
    const { driver, events } = swapped();
    const timeline = new EffectTimeline();
    timeline.add(events, driver.match.roundFrame);
    const views = driver.match.views();
    expect(events.filter(({ type }) => type === "swapped")).toHaveLength(2);
    const progress = timeline.swapProgress(driver.match.roundFrame, 0);
    const [place] = draw([views[0]!], { progress });
    expect(drawn.scaled).toHaveLength(2);
    const [left, active] = drawn.scaled as [[number, number, number], [number, number, number]];
    // The one that was left is still nearly as large as it was, and the new one is small.
    expect(left[2]).toBeGreaterThan(0.75);
    expect(active[2]).toBeLessThan(0.5);
    expect(active[0]).toBeGreaterThan(place!.x + views[0]!.width * place!.cell);
    draw([views[0]!], { progress: 0.999 });
    expect(drawn.scaled[1]![2]).toBeCloseTo(1);
    draw([views[0]!]);
    expect(drawn.scaled).toEqual([]);
  });

  test("nothing moves in Reduced, or where a player's other boards don't show", () => {
    const views = swapped().driver.match.views();
    draw(views, { progress: 0.2, isReduced: true });
    expect(drawn.scaled).toEqual([]);
    // The new board only fades in: a cover in the color of the ground gets weaker.
    const covers = (progress: number) => {
      const [place] = draw([views[0]!], { progress, isReduced: true });
      const { width, height } = views[0]!;
      return (drawn.rects as [number, number, number, number, number[]][])
        .filter(([x, y, w, h]) => x === place!.x && y === place!.y && w === width * place!.cell && h === height * place!.cell).map(([, , , , color]) => color[3]!);
    };
    expect(covers(0.1)).toHaveLength(1);
    expect(covers(0.1)[0]).toBeGreaterThan(covers(0.3)[0]!);
    expect(covers(0.1)[0]).toBeLessThan(0.6);
    expect(covers(0.6)).toEqual([0]);
    expect(covers(1)).toEqual([]);
    draw(views.map((view) => ({ ...view, swap: { ...view.swap!, others: [] } })), { progress: 0.2 });
    expect(drawn.scaled).toEqual([]);
  });

  test("drawing all of it changes no round", () => {
    const [plain, watched] = [new SwapDriver([GAMES, GAMES], INTERVAL), new SwapDriver([GAMES, GAMES], INTERVAL)];
    const timeline = new EffectTimeline();
    for (let i = 0; i < 1500; i++) {
      plain.frames(1);
      const known = watched.events.length;
      watched.frames(1);
      const { match } = watched;
      timeline.add(watched.events.slice(known), match.roundFrame);
      if (i % 7 === 0 || match.roundFrame % INTERVAL < 20) draw(match.views(), { progress: timeline.swapProgress(match.roundFrame, 0) });
    }
    expect(watched.match.checksum()).toBe(plain.match.checksum());
  });
});
