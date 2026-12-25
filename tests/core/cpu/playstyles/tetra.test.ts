// #90: each playstyle of Tetra goes for something else. How it gets there is up to the planner.
import { describe, expect, test } from "vitest";
import { playEach } from "../../../support/playstyles";

test("on Modern, each of the five gets the most of what it is for", () => {
  const styles = ["quadBuilder", "backToBacker", "allClearer", "dtCannon", "fourWide"] as const;
  const { quadBuilder, backToBacker, allClearer, dtCannon, fourWide } = playEach(styles, { gameMode: "tetra", rulePreset: "modern" }, 6, 6);
  for (const other of [backToBacker, allClearer, dtCannon, fourWide]) {
    expect(quadBuilder.quads).toBeGreaterThan(other.quads * 1.25);
    expect(quadBuilder.tSpinDoubles).toBeLessThan(other.tSpinDoubles / 5);
  }
  // It mixes both, for the streak.
  expect(Math.min(backToBacker.quads, backToBacker.tSpinDoubles)).toBeGreaterThan(20);
  for (const other of [quadBuilder, backToBacker, dtCannon, fourWide]) expect(allClearer.perfectClears).toBeGreaterThan(other.perfectClears * 3);
  for (const other of [quadBuilder, backToBacker, allClearer, dtCannon]) expect(fourWide.longCombos).toBeGreaterThan(other.longCombos * 2);
  // Triples need a slot that no other playstyle builds.
  for (const other of [quadBuilder, backToBacker, allClearer, fourWide]) expect(dtCannon.tSpinTriples).toBeGreaterThan(other.tSpinTriples);
  expect(dtCannon.tSpinDoubles).toBeGreaterThan(backToBacker.tSpinDoubles);
}, 180_000);

// The 4-wide on Classic is in tetraOpener.test.ts.
describe("two levels lower", () => {
  test("a back-to-backer makes T-spins and a quad builder doesn't", () => {
    const { quadBuilder, backToBacker } = playEach(["quadBuilder", "backToBacker"], { gameMode: "tetra", rulePreset: "modern" }, 4, 6);
    expect(quadBuilder.tSpinDoubles).toBeLessThanOrEqual(1);
    expect(backToBacker.tSpinDoubles).toBeGreaterThanOrEqual(6);
  });
});
