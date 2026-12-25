// #90: Blob's playstyles save up for chains of different lengths.
import { expect, test } from "vitest";
import { playEach, share } from "../../../support/playstyles";

// Pops take 42 frames since #105, so it takes many minutes for enough chains to compare.
// Classic shows as many pairs, but has five colors and falls slower. Garbage would keep it from building at all.
test.each([{ rulePreset: "modern", minutes: 24, garbageEvery: 900 }, { rulePreset: "classic", minutes: 16, garbageEvery: 0 }] as const)("on $rulePreset, chains are as long as the playstyle wants", ({ rulePreset, minutes, garbageEvery }) => {
  const { bigThree, fiveChains, sixChains } = playEach(["bigThree", "fiveChains", "sixChains"], { gameMode: "blob", rulePreset }, 6, minutes, garbageEvery);
  expect(share(bigThree.chains, 3, 5)).toBeGreaterThan(0.4);
  expect(share(bigThree.chains, 3, 5)).toBeGreaterThan(2 * share(fiveChains.chains, 3, 5));
  expect(share(bigThree.chains, 5)).toBeLessThan(0.1);
  expect(share(fiveChains.chains, 5, 6)).toBeGreaterThan(1.5 * share(sixChains.chains, 5, 6));
  expect(share(sixChains.chains, 6)).toBeGreaterThan(1.5 * share(fiveChains.chains, 6));
}, 180_000);
