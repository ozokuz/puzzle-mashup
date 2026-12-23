import { expect, test } from "vitest";
import type { RulePreset } from "../../src/core/gameModes";
import { playRound, type PlaytestCase } from "../../tools/playtest/playRound";
import type { PlayerSpec } from "../../tools/playtest/players";
import { replay } from "../../tools/playtest/recording";

const careful: PlayerSpec = { kind: "scripted", mistakes: 0, thinkFrames: 4 };

function tetra(rulePreset: RulePreset, ...players: PlayerSpec[]): PlaytestCase {
  const board = { gameMode: "tetra" as const, rulePreset };
  return {
    name: "test",
    match: { matchType: "versus", seats: players.map(() => ({ board })) },
    players,
    rounds: 1,
    firstSeed: 1,
  };
}

test.each(["classic", "modern"] as const)("a scripted %s player clears lines and outlasts a random one", (preset) => {
  const result = playRound(tetra(preset, careful, { kind: "random" }), 5);
  expect(result.problem?.message).toBeUndefined();
  expect(result.outcome).toBe("finished");
  expect(result.winners).toEqual([0]);

  const alone = playRound(tetra(preset, careful), 5, { frameLimit: 5 * 3600 });
  expect(alone.outcome).toBe("overLimit");
  expect(alone.seats[0]!.lines).toBeGreaterThan(20);
});

test("the same case and seed give the same result", () => {
  const sloppy = tetra("modern", { kind: "scripted", mistakes: 30, thinkFrames: 4 });
  expect(playRound(sloppy, 3)).toEqual(playRound(sloppy, 3));
});

test("a broken rule is reported with inputs that lead back to it", () => {
  const result = playRound(tetra("classic", { kind: "random" }), 8, {
    check: (_before, _after, events) => {
      if (events.some((e) => e.type === "pieceLocked")) throw new Error("deliberate");
    },
  });
  expect(result.outcome).toBe("failed");
  expect(result.problem!.message).toContain("deliberate");
  const { recording } = result.problem!;
  expect(recording.seed).toBe(8);
  const match = replay(recording);
  expect(match.roundFrame).toBe(result.frames + 1);
  expect(match.view(0).cells.filter((tile) => tile !== 0)).toHaveLength(4);
});

test("growing pressure ends a careful player's round", () => {
  const pressed: PlaytestCase = { ...tetra("modern", careful), pressure: { everyFrames: 300, units: 6, growth: 6 } };
  const result = playRound(pressed, 1);
  expect(result.outcome).toBe("finished");
  expect(result.seats[0]!["garbage landed"]).toBeGreaterThan(0);
});

test("an online round over a poor link ends alike on both computers and in its replay", () => {
  const cpu: PlayerSpec = { kind: "cpu", level: 3 };
  const online: PlaytestCase = { ...tetra("modern", cpu, cpu), link: { delay: 9, jitter: 12, hiccups: { percent: 1, ticks: 30 } } };
  online.match.seats[1] = { board: { gameMode: "blob", rulePreset: "modern" } };
  const result = playRound(online, 2);
  expect(result.problem?.message).toBeUndefined();
  expect(result.outcome).toBe("finished");
  expect(playRound(online, 2)).toEqual(result);
});
