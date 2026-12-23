import { expect, test } from "vitest";
import { describeBoard } from "../../src/core/board";
import { PLANS } from "../../tools/playtest/plans";

const GAMES = ["tetra", "blob", "capsule", "panel"];

test("the balance plan plays every same-preset matchup at every level, in both seat orders, 200 rounds or more over levels 3 to 5", () => {
  const rounds = new Map<string, number>();
  for (const { match, players, rounds: count } of PLANS.balance!()) {
    const [first, second] = players;
    expect(first).toEqual(second);
    expect(match.tuning).toBeUndefined();
    const boards = match.seats.map(({ board }) => describeBoard(board)).join(" vs ");
    rounds.set(`${boards} ${first!.kind === "cpu" ? first!.level : "?"}`, count);
  }
  expect(rounds.size).toBe(2 * 16 * 5);
  for (const preset of ["classic", "modern"]) {
    for (const a of GAMES) for (const b of GAMES) {
      const at = (level: number, x: string, y: string) => rounds.get(`${x} ${preset} vs ${y} ${preset} ${level}`) ?? 0;
      for (const level of [1, 2, 3, 4, 5]) expect(at(level, a, b)).toBeGreaterThan(0);
      const high = [3, 4, 5].reduce((sum, level) => sum + at(level, a, b) + (a === b ? 0 : at(level, b, a)), 0);
      expect(high).toBeGreaterThanOrEqual(200);
    }
  }
});
