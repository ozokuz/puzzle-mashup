// #40: 99 CPUs of all levels, who play every set of games in Swap.
import { expect, test } from "vitest";
import { CPU_LEVELS } from "../../../../src/core/cpu/levels";
import { playRound, type PlaytestCase } from "../../../../tools/playtest/playRound";
import { swapCrowd, swapMatch } from "../../../../tools/playtest/swapSets";

test("99 CPUs play on through a swap, send garbage and replay the same", () => {
  const match = swapMatch(swapCrowd(99), 10);
  const crowd: PlaytestCase = {
    name: "crowd", match, rounds: 1, firstSeed: 1,
    // In groups over all sets of games, so that every set has every level.
    players: match.seats.map((_, seat) => ({ kind: "cpu", level: CPU_LEVELS[Math.floor(seat / 11) % CPU_LEVELS.length]! })),
  };
  const result = playRound(crowd, 1, { frameLimit: 1000 });
  // Every frame of every board was checked. Reaching the limit is what it is for.
  expect(result.problem?.message).toBe("Still going after 1000 frames");
  for (const [seat, own] of result.seats.entries()) {
    expect(own["board swaps"], `seat ${seat + 1}`).toBe(1);
  }
  expect(result.seats.filter((own) => (own["garbage sent"] ?? 0) > 0).length).toBeGreaterThan(20);
}, 60_000);
