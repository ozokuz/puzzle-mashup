import { expect, test, vi } from "vitest";
import { colorBlindAssets, drawnAssets } from "../../src/app/assets/drawnAssets";
import type { AssetSet, Color } from "../../src/app/assets/assets";
import { BoardRenderer } from "../../src/app/render/boardRenderer";
import type { BoardSetup } from "../../src/core/board";
import { createMatch } from "../../src/core/match";

const { drawn } = vi.hoisted(() => ({ drawn: { rects: [] as unknown[][], pictures: [] as string[] } }));
vi.mock("../../src/app/render/spriteBatch", () => ({
  SpriteBatch: class {
    rect(...rect: unknown[]) {
      drawn.rects.push(rect);
    }
    picture(key: string) {
      drawn.pictures.push(key);
    }
  },
}));

/** Draws the start of a round with 6 pixels per cell. */
function drawTiny(board: BoardSetup, assets: AssetSet) {
  drawn.rects.length = drawn.pictures.length = 0;
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  const match = createMatch({ matchType: board.gameMode === "fusion" ? "fusion" : "versus", seats: [{ board }, { board: structuredClone(board) }] }, 7);
  const view = match.view(0);
  new BoardRenderer({} as HTMLCanvasElement, assets).drawBoard(view, 0, 0, 6);
  return { view, signs: drawn.pictures.filter((key) => key.startsWith("small ")).length };
}

test("in the familiar look, a tiny board of a single game has flat squares, as before ticket 50", () => {
  const { view, signs } = drawTiny({ gameMode: "panel", rulePreset: "modern" }, drawnAssets);
  expect(signs).toBe(0);
  view.cells.forEach((tile, i) => {
    if (tile === 0) return;
    const color: Color = drawnAssets.tileColor(tile);
    expect(drawn.rects).toContainEqual([(i % view.width) * 6, (view.height - Math.floor(i / view.width) - 1) * 6, 6, 6, color]);
  });
});

test("tiny Fusion boards, and all tiny boards in the color-blind look, have small signs", () => {
  expect(drawTiny({ gameMode: "fusion", games: ["tetra", "blob"] }, drawnAssets).signs).toBeGreaterThan(0);
  expect(drawTiny({ gameMode: "panel", rulePreset: "modern" }, colorBlindAssets).signs).toBeGreaterThan(20);
});
