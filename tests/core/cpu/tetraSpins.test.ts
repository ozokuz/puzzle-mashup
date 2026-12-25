// #64: strong Tetra CPUs make T-spins on Modern, and reach places that a straight drop can't.
import { describe, expect, test } from "vitest";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import type { CpuDecision } from "../../../src/core/cpu/cpuPlayer";
import { CpuAlone, withoutOpening, type TetraClear } from "../../support/cpu";
import { printStack } from "../../support/drive";

const LEVELS: CpuLevel[] = [4, 5];

interface Played {
  /** What each placement cleared. */
  clears: (TetraClear | null)[];
  stack: string[];
  /** For each placement that was planned: where the plan wanted the piece, and where it locked. */
  places: { planned: string; locked: string; straight: boolean }[];
}

/** Lets a CPU play alone on Modern, with garbage units landing every so many frames if asked for. */
function play(level: CpuLevel, rows: string[], pieces: string, placements: number, { seed = 1, garbageEvery = 0 } = {}): Played {
  let decision: CpuDecision | undefined;
  const board = { gameMode: "tetra" as const, rulePreset: "modern" as const, start: { rows, pieces } };
  const cpu = new CpuAlone(board, level, { seed, garbageEvery, observer: (next) => (decision = next) });
  const played: Played = { clears: [], stack: [], places: [] };
  while (played.clears.length < placements && cpu.match.phase === "playing") {
    const { ghost } = cpu.view;
    const events = cpu.frame();
    if (!events.some(({ type }) => type === "pieceLocked")) continue;
    const clear = events.find((event) => event.type === "linesCleared") ?? null;
    played.clears.push(clear);
    if (decision && decision.chosen !== null) {
      const { x, y, spin, straight } = decision.options[decision.chosen]!.plan;
      // Only a hard drop locks a CPU's piece, so the ghost shows where. Turning on the same frame doesn't happen.
      const [left, bottom] = [Math.min(...ghost.map((c) => c.x)), Math.min(...ghost.map((c) => c.y))];
      played.places.push({
        planned: `${x},${y} ${clear ? spin : "none"}`,
        locked: `${left},${bottom} ${clear?.spin ?? "none"}`,
        straight: straight === true,
      });
    }
  }
  played.stack = printStack(cpu.view);
  return played;
}

/** Empty cells with a block somewhere above them. */
const holesIn = (stack: string[]) =>
  stack.flatMap((row, y) => [...row].filter((cell, x) => cell === "." && stack.slice(0, y).some((above) => above[x] !== "."))).length;

/** Clears that kept back-to-back going, streak by streak. */
function streaksOf(clears: TetraClear[]): TetraClear[][] {
  const streaks: TetraClear[][] = [];
  for (const clear of clears) {
    if (clear.backToBack === 1) streaks.push([]);
    if (clear.backToBack > 0) streaks.at(-1)!.push(clear);
  }
  return streaks;
}

/**
 * Enough for an average, because a single round can have few T-spins. Level 4 makes about 3.1 doubles in 100 placements,
 * close to what is asked for. Ten rounds average anything from 2 to 4, so it takes many more to tell.
 */
const ROUNDS: Partial<Record<CpuLevel, number>> = { 4: 100, 5: 10 };
/**
 * Since #105 clears take 20 frames, so the same placements take 10 to 20% longer. Garbage comes later by as much,
 * which is as much for every piece as before.
 */
const GARBAGE = { often: 700, seldom: 1000 };
const average = (numbers: number[]) => numbers.reduce((sum, number) => sum + number, 0) / numbers.length;

const hasBoth = (streak: TetraClear[]) => streak.some(({ lines }) => lines === 4) && streak.some(({ spin }) => spin === "tSpin");

const firstClear = ({ clears }: Played) => clears.find((clear) => clear !== null);

describe.each(LEVELS)("a level %i Tetra CPU on Modern", (level) => {
  test("fills a T-spin double slot with a T-spin", () => {
    const slot = ["..JJ......", "JJJ...JJJJ", "JJJJ.JJJJJ"];
    expect(firstClear(play(level, slot, "TOSZL", 2))).toMatchObject({ lines: 2, spin: "tSpin" });
  });

  test("fills a T-spin single slot with a T-spin", () => {
    // The bottom row lacks another block, so only the row above it clears.
    const slot = ["..JJ......", "JJJ...JJJJ", "JJJJ.JJJ.J"];
    expect(firstClear(play(level, slot, "TOSZL", 2))).toMatchObject({ lines: 1, spin: "tSpin" });
  });

  test("slides a piece under an overhang to repair a hole", () => {
    // The gap below the fifth column opens to the left. No straight drop fills it.
    const rows = ["....JJJJJJ", ".....JJJJJ"];
    expect(holesIn(play(level, rows, "IOTSZ", 2).stack)).toBe(0);
  });

  // A round that opens with a 4-wide has fewer of both.
  test("builds T-spin slots itself, and mixes T-spins and quads in one back-to-back streak", () => {
    const played = withoutOpening(() => Array.from({ length: ROUNDS[level]! }, (_, i) => i + 1).map((seed) => play(level, [], "", 100, { seed, garbageEvery: GARBAGE.seldom })));
    const rounds = played.map(({ clears }) => clears.filter((clear) => clear !== null));
    const doubles = rounds.flat().filter(({ spin, lines }) => spin === "tSpin" && lines === 2);
    expect(doubles.length / rounds.length).toBeGreaterThanOrEqual(3);
    // 0 for a round without such a streak. The owner set level 4's number: it averages about 3 over many rounds.
    const mixed = rounds.map((clears) => Math.max(0, ...streaksOf(clears).filter(hasBoth).map((streak) => streak.length)));
    expect(average(mixed)).toBeGreaterThanOrEqual(level === 4 ? 2.5 : 4);
  }, 300_000);

  test("brings every piece to the planned place, with the planned spin", () => {
    for (const seed of [1, 2, 3]) {
      const { places } = play(level, [], "", 150, { seed, garbageEvery: GARBAGE.often });
      expect(places.filter(({ straight }) => !straight).length, `seed ${seed}`).toBeGreaterThan(5);
      for (const { planned, locked } of places) expect(locked, `seed ${seed}`).toBe(planned);
    }
  });
});
