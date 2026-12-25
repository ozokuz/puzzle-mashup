import { expect, test } from "vitest";
import { describeBoard } from "../../src/core/board";
import { CPU_LEVELS } from "../../src/core/cpu/levels";
import { compareMatchups } from "../../tools/playtest/balance";
import type { PlaytestCase } from "../../tools/playtest/playRound";
import { chooseCases, PLANS } from "../../tools/playtest/plans";
import { buildReport, summarize, toMarkdown, type ReportedRound } from "../../tools/playtest/report";

/** Levels without targets. */
const LOW = { 0: 1, 1: 1, 2: 1, 3: 1 };

const GAMES = ["tetra", "blob", "capsule", "panel"];

test("the balance plan plays every same-preset matchup at every level, in both seat orders, 200 rounds or more over levels 4 to 6", () => {
  const rounds = new Map<string, number>();
  for (const { match, players, rounds: count } of PLANS.balance!()) {
    const [first, second] = players;
    expect(first).toEqual(second);
    expect(match.tuning).toBeUndefined();
    const boards = match.seats.map(({ board }) => describeBoard(board)).join(" vs ");
    rounds.set(`${boards} ${first!.kind === "cpu" ? first!.level : "?"}`, count);
  }
  expect(rounds.size).toBe(2 * 16 * 7);
  for (const preset of ["classic", "modern"]) {
    for (const a of GAMES) for (const b of GAMES) {
      const at = (level: number, x: string, y: string) => rounds.get(`${x} ${preset} vs ${y} ${preset} ${level}`) ?? 0;
      for (const level of CPU_LEVELS) expect(at(level, a, b)).toBeGreaterThan(0);
      const high = [4, 5, 6].reduce((sum, level) => sum + at(level, a, b) + (a === b ? 0 : at(level, b, a)), 0);
      expect(high).toBeGreaterThanOrEqual(200);
    }
  }
});

const round = (seconds: number, winner: number): ReportedRound => ({
  seed: 1, outcome: "finished", winners: [winner], checksum: 1, frames: seconds * 60, seats: [{}, {}],
});
/** Every round of these cases, won by the first seat. */
const played = (cases: readonly PlaytestCase[]) => cases.map(({ rounds }) => Array.from({ length: rounds }, () => round(100, 0)));

/** One matchup of the balance plan with made-up rounds: per level the share that Tetra wins, and every round's length. `perCase` replaces the plan's rounds. */
function judgeBalance(tetraWins: Record<number, number>, seconds: (level: number) => number, games = "tetra modern vs blob modern", perCase?: number) {
  const [a, b] = games.split(" vs ") as [string, string];
  const cases = chooseCases(PLANS.balance!(), { rounds: perCase?.toString() }).filter(({ name }) => name.startsWith(`${a} vs ${b},`) || name.startsWith(`${b} vs ${a},`));
  const rounds = cases.map((c) => {
    const level = Number(c.name.at(-1));
    const tetraSeat = c.match.seats.findIndex(({ board }) => board.gameMode === "tetra");
    return Array.from({ length: c.rounds }, (_, i) => round(seconds(level), i < tetraWins[level]! * c.rounds ? tetraSeat : 1 - tetraSeat));
  });
  return compareMatchups(cases, rounds);
}

test("a matchup is judged over both seat orders and levels 4 to 6, by wins and by length", () => {
  const fair = { ...LOW, 4: 0.8, 5: 0.5, 6: 0.2 };
  const [fine] = judgeBalance(fair, () => 60);
  // 300 of 600. Wilson's interval, worked out by hand.
  expect(fine).toMatchObject({
    matchup: "tetra vs blob", rulePreset: "modern", decided: 600, seconds: 60, meetsWins: true, meetsLength: true,
    winRate: { percent: 50, low: 46, high: 54 },
  });
  expect(fine!.levels.map(({ level, winRate }) => [level, winRate!.percent])).toEqual([[0, 100], [1, 100], [2, 100], [3, 100], [4, 80], [5, 50], [6, 20]]);

  expect(judgeBalance({ ...fair, 4: 0.85 }, () => 60)[0]).toMatchObject({ meetsWins: false });
  expect(judgeBalance({ ...fair, 4: 0.7, 5: 0.7, 6: 0.7 }, () => 60)[0]).toMatchObject({ meetsWins: false });
  expect(judgeBalance(fair, () => 59)[0]).toMatchObject({ meetsWins: true, meetsLength: false });
  expect(judgeBalance(fair, () => 300)[0]).toMatchObject({ meetsLength: true });
  expect(judgeBalance(fair, () => 301)[0]).toMatchObject({ meetsLength: false });
  // Levels 0 to 3 are only reported.
  expect(judgeBalance(fair, (level) => (level < 4 ? 900 : 100))[0]).toMatchObject({ seconds: 100, meetsLength: true });
  // A game against itself has only a length to meet.
  expect(judgeBalance({ ...LOW, 4: 1, 5: 1, 6: 1 }, () => 60, "tetra classic vs tetra classic")[0]).toMatchObject({ winRate: null, meetsWins: null, meetsLength: true });
});

