import { resolve } from "node:path";
import { expect, test } from "vitest";
import type { PlaytestCase, RoundResult } from "../../tools/playtest/playRound";
import { buildReport, compareLevels, summarize, toMarkdown, type ReportedRound } from "../../tools/playtest/report";

const duel: PlaytestCase = {
  name: "duel",
  match: { matchType: "versus", seats: [{ board: { gameMode: "tetra", rulePreset: "classic" } }, { board: { gameMode: "tetra", rulePreset: "modern" } }] },
  players: [{ kind: "random" }, { kind: "random" }],
  rounds: 4,
  firstSeed: 10,
};
const round = (seed: number, seconds: number, winners: number[], outcome: RoundResult["outcome"] = "finished"): ReportedRound => ({
  seed, outcome, winners, checksum: 1, frames: seconds * 60, seats: [{ pieces: 10, "longest combo": seed }, { pieces: 20 }],
  ...(outcome === "finished" ? {} : { problem: { message: "what happened", file: "here.json" } }),
});

test("rounds become win rates, lengths, quick endings and totals", () => {
  const summary = summarize(duel, [round(10, 30, [0]), round(11, 90, [1]), round(12, 100, [0, 1]), round(13, 59, [1])]);
  expect(summary.seats.map((s) => s.wins)).toEqual([1, 2]);
  expect(summary.draws).toBe(1);
  expect(summary.endedInFirstMinute).toBe(2);
  expect(summary.seconds).toMatchObject({ shortest: 30, longest: 100 });
  expect(summary.seats[0]!.totals).toEqual({ pieces: 40, "longest combo": 13 });
  expect(buildReport("p", [summary]).passed).toBe(true);
});

test("a failed round fails the playtest and shows its seed; a long one is only reported", () => {
  const long = buildReport("p", [summarize(duel, [round(10, 1800, [], "overLimit")])]);
  expect(long.passed).toBe(true);
  expect(toMarkdown(long)).toContain("| duel | 10 | overLimit | what happened |");

  for (const outcome of ["failed", "replayDiffered"] as const) {
    const bad = buildReport("p", [summarize(duel, [round(10, 30, [0]), round(77, 5, [], outcome)])]);
    expect(bad.passed).toBe(false);
    expect(toMarkdown(bad)).toContain(`| duel | 77 | ${outcome} | what happened |`);
  }
});

test("a problem's inputs are named from the project folder, so that a report says nothing about the machine", () => {
  const long = round(10, 1800, [], "overLimit");
  long.problem!.file = resolve("test-results/problems/duel-seed-10.json");
  const report = buildReport("p", [summarize(duel, [long])]);
  expect(report.cases[0]!.problems[0]!.file).toBe("test-results/problems/duel-seed-10.json");
  expect(toMarkdown(report)).not.toContain(resolve("."));
});

test("a playtest that played nothing hasn't passed", () => {
  expect(buildReport("p", []).passed).toBe(false);
});

test("CPU levels are compared over both seats, and must be clearly apart to pass", () => {
  const board = { gameMode: "tetra", rulePreset: "classic" } as const;
  const case_ = (higherSeat: number): PlaytestCase => ({
    ...duel,
    match: { matchType: "versus", seats: [{ board }, { board }] },
    players: [0, 1].map((seat) => ({ kind: "cpu", level: seat === higherSeat ? 3 : 2 })),
  });
  const rounds = (winner: number, wins: number) =>
    Array.from({ length: 50 }, (_, i) => round(i + 1, 30, [i < wins ? winner : 1 - winner]));
  const judge = (wins: number) => {
    const cases = [case_(0), case_(1)];
    const summaries = cases.map((c, higherSeat) => summarize(c, rounds(higherSeat, wins)));
    return buildReport("p", summaries, compareLevels(cases, summaries));
  };

  // 80 of 100. The interval is Wilson's, from a published calculator.
  expect(judge(40).levels).toEqual([
    { board: "tetra classic", higher: 3, lower: 2, decided: 100, wins: 80, draws: 0, winRate: { percent: 80, low: 71.1, high: 86.7 } },
  ]);
  expect(judge(40).passed).toBe(true);
  expect(toMarkdown(judge(40))).toContain("| tetra classic | 3 vs 2 | 80% | 71.1–86.7% | 100 | 0 |");
  // 54 of 100 could easily be luck.
  expect(judge(27).passed).toBe(false);
});
