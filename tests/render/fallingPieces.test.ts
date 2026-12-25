import { expect, test } from "vitest";
import { gameModeOfTile } from "../support/tileGames";
import { colorOf } from "../../src/core/capsule/capsuleCells";
import { FALLING, SLOWEST_FALL } from "../../src/app/ui/fallingPieces";

test("every game's pieces fall, spread over the window, slowly and not all alike", () => {
  const games = FALLING.map(({ cells }) => new Set(cells.map(({ tile }) => gameModeOfTile(tile))));
  // Each piece is of one game.
  expect(games.every((one) => one.size === 1)).toBe(true);
  for (const game of ["tetra", "blob", "capsule", "panel"]) expect(games.filter((one) => one.has(game)).length, game).toBeGreaterThanOrEqual(5);
  // Not the same few again and again.
  for (const [game, kinds] of [["tetra", 7], ["blob", 5], ["capsule", 3], ["panel", 5]] as const) {
    const looks = FALLING.filter((_, i) => games[i]!.has(game)).map(({ cells }) => cells.map(({ tile }) => (game === "capsule" ? colorOf(tile) : tile)).join());
    expect(new Set(looks).size, game).toBe(kinds);
  }
  for (const share of [0, 0.25, 0.5, 0.75]) {
    expect(FALLING.some(({ across }) => across >= share && across < share + 0.25)).toBe(true);
    expect(FALLING.some(({ fallen }) => fallen >= share && fallen < share + 0.25)).toBe(true);
  }
  // From above the window to below it takes at least half a minute.
  for (const { seconds } of FALLING) {
    expect(seconds).toBeGreaterThanOrEqual(30);
    expect(seconds).toBeLessThanOrEqual(SLOWEST_FALL);
  }
  expect(new Set(FALLING.map(({ seconds }) => seconds)).size).toBeGreaterThan(5);
});
