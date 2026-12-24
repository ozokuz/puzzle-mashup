// Strong Tetra CPUs can open some rounds with a 4-wide on Modern, before any garbage comes. It is off by default.
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createCpu } from "../../../src/core/cpu/cpuPlayer";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import { TACTICS } from "../../../src/core/cpu/tetraRating";
import type { RulePreset } from "../../../src/core/gameModes";
import { createMatch } from "../../../src/core/match";

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);
const { openerPercent } = TACTICS;
beforeAll(() => void (TACTICS.openerPercent = 25));
afterAll(() => void (TACTICS.openerPercent = openerPercent));

/** Enough to build a 4-wide and use it up. */
const OPENING = 35;

/** The length of every combo of a CPU that plays alone, without garbage. `cpuSeat` is the seat it thinks it has. */
function combos(level: CpuLevel, seed: number, { placements = OPENING, cpuSeat = 0, rulePreset = "modern" as RulePreset } = {}): number[] {
  const board = { gameMode: "tetra" as const, rulePreset };
  const match = createMatch({ matchType: "versus", seats: [{ board }] }, seed);
  const cpu = createCpu(board, level, seed, cpuSeat);
  const lengths: number[] = [];
  let combo = 0;
  for (let placed = 0; placed < placements && match.phase === "playing";) {
    const events = match.step([cpu.buttons(match.view(0))]);
    if (!events.some(({ type }) => type === "pieceLocked")) continue;
    placed++;
    const cleared = events.some(({ type }) => type === "linesCleared");
    if (!cleared && combo > 0) lengths.push(combo);
    combo = cleared ? combo + 1 : 0;
  }
  return combo > 0 ? [...lengths, combo] : lengths;
}

const isLong = (length: number) => length >= 6;
const opens = (...args: Parameters<typeof combos>) => combos(...args).some(isLong);

describe.each([4, 5] as const)("a level %i Tetra CPU", (level) => {
  test("opens some rounds with a 4-wide, but not most", () => {
    const opened = SEEDS.filter((seed) => opens(level, seed)).length;
    expect(opened).toBeGreaterThanOrEqual(2);
    expect(opened).toBeLessThanOrEqual(SEEDS.length / 2);
  });

  test("decides it for each seat", () => {
    expect(SEEDS.some((seed) => opens(level, seed) !== opens(level, seed, { cpuSeat: 1 }))).toBe(true);
  });

  test("builds no other one after it while no garbage comes", () => {
    const opened = SEEDS.filter((seed) => opens(level, seed)).slice(0, 2);
    for (const seed of opened) expect(combos(level, seed, { placements: 100 }).filter(isLong), `seed ${seed}`).toHaveLength(1);
  });

  test("never does it on Classic", () => {
    expect(SEEDS.filter((seed) => opens(level, seed, { rulePreset: "classic" }))).toEqual([]);
  });
});

test("levels below 4 never do it", () => {
  expect(SEEDS.filter((seed) => opens(3, seed))).toEqual([]);
});
