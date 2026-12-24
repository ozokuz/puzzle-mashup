// #37: the report on more than two players, worked out by hand.
import { expect, test } from "vitest";
import type { BoardSetup } from "../../src/core/board";
import { compareGroups, groupsMarkdown } from "../../tools/playtest/crowds";
import type { PlaytestCase } from "../../tools/playtest/playRound";
import { buildReport, summarize, toMarkdown, type ReportedRound } from "../../tools/playtest/report";

const blob: BoardSetup = { gameMode: "blob", rulePreset: "modern" };
const crowd = (more: Partial<PlaytestCase> = {}): PlaytestCase => ({
  name: "crowd", rounds: 2, firstSeed: 1,
  match: { matchType: "versus", seats: [{ board: blob }, { board: blob }, { board: blob }, { board: blob }] },
  players: [1, 2, 3, 4].map(() => ({ kind: "cpu", level: 3 })),
  targeting: ["even", "even", "payback", "random"],
  compared: { what: "targeting", where: "Blob" },
  ...more,
});
const round = (seed: number, finish: number[][], more: Partial<ReportedRound> = {}): ReportedRound => ({
  seed, outcome: "finished", winners: finish[0]!, finish, frames: 6000, checksum: 1, seats: [{ pieces: 100 }, { pieces: 50 }, { pieces: 30 }, { pieces: 20 }], ...more,
});

test("groups get their share of wins and their mean position", () => {
  const [result] = compareGroups([crowd()], [[round(1, [[0], [2], [1], [3]]), round(2, [[2], [0, 1], [3]])]]);
  const of = (name: string) => result!.groups.find(({ group }) => group === name)!;
  expect(result!.rounds).toBe(2);
  // Even has first and third place, then shares the middle: (100 + 33.3) / 2 and 50.
  expect(of("Even")).toMatchObject({ rounds: 2, wins: 1, chance: 50, position: { mean: 58.3 } });
  expect(of("Payback")).toMatchObject({ wins: 1, chance: 25, position: { mean: 83.3 } });
  expect(of("Random")).toMatchObject({ wins: 0, position: { mean: 0, low: 0, high: 0 } });
  expect(result!.groups.map(({ group }) => group)).toEqual(["Payback", "Even", "Random"]);
});

test("shared wins are nobody's, and unfinished rounds don't count", () => {
  const [result] = compareGroups([crowd()], [[round(1, [[0, 2], [1], [3]]), round(2, [], { outcome: "overLimit" })]]);
  expect(result!.rounds).toBe(1);
  expect(result!.groups.map(({ wins }) => wins)).toEqual([0, 0, 0]);
});

test("comparisons in several places also get one for all of them", () => {
  const places = [crowd(), crowd({ name: "other", compared: { what: "targeting", where: "Panel" } })];
  const results = compareGroups(places, places.map(() => [round(1, [[0], [1], [2], [3]])]));
  expect(results.map(({ where, rounds }) => [where, rounds])).toEqual([["all together", 2], ["Blob", 1], ["Panel", 1]]);
  expect(groupsMarkdown(results).join("\n")).toContain("| Blob | Payback | 0% |");
});

test("equal players of a crowd are one entry in the report", () => {
  const test = crowd({ targeting: ["even", "even", "even", "random"] });
  const summary = summarize(test, [round(1, [[0], [1], [2], [3]]), round(2, [[1], [0], [2], [3]])]);
  expect(summary.seats).toEqual([
    { label: expect.stringMatching(/Even/), count: 3, wins: 2, totals: { pieces: 360 } },
    { label: expect.stringMatching(/Random/), count: 1, wins: 0, totals: { pieces: 40 } },
  ]);
  // 360 pieces in 2 rounds by 3 players.
  expect(toMarkdown(buildReport("p", [summary]))).toContain("Even) × 3: pieces 60");
});

test("matches are listed with their rounds, and online with their trouble and traffic", () => {
  const rounds = [{ frames: 3600, finish: [[0], [1, 2], [3]], isTiebreak: false }, { frames: 7200, finish: [[3], [0]], isTiebreak: true }];
  const match = { rounds, trouble: { kick: 2 }, traffic: { down: 5000, worstDown: 9000, up: 4000, host: 20_000 } };
  const summary = summarize(crowd({ scoring: {} as PlaytestCase["scoring"] & object }), [round(1, [[3], [0]], { match, frames: 10_800 })]);
  expect(summary.seconds).toMatchObject({ shortest: 60, longest: 120 });
  expect(summary.matches).toEqual({ rounds: 2, tiebreaks: 1, sharedPositions: 1, trouble: { kick: 2 }, traffic: match.traffic });
  const text = toMarkdown(buildReport("p", [summary]));
  expect(text).toContain("| crowd | 5.0 | 9.0 | 4.0 | 20.0 |");
  expect(text).not.toContain("## Rounds");
});
