// GDD 8: on the canvas, everything on a board looks the same in every theme, and text is large enough to read.
import { expect, test, vi } from "vitest";
import type { AssetSet } from "../../src/app/assets/assets";
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { withTheme } from "../../src/app/assets/themedAssets";
import { placeBoards, swapClock } from "../../src/app/render/boardLayout";
import { BoardRenderer } from "../../src/app/render/boardRenderer";
import { THEMES } from "../../src/app/shared/themes";
import { interfaceScale } from "../../src/app/ui/scale";
import type { BoardView } from "../../src/core/boardView";
import { createMatch } from "../../src/core/match";

type Rect = [x: number, y: number, width: number, height: number, color: unknown];
const { drawn } = vi.hoisted(() => ({ drawn: { rects: [] as unknown[][], texts: [] as unknown[][], ground: [] as unknown[] } }));
vi.mock("../../src/app/render/spriteBatch", () => ({
  SpriteBatch: class {
    begin(color: unknown) {
      drawn.ground.push(color);
    }
    end() {}
    picture() {}
    rect(...rect: unknown[]) {
      drawn.rects.push(rect);
    }
    text(...text: unknown[]) {
      drawn.texts.push(text);
    }
  },
}));

const modern = (gameMode: "tetra" | "blob" | "panel") => ({ gameMode, rulePreset: "modern" }) as const;

function drawMatch(views: readonly BoardView[], assets: AssetSet, [width, height]: readonly [number, number], here = 1) {
  drawn.rects.length = drawn.texts.length = drawn.ground.length = 0;
  vi.stubGlobal("window", { devicePixelRatio: 1, innerWidth: width, innerHeight: height });
  const boards = views.map(({ width, height, visibleHeight, swap }) => ({ width, height, visibleHeight, ...(swap && { others: swap.others }) }));
  const places = placeBoards({ width, height, boards, local: Array.from({ length: here }, (_, i) => i), captions: true, scale: interfaceScale(width, height) });
  const box = swapClock({ width, boards, scale: interfaceScale(width, height) });
  new BoardRenderer({} as HTMLCanvasElement, assets).draw({ views, notices: views.map(() => ({ lines: ["TRIPLE"], strength: 1 })), places, clock: box && { box, ...views[0]!.swap! } });
  return places;
}

const versus = (seats: number) => createMatch({ matchType: "versus", seats: Array.from({ length: seats }, () => ({ board: modern("tetra") })) }, 7).views();
const swapped = () =>
  createMatch({ matchType: "swap", swapFrames: 1200, seats: Array.from({ length: 2 }, () => ({ board: modern("tetra"), otherBoards: [modern("blob"), modern("panel")] })) }, 7).views();

test("boards look alike in every theme, also when their player is out or on another board, and what is around them doesn't", () => {
  const scenes = [versus(2).map((view, seat) => ({ ...view, alive: seat === 0 })), swapped()];
  for (const views of scenes) {
    const onBoards = THEMES.map((theme) => {
      const places = drawMatch(views, withTheme(drawnAssets, theme), [1280, 800]);
      const areas = places.flatMap((place, seat) => [
        { ...place, view: views[seat]! },
        ...place.others.map((other, i) => ({ ...other, view: views[seat]!.swap!.others[i]! })),
      ]);
      const isOnBoard = ([x, y]: Rect) => areas.some((area) => x >= area.x && x < area.x + area.view.width * area.cell && y >= area.y && y < area.y + area.view.height * area.cell);
      return (drawn.rects as Rect[]).filter(isOnBoard);
    });
    expect(onBoards[0]!.length).toBeGreaterThan(5);
    for (const other of onBoards) expect(other).toEqual(onBoards[0]);
  }
  const grounds = THEMES.map((theme) => {
    drawMatch(scenes[0]!, withTheme(drawnAssets, theme), [1280, 800]);
    return String(drawn.ground[0]);
  });
  expect(new Set(grounds).size).toBe(THEMES.length);
});

test.each([[1920, 1080], [1280, 800], [960, 600]] as const)("at %i × %i, no text on the canvas is asked for under 13 pixels", (...size) => {
  for (const [views, here] of [[versus(2), 1], [versus(8), 1], [versus(8), 8], [versus(99).map((view, seat) => ({ ...view, alive: seat < 9 })), 1], [swapped(), 1]] as const) {
    drawMatch(views, drawnAssets, size, here);
    expect(drawn.texts.length).toBeGreaterThan(0);
    for (const [text, , , pixels] of drawn.texts as [string, number, number, number][]) expect(pixels, `${text}, ${views.length} players`).toBeGreaterThanOrEqual(13);
  }
});

test.each([[1920, 1080], [1280, 800], [960, 600]] as const)("at %i × %i, Swap has one clock, at the top center, with its bar under its text", (...size) => {
  const [width] = size;
  for (const [players, here] of [[2, 2], [4, 4], [8, 1], [99, 0]] as const) {
    const seat = () => ({ board: modern("tetra"), otherBoards: [modern("blob"), modern("panel")] });
    const views = createMatch({ matchType: "swap", swapFrames: 1200, seats: Array.from({ length: players }, seat) }, 7).views();
    drawMatch(views, drawnAssets, size, here);
    const clocks = (drawn.texts as [string, number, number, number][]).filter(([text]) => text.includes("SWAP IN"));
    expect(clocks).toHaveLength(1);
    const [text, middle, top, pixels] = clocks[0]!;
    expect([text, middle]).toEqual(["SWAP IN 20", width / 2]);
    expect(top).toBeGreaterThanOrEqual(0);
    const bars = (drawn.rects as Rect[]).slice(-2);
    // A line stands on its top plus its size.
    for (const [x, y, , height] of bars) {
      expect(y).toBeGreaterThanOrEqual(top + pixels);
      expect(x).toBeLessThan(width / 2);
      expect(y + height).toBeLessThan(46 * interfaceScale(...size));
    }
  }
});
