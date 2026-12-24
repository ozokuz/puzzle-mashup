import { expect, test } from "vitest";
import { GAME_COLORS, GREY, MATCH_COLORS, PANEL_GREY, SIGN_COLORS, TILE_COLORS } from "../../src/app/assets/drawn/palette";
import { Tile } from "../../src/core/tiles";
import { difference, EVERY_VISION } from "../support/colorVision";

const rgb = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number];

/** The smallest difference between any two of these, for people with every kind of color vision. */
function closest(colors: readonly string[]): { by: number; what: string } {
  const all = EVERY_VISION.flatMap((vision) =>
    colors.flatMap((one, i) => colors.slice(i + 1).map((other) => ({ by: difference(rgb(one), rgb(other), vision), what: `${one} and ${other}, ${vision}` }))),
  );
  return all.reduce((least, one) => (one.by < least.by ? one : least));
}

/** Far beyond what can just be seen. The colors before ticket 50 came as close as 0.7 in Tetra and 2.3 in Blob. */
const APART = 13.5;

test("the measure agrees with known values", () => {
  expect(difference([1, 1, 1], [0, 0, 0])).toBeCloseTo(100, 1);
  expect(difference([1, 0, 0], [0, 1, 0])).toBeCloseTo(86.6, 0);
  // Pairs that people who lack red or green cones confuse.
  expect(difference(rgb("#5b7cfa"), rgb("#c26bf5"), "protanopia")).toBeLessThan(2);
  expect(difference(rgb("#3f8cff"), rgb("#b65cf0"), "deuteranopia")).toBeLessThan(3);
});

test.each([
  ["what matches, and garbage", [...Object.values(MATCH_COLORS), GREY]],
  ["what matches, and Panel's garbage", [...Object.values(MATCH_COLORS), PANEL_GREY]],
  ["Tetra's pieces and garbage", Array.from({ length: 8 }, (_, i) => TILE_COLORS[Tile.TetraI + i]!)],
  ["the games' frames", Object.values(GAME_COLORS).map(({ frame }) => frame)],
])("%s are easy to tell apart, also for color-blind people", (_, colors) => {
  const { by, what } = closest(colors);
  expect(by, what).toBeGreaterThan(APART);
});

test("every tile stands out from every board, and every sign from its tile", () => {
  for (const [tile, color] of Object.entries(TILE_COLORS)) {
    for (const { fill } of Object.values(GAME_COLORS)) expect(closest([color, fill]).by, `tile ${tile} on ${fill}`).toBeGreaterThan(20);
  }
  for (const color of Object.keys(MATCH_COLORS) as (keyof typeof MATCH_COLORS)[]) {
    expect(closest([MATCH_COLORS[color], SIGN_COLORS[color]]).by, color).toBeGreaterThan(30);
  }
});
