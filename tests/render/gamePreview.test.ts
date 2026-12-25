import { expect, test } from "vitest";
import { GAME_MODES } from "../../src/core/gameModes";
import { previewOf } from "../../src/app/ui/gamePreview";

test.each(GAME_MODES)("the picture of %s is a board in the middle of a round", (game) => {
  const view = previewOf(game);
  expect(view.gameMode).toBe(game);
  const filled = view.cells.filter((tile) => tile !== 0).length / (view.width * view.visibleHeight);
  expect(filled).toBeGreaterThan(0.15);
  expect(filled).toBeLessThan(0.6);
  // Nothing on it would have cleared, and all of the piece in play can be seen.
  expect(view.clearing).toEqual([]);
  if (game === "tetra") for (let y = 0; y < 20; y++) expect(view.cells.slice(y * 10, y * 10 + 10)).toContain(0);
  if (game === "panel") expect(view.cursor).toBeDefined();
  else expect(view.falling.length).toBeGreaterThan(1);
  for (const { y } of view.falling) expect(y).toBeLessThan(view.visibleHeight);
  // The two halves of a card show it at the same size, because every board is twice as high as it is wide.
  expect(view.visibleHeight).toBe(view.width * 2);
});
