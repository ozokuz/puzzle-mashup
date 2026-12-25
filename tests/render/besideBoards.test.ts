// GDD 7: hold, streaks and meters at the left of a board, next pieces at the right, and the round's numbers below them all fit, whatever is active.
import { expect, test, vi } from "vitest";
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { placeBoards } from "../../src/app/render/boardLayout";
import { BoardRenderer } from "../../src/app/render/boardRenderer";
import type { BoardSetup } from "../../src/core/board";
import type { BoardView, Streak } from "../../src/core/boardView";
import { createMatch } from "../../src/core/match";

const { drawn } = vi.hoisted(() => ({ drawn: { rects: [] as number[][], pictures: [] as number[][], texts: [] as [string, number, number, number][] } }));
vi.mock("../../src/app/render/spriteBatch", () => ({
  SpriteBatch: class {
    begin() {}
    end() {}
    picture(_: string, __: unknown, ___: unknown, ...box: number[]) {
      drawn.pictures.push(box.slice(0, 4));
    }
    rect(...box: number[]) {
      drawn.rects.push(box.slice(0, 4));
    }
    text(text: string, x: number, y: number, size: number) {
      drawn.texts.push([text, x, y, size]);
    }
  },
}));

const STREAKS: Streak[] = [{ kind: "backToBack", length: 12 }, { kind: "combo", length: 14 }];
const GAMES = {
  tetra: { gameMode: "tetra", rulePreset: "modern" }, blob: { gameMode: "blob", rulePreset: "modern" }, capsule: { gameMode: "capsule", rulePreset: "modern" },
  panel: { gameMode: "panel", rulePreset: "modern" }, fusion: { gameMode: "fusion", games: ["tetra", "blob", "capsule", "panel"] },
} satisfies Record<string, BoardSetup>;

/** The start of a round with everything active that this game can have at once. */
function busiest(game: keyof typeof GAMES): BoardView {
  const seats = [{ board: GAMES[game] }, { board: structuredClone(GAMES[game]) }];
  const view = createMatch({ matchType: game === "fusion" ? "fusion" : "versus", seats }, 7).view(0);
  const extra = {
    tetra: { streaks: STREAKS }, blob: { streaks: [{ kind: "chain" as const, length: 12 }] }, capsule: { streaks: [{ kind: "chain" as const, length: 12 }] }, panel: { streaks: [{ kind: "chain" as const, length: 12 }] },
    fusion: { sharedChain: { length: 12, left: 60, full: 180 }, swapMeter: { left: 0, full: 300 } },
  }[game];
  // The piece in play and its ghost aren't beside the board.
  return { ...view, falling: [], ghost: [], ...extra, hold: view.hold && { ...view.hold, piece: view.next[0] ?? null } };
}

test.each([[960, 600], [1280, 800], [1920, 1080]] as const)("in a window of %i × %i", (width, height) => {
  for (const [players, here] of [[1, 1], [2, 2], [4, 4], [8, 1], [8, 8], [30, 8], [99, 8]] as const) {
    for (const game of Object.keys(GAMES) as (keyof typeof GAMES)[]) {
      const view = busiest(game);
      const scale = Math.min(width / 1280, height / 800);
      vi.stubGlobal("window", { devicePixelRatio: 1, innerWidth: width, innerHeight: height });
      const places = placeBoards({ width, height, boards: Array(players).fill(view), local: Array.from({ length: here }, (_, i) => i), captions: true, stats: true, scale });
      const place = places[0]!;
      drawn.rects.length = drawn.pictures.length = drawn.texts.length = 0;
      new BoardRenderer({} as HTMLCanvasElement, drawnAssets).draw({ views: [view], notices: [], places: [place] });
      const what = `${game}, ${players} players, ${here} here, ${place.cell} pixels per cell`;
      const { left, right } = place.sides!;
      const board = { left: place.x, right: place.x + view.width * place.cell };
      const lowest = place.stats!.isBeside ? place.stats!.box.y : left.y + left.height;

      const atLeft = drawn.texts.filter(([, x]) => x <= board.left);
      // A line's letters stand on its top plus its size.
      for (const [text, , y, size] of atLeft) expect(y + size, `${text}: ${what}`).toBeLessThanOrEqual(lowest + 1);
      for (let i = 1; i < atLeft.length; i++) expect(atLeft[i]![2] + atLeft[i]![3] * 0.3, `${atLeft[i]![0]} under ${atLeft[i - 1]![0]}: ${what}`).toBeGreaterThanOrEqual(atLeft[i - 1]![2] + atLeft[i - 1]![3]);
      const stud = 0.5 * place.cell;
      for (const [x, y, w, h] of [...drawn.rects, ...drawn.pictures] as [number, number, number, number][]) {
        if (x + w < board.left - stud) expect([x >= left.x - 0.5, y >= left.y, y + h <= lowest + 1], `left, ${what}`).toEqual([true, true, true]);
        if (x > board.right + stud) expect([x + w <= right.x + right.width + 0.5, y >= right.y, y + h <= right.y + right.height + 0.5], `right, ${what}`).toEqual([true, true, true]);
      }
    }
  }
});
