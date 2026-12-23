import { resolve } from "node:path";
import { expect, test } from "vitest";
import type { PlaytestCase, RoundResult } from "../../tools/playtest/playRound";
import { PLANS } from "../../tools/playtest/plans";
import { buildReport, compareLevels, compareMatchups, summarize, toMarkdown, type ReportedRound } from "../../tools/playtest/report";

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

/** One matchup of the balance plan with made-up rounds: per level the share that Tetra wins, and every round's length. */
function judgeBalance(tetraWins: Record<number, number>, seconds: (level: number) => number, games = "tetra modern vs blob modern") {
  const [a, b] = games.split(" vs ") as [string, string];
  const cases = PLANS.balance!().filter(({ name }) => name.startsWith(`${a} vs ${b},`) || name.startsWith(`${b} vs ${a},`));
  const rounds = cases.map((c) => {
    const level = Number(c.name.at(-1));
    const tetraSeat = c.match.seats.findIndex(({ board }) => board.gameMode === "tetra");
    return Array.from({ length: 20 }, (_, i) => round(i, seconds(level), [i < tetraWins[level]! * 20 ? tetraSeat : 1 - tetraSeat]));
  });
  return compareMatchups(cases, rounds);
}

test("a matchup is judged over both seat orders and levels 3 to 5, by wins and by length", () => {
  const fair = { 1: 1, 2: 1, 3: 0.8, 4: 0.5, 5: 0.2 };
  const [fine] = judgeBalance(fair, () => 60);
  // 60 of 120. The interval is Wilson's, from a published calculator.
  expect(fine).toMatchObject({
    matchup: "tetra vs blob", rulePreset: "modern", decided: 120, seconds: 60, meetsWins: true, meetsLength: true,
    winRate: { percent: 50, low: 41.2, high: 58.8 },
  });
  expect(fine!.levels.map(({ level, winRate }) => [level, winRate!.percent])).toEqual([[1, 100], [2, 100], [3, 80], [4, 50], [5, 20]]);

  expect(judgeBalance({ ...fair, 3: 0.85 }, () => 60)[0]).toMatchObject({ meetsWins: false });
  expect(judgeBalance({ ...fair, 3: 0.7, 4: 0.7, 5: 0.7 }, () => 60)[0]).toMatchObject({ meetsWins: false });
  expect(judgeBalance(fair, () => 59)[0]).toMatchObject({ meetsWins: true, meetsLength: false });
  expect(judgeBalance(fair, () => 301)[0]).toMatchObject({ meetsLength: false });
  // Levels 1 and 2 are only reported.
  expect(judgeBalance(fair, (level) => (level < 3 ? 900 : 100))[0]).toMatchObject({ seconds: 100, meetsLength: true });
  // A game against itself has only a length to meet.
  expect(judgeBalance({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }, () => 60, "tetra classic vs tetra classic")[0]).toMatchObject({ winRate: null, meetsWins: null, meetsLength: true });
});

test("missed balance targets are shown, but only broken rounds fail the playtest", () => {
  const matchups = judgeBalance({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }, () => 30);
  const report = buildReport("balance", [summarize(duel, [round(10, 30, [0])])], [], matchups);
  expect(report.passed).toBe(true);
  expect(toMarkdown(report)).toContain("| tetra vs blob | modern | 100% (96.9–100%) | **missed** | 0:30 | **missed** |");
});
