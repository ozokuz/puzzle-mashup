// #90: one playstyle of Capsule clears viruses, the other sets off many lines at once.
import { expect, test } from "vitest";
import { RULE_PRESETS } from "../../../../src/core/gameModes";
import { playEach, share } from "../../../support/playstyles";

test.each(RULE_PRESETS.flatMap((rulePreset) => ([4, 6] as const).map((level) => ({ rulePreset, level }))))("level $level on $rulePreset plays them apart", ({ rulePreset, level }) => {
  const { virusClearer, overThreeCombo } = playEach(["virusClearer", "overThreeCombo"], { gameMode: "capsule", rulePreset }, level, 10);
  expect(virusClearer.viruses).toBeGreaterThan(overThreeCombo.viruses * 1.2);
  expect(share(overThreeCombo.moves, 3)).toBeGreaterThan(share(virusClearer.moves, 3) * 1.15);
});
