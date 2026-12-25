// #90: one playstyle of Panel clears what it can, the other stacks up for longer chains.
import { expect, test } from "vitest";
import { RULE_PRESETS } from "../../../../src/core/gameModes";
import { from, playEach } from "../../../support/playstyles";

test.each(RULE_PRESETS.map((rulePreset) => ({ rulePreset })))("on $rulePreset, large chains are longer and small ones more", ({ rulePreset }) => {
  const { smallChains, largeChains } = playEach(["smallChains", "largeChains"], { gameMode: "panel", rulePreset }, 6, 12);
  expect(from(largeChains.chains, 6)).toBeGreaterThan(from(smallChains.chains, 6) * 1.3);
  expect(smallChains.chains[1]! + smallChains.chains[2]!).toBeGreaterThan(largeChains.chains[1]! + largeChains.chains[2]!);
});
