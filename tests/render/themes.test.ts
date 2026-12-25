// GDD 8: a theme colors the menus and what is around the boards, and nothing else.
import { expect, test } from "vitest";
import { colorBlindAssets, drawnAssets } from "../../src/app/assets/drawnAssets";
import { withTheme } from "../../src/app/assets/themedAssets";
import { fixedColors, THEMES, themeColors } from "../../src/app/shared/themes";
import { contrast } from "../support/contrast";
import { difference } from "../support/colorVision";

const rgb = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number];
const triple = ([red, green, blue]: readonly number[]) => [red!, green!, blue!] as [number, number, number];

test("the measure of contrast agrees with known values", () => {
  expect(contrast([0, 0, 0], [1, 1, 1])).toBeCloseTo(21);
  expect(contrast(rgb("#767676"), [1, 1, 1])).toBeCloseTo(4.54, 2);
});

test("colors are those of the mockup, as a browser shows them", () => {
  // Read from the mockup's pictures.
  expect(difference(triple(themeColors("ocean").accent), rgb("#5199ee"))).toBeLessThan(1);
  expect(difference(triple(themeColors("ocean").surface), rgb("#0b1724"))).toBeLessThan(1);
  expect(difference(triple(themeColors("plum").accent), rgb("#de77ab"))).toBeLessThan(1);
});

test.each(THEMES)("%s: text has a contrast of at least 4.5 on everything it stands on, and focus of at least 3", (theme) => {
  const { canvas, surface, raised, accentSoft, text, muted, accent, onAccent } = themeColors(theme);
  const { warning, own, good, attacker } = fixedColors;
  for (const [ground, on] of Object.entries({ canvas, surface, raised, accentSoft })) {
    for (const [name, color] of Object.entries({ text, muted, warning, own, good, attacker })) {
      expect(contrast(color, on), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(accent, on), `focus on ${ground}`).toBeGreaterThanOrEqual(3);
  }
  for (const [name, on] of Object.entries({ accent, warning })) expect(contrast(onAccent, on), `text on ${name}`).toBeGreaterThanOrEqual(4.5);
});

test("the themes can be told apart by their focus and their ground", () => {
  const all = THEMES.map(themeColors);
  all.forEach((one, i) => {
    for (const other of all.slice(i + 1)) {
      expect(difference(triple(one.accent), triple(other.accent))).toBeGreaterThan(5);
      expect(difference(triple(one.surface), triple(other.surface))).toBeGreaterThan(2);
    }
  });
});

test.each([["familiar", drawnAssets], ["color-blind", colorBlindAssets]] as const)("on the canvas a theme changes only what is around the boards, in the %s look", (_, look) => {
  const AROUND = ["background", "frame", "panel", "label"];
  const themed = THEMES.map((theme) => withTheme(look, theme));
  for (const assets of themed) {
    const { colors, ...rest } = assets;
    const { colors: before, ...restBefore } = look;
    expect(rest).toEqual(restBefore);
    for (const name of Object.keys(before) as (keyof typeof before)[]) {
      if (!AROUND.includes(name)) expect(colors[name], name).toEqual(before[name]);
    }
  }
  for (const name of AROUND as (keyof (typeof look)["colors"])[]) expect(new Set(themed.map(({ colors }) => String(colors[name]))).size, name).toBe(THEMES.length);
});
