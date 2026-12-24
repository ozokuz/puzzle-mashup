// #58: under pressure, a Tetra CPU digs and survives first. Levels 4 and 5 are in tetraQuads.test.ts.
import { expect, test } from "vitest";
import type { RulePreset } from "../../../src/core/gameModes";
import { CpuAlone } from "../../support/cpu";

/** Two rows that only lack the last column, on top of three others. From a round that level 3 lost. */
const STACK = ["T...J.....", "TTSSJJJOO.", "TSSZZZZOO.", ".LOOLLLSTI"];
const GARBAGE = ["#######.##", "#.########", "#.########"];
const OWN = ["JJJJJJJ.JJ", "J.JJJJJJJJ", "J.JJJJJJJJ"];
/** One in twelve of its choices is a mistake on purpose, so a few of these may do something else. */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** In how many of the rounds a level 3 CPU clears both rows with the I at once. */
function digs(rulePreset: RulePreset, rows: string[]): number {
  const board = { gameMode: "tetra" as const, rulePreset, start: { rows, pieces: "IZOSTL" } };
  return SEEDS.filter((seed) => new CpuAlone(board, 3, { seed }).clears(1)[0]?.lines === 2).length;
}

test("level 3 on Modern clears rows on top of garbage instead of saving them for a quad", () => {
  expect(digs("modern", [...STACK, ...GARBAGE])).toBeGreaterThanOrEqual(8);
});

test("it still saves them while there is no garbage", () => {
  expect(digs("modern", [...STACK, ...OWN])).toBeLessThanOrEqual(2);
});
