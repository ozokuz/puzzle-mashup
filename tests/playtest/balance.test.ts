import { expect, test } from "vitest";
import { describeBoard } from "../../src/core/board";
import { compareMatchups } from "../../tools/playtest/balance";
import type { PlaytestCase } from "../../tools/playtest/playRound";
import { chooseCases, PLANS } from "../../tools/playtest/plans";
import { buildReport, summarize, toMarkdown, type ReportedRound } from "../../tools/playtest/report";

const GAMES = ["tetra", "blob", "capsule", "panel"];

test("the balance plan plays every same-preset matchup at the top level only, 200 rounds each, half of them in each seat order", () => {
  const rounds = new Map<string, number>();
  for (const { match, players, rounds: count } of PLANS.balance!()) {
    expect(players).toEqual([{ kind: "cpu", level: 6 }, { kind: "cpu", level: 6 }]);
    expect(match.tuning).toBeUndefined();
    rounds.set(match.seats.map(({ board }) => describeBoard(board)).join(" vs "), count);
  }
  expect(rounds.size).toBe(2 * 16);
  for (const preset of ["classic", "modern"]) {
    for (const a of GAMES) for (const b of GAMES) expect(rounds.get(`${a} ${preset} vs ${b} ${preset}`)).toBe(a === b ? 200 : 100);
  }
});

const round = (seconds: number, winner: number): ReportedRound => ({
  seed: 1, outcome: "finished", winners: [winner], checksum: 1, frames: seconds * 60, seats: [{}, {}],
});
/** Every round of these cases, won by the first seat. */
const played = (cases: readonly PlaytestCase[]) => cases.map(({ rounds }) => Array.from({ length: rounds }, () => round(100, 0)));

/** One matchup of the balance plan with made-up rounds: how many Tetra wins in each case, and every round's length. `perCase` replaces the plan's rounds. */
function judgeBalance(tetraWins: number, seconds: number, games = "tetra modern vs blob modern", perCase?: number) {
  const [a, b] = games.split(" vs ") as [string, string];
  const cases = chooseCases(PLANS.balance!(), { rounds: perCase?.toString() }).filter(({ name }) => name.startsWith(`${a} vs ${b},`) || name.startsWith(`${b} vs ${a},`));
  const rounds = cases.map((c) => {
    const tetraSeat = c.match.seats.findIndex(({ board }) => board.gameMode === "tetra");
    return Array.from({ length: c.rounds }, (_, i) => round(seconds, i < tetraWins ? tetraSeat : 1 - tetraSeat));
  });
  return compareMatchups(cases, rounds);
}

test("a matchup is judged over both seat orders, by wins and by length", () => {
  // 100 of 200. Wilson's interval, worked out by hand.
  expect(judgeBalance(50, 60)).toEqual([{
    matchup: "tetra vs blob", rulePreset: "modern", decided: 200, seconds: 60, meetsWins: true, meetsLength: true,
    winRate: { percent: 50, low: 43.1, high: 56.9 },
  }]);
  // The limits themselves are allowed.
  expect(judgeBalance(40, 60)[0]).toMatchObject({ meetsWins: true });
  expect(judgeBalance(39, 60)[0]).toMatchObject({ meetsWins: false });
  expect(judgeBalance(60, 60)[0]).toMatchObject({ meetsWins: true });
  expect(judgeBalance(61, 60)[0]).toMatchObject({ meetsWins: false });
  // Rounds may be as short as they like.
  expect(judgeBalance(50, 5)[0]).toMatchObject({ meetsLength: true });
  expect(judgeBalance(50, 300)[0]).toMatchObject({ meetsLength: true });
  expect(judgeBalance(50, 301)[0]).toMatchObject({ meetsWins: true, meetsLength: false });
  // A game against itself has only a length to meet.
  expect(judgeBalance(200, 60, "tetra classic vs tetra classic")[0]).toMatchObject({ winRate: null, meetsWins: null, meetsLength: true });
});

test("win shares are compared with the targets before they are rounded", () => {
  // 1998 of 5000 is 39.96%.
  expect(judgeBalance(999, 60, undefined, 2500)[0]).toMatchObject({ winRate: { percent: 40 }, meetsWins: false });
});

test("only the balance plan is judged by the targets: other plans have too few rounds, or other pairings", () => {
  const judged = (plans: [string, PlaytestCase[]][]) => plans.filter(([, cases]) => compareMatchups(cases, played(cases)).length > 0).map(([name]) => name);
  const plans = Object.entries(PLANS).map(([name, plan]): [string, PlaytestCase[]] => [name, plan()]);
  // Step 10 repeats the balance plan. Its cases are the only reason that it is judged.
  const [again, others] = [true, false].map((isAgain) => plans.filter(([name]) => name.startsWith("step-10") === isAgain)) as [typeof plans, typeof plans];
  expect(judged(others)).toEqual(["balance"]);
  expect(judged(again)).toEqual(["step-10", "step-10-balance", "step-10-open"]);
  expect(judged(again.map(([name, cases]) => [name, cases.filter((c) => !c.name.startsWith("balance: "))]))).toEqual([]);
  // Not even with many rounds, at a lower level or if the presets differ.
  const many = (cases: PlaytestCase[]) => cases.map((c) => ({ ...c, rounds: 300 }));
  const lower = many(PLANS.balance!().map((c) => ({ ...c, players: [{ kind: "cpu", level: 5 }, { kind: "cpu", level: 5 }] })));
  expect(compareMatchups(lower, played(lower))).toEqual([]);
  const mixed = many(PLANS["step-5"]!().filter(({ name }) => name.startsWith("tetra classic vs tetra modern, CPU")));
  expect(mixed).toHaveLength(7);
  expect(compareMatchups(mixed, played(mixed))).toEqual([]);
});

test("different games are judged only if both seat orders were played", () => {
  // What `pnpm playtest balance --rounds 200 --case "tetra modern vs blob modern"` leaves: enough rounds, but Tetra always first.
  const oneOrder = chooseCases(PLANS.balance!(), { case: "tetra modern vs blob modern", rounds: "200" });
  expect(oneOrder).toHaveLength(1);
  expect(compareMatchups(oneOrder, played(oneOrder))).toEqual([]);

  const both = [...oneOrder, ...chooseCases(PLANS.balance!(), { case: "blob modern vs tetra modern" })];
  expect(compareMatchups(both, played(both))).toHaveLength(1);

  // A game against itself has only one order.
  const mirror = chooseCases(PLANS.balance!(), { case: "tetra modern vs tetra modern" });
  expect(compareMatchups(mirror, played(mirror))).toHaveLength(1);
});

test("missed balance targets are shown, but only broken rounds fail the playtest", () => {
  const matchups = judgeBalance(100, 301);
  const [some] = PLANS.balance!();
  const report = buildReport("balance", [summarize(some!, [round(30, 0)])], [], matchups);
  expect(report.passed).toBe(true);
  expect(toMarkdown(report)).toContain("| tetra vs blob | modern | 100% (98.1–100%) | **missed** | 5:01 | **missed** |");
});