test("win shares are compared with the targets before they are rounded", () => {
  const judged = (wins: [number, number, number], perCase: number) => {
    // Half a win less, so that rounding errors can't add a round.
    const [low, middle, high] = wins.map((own) => (own - 0.5) / perCase) as [number, number, number];
    return judgeBalance({ ...LOW, 4: low, 5: middle, 6: high }, () => 60, undefined, perCase)[0];
  };
  // 422 of 1206 is 34.99%.
  expect(judged([70, 70, 71], 201)).toMatchObject({ winRate: { percent: 35 }, meetsWins: false });
  // 400 of 2002 at level 4 is 19.98%.
  const level = judged([200, 500, 500], 1001);
  expect(level!.levels[4]!.winRate!.percent).toBe(20);
  expect(level).toMatchObject({ meetsWins: false });
  // The limits themselves are allowed.
  expect(judged([35, 35, 35], 100)).toMatchObject({ meetsWins: true });
  expect(judged([65, 65, 65], 100)).toMatchObject({ meetsWins: true });
  expect(judged([20, 50, 80], 100)).toMatchObject({ meetsWins: true });
});

test("only the balance plan is judged by the targets: other plans have too few rounds, or other pairings", () => {
  const judged = (plans: [string, PlaytestCase[]][]) => plans.filter(([, cases]) => compareMatchups(cases, played(cases)).length > 0).map(([name]) => name);
  const plans = Object.entries(PLANS).map(([name, plan]): [string, PlaytestCase[]] => [name, plan()]);
  // Step 10 repeats the balance plan. Its cases are the only reason that it is judged.
  const [again, others] = [true, false].map((isAgain) => plans.filter(([name]) => name.startsWith("step-10") === isAgain)) as [typeof plans, typeof plans];
  expect(judged(others)).toEqual(["balance"]);
  expect(judged(again)).toEqual(["step-10", "step-10-balance", "step-10-open"]);
  expect(judged(again.map(([name, cases]) => [name, cases.filter((c) => !c.name.startsWith("balance: "))]))).toEqual([]);
  // Not even with many rounds, if a level is missing or the presets differ.
  const many = (cases: PlaytestCase[]) => cases.map((c) => ({ ...c, rounds: 300 }));
  const oneLevel = many(PLANS.balance!().filter(({ name }) => name.endsWith("level 4")));
  expect(compareMatchups(oneLevel, played(oneLevel))).toEqual([]);
  const mixed = many(PLANS["step-5"]!().filter(({ name }) => name.startsWith("tetra classic vs tetra modern, CPU")));
  expect(mixed).toHaveLength(7);
  expect(compareMatchups(mixed, played(mixed))).toEqual([]);
});

test("different games are judged only if both seat orders were played at every level of the targets", () => {
  // What `pnpm playtest balance --case "tetra modern vs blob modern"` leaves: enough rounds, but Tetra always first.
  const oneOrder = chooseCases(PLANS.balance!(), { case: "tetra modern vs blob modern" });
  expect(oneOrder.map(({ rounds }) => rounds)).toEqual(Array(7).fill(100));
  expect(compareMatchups(oneOrder, played(oneOrder))).toEqual([]);

  const otherOrder = chooseCases(PLANS.balance!(), { case: "blob modern vs tetra modern" });
  const both = [...oneOrder, ...otherOrder];
  expect(compareMatchups(both, played(both))).toHaveLength(1);
  const level5Once = both.filter((c) => c !== otherOrder[5]);
  expect(compareMatchups(level5Once, played(level5Once))).toEqual([]);

  // A game against itself has only one order.
  const mirror = chooseCases(PLANS.balance!(), { case: "tetra modern vs tetra modern" });
  expect(compareMatchups(mirror, played(mirror))).toHaveLength(1);
});

test("missed balance targets are shown, but only broken rounds fail the playtest", () => {
  const matchups = judgeBalance({ ...LOW, 4: 1, 5: 1, 6: 1 }, () => 30);
  const [some] = PLANS.balance!();
  const report = buildReport("balance", [summarize(some!, [round(30, 0)])], [], matchups);
  expect(report.passed).toBe(true);
  expect(toMarkdown(report)).toContain("| tetra vs blob | modern | 100% (99.4–100%) | **missed** | 0:30 | **missed** |");
});
