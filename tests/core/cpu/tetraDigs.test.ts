// #58: under pressure, a Tetra CPU digs and survives first. The strongest levels are in tetraQuads.test.ts.
import { expect, test } from "vitest";
import type { RulePreset } from "../../../src/core/gameModes";
import { CpuAlone } from "../../support/cpu";

/** Two rows that only lack the last column, on top of three others. From a round that a CPU lost. */
const STACK = ["T...J.....", "TTSSJJJOO.", "TSSZZZZOO.", ".LOOLLLSTI"];
const GARBAGE = ["#######.##", "#.########", "#.########"];
const OWN = ["JJJJJJJ.JJ", "J.JJJJJJJJ", "J.JJJJJJJJ"];
/** About one in six of its choices is a mistake on purpose, so a few of these may do something else. */
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** In how many of the rounds a level 2 CPU clears both rows with the I at once. */
function digs(rulePreset: RulePreset, rows: string[]): number {
  const board = { gameMode: "tetra" as const, rulePreset, start: { rows, pieces: "IZOSTL" } };
  return SEEDS.filter((seed) => new CpuAlone(board, 2, { seed }).clears(1)[0]?.lines === 2).length;
}

test("level 2 on Modern clears rows on top of garbage instead of saving them for a quad", () => {
  expect(digs("modern", [...STACK, ...GARBAGE])).toBeGreaterThanOrEqual(7);
});

test("it still saves them while there is no garbage", () => {
  expect(digs("modern", [...STACK, ...OWN])).toBeLessThanOrEqual(2);
});
