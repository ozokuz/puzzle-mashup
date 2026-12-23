import { describe, expect, test } from "vitest";
import type { RulePreset } from "../../src/core/gameModes";
import { playRound, type PlaytestCase } from "../../tools/playtest/playRound";
import type { PlayerSpec } from "../../tools/playtest/players";

const careful: PlayerSpec = { kind: "scripted", mistakes: 0, thinkFrames: 4 };

function panel(rulePreset: RulePreset, ...players: PlayerSpec[]): PlaytestCase {
  const seats = players.map(() => ({ board: { gameMode: "panel" as const, rulePreset } }));
  return { name: "test", match: { matchType: "versus", seats }, players, rounds: 1, firstSeed: 1 };
}

describe.each(["classic", "modern"] as const)("a scripted %s Panel player", (preset) => {
  test("outlasts a random one", () => {
    const result = playRound(panel(preset, careful, { kind: "random" }), 5);
    expect(result.problem?.message).toBeUndefined();
    expect(result.winners).toEqual([0]);
  });

  test("keeps its board going by itself", () => {
    const result = playRound(panel(preset, careful), 5, { frameLimit: 4500 });
    expect(result.outcome).toBe("overLimit");
    expect(result.seats[0]!["panels cleared"]).toBeGreaterThan(50);
  });
});
