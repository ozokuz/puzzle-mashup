// #64: strong Tetra CPUs make T-spins on Modern, and reach places that a straight drop can't.
import { describe, expect, test } from "vitest";
import type { MatchEvent } from "../../../src/core/events";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import { createCpu, type CpuDecision } from "../../../src/core/cpu/cpuPlayer";
import { createMatch } from "../../../src/core/match";
import { printStack } from "../../support/drive";

const LEVELS: CpuLevel[] = [4, 5];
type Clear = Extract<MatchEvent, { type: "linesCleared" }>;

interface Played {
  /** What each placement cleared. */
  clears: (Clear | null)[];
  stack: string[];
  /** For each placement that was planned: where the plan wanted the piece, and where it locked. */
  places: { planned: string; locked: string; straight: boolean }[];
}

/** Lets a CPU play alone on Modern, with garbage units landing every so many frames if asked for. */
function play(level: CpuLevel, rows: string[], pieces: string, placements: number, { seed = 1, garbageEvery = 0 } = {}): Played {
  const board = { gameMode: "tetra" as const, rulePreset: "modern" as const, start: { rows, pieces } };
  const match = createMatch({ matchType: "versus", seats: [{ board }] }, seed);
  let decision: CpuDecision | undefined;
  const cpu = createCpu(board, level, seed, 0, (next) => (decision = next));
  const played: Played = { clears: [], stack: [], places: [] };
  while (played.clears.length < placements && match.phase === "playing") {
    const view = match.view(0);
    const buttons = cpu.buttons(view);
    const frame = match.roundFrame;
    const garbage = garbageEvery > 0 && frame % garbageEvery === 0 && frame > 0 ? [{ seat: 0, units: 12, frame }] : [];
    const events = match.step([buttons], garbage);
    if (!events.some(({ type }) => type === "pieceLocked")) continue;
    const clear = events.find((event) => event.type === "linesCleared") ?? null;
    played.clears.push(clear);
    if (decision && decision.chosen !== null) {
      const { x, y, spin, straight } = decision.options[decision.chosen]!.plan;
      // Only a hard drop locks a CPU's piece, so the ghost shows where. Turning on the same frame doesn't happen.
      const [left, bottom] = [Math.min(...view.ghost.map((c) => c.x)), Math.min(...view.ghost.map((c) => c.y))];
      played.places.push({
        planned: `${x},${y} ${clear ? spin : "none"}`,
        locked: `${left},${bottom} ${clear?.spin ?? "none"}`,
        straight: straight === true,
      });
    }
  }
  played.stack = printStack(match.view(0));
  return played;
}

/** Empty cells with a block somewhere above them. */
const holesIn = (stack: string[]) =>
  stack.flatMap((row, y) => [...row].filter((cell, x) => cell === "." && stack.slice(0, y).some((above) => above[x] !== "."))).length;

/** Clears that kept back-to-back going, streak by streak. */
function streaksOf(clears: Clear[]): Clear[][] {
  const streaks: Clear[][] = [];
  for (const clear of clears) {
    if (clear.backToBack === 1) streaks.push([]);
    if (clear.backToBack > 0) streaks.at(-1)!.push(clear);
  }
  return streaks;
}

const hasBoth = (streak: Clear[]) => streak.some(({ lines }) => lines === 4) && streak.some(({ spin }) => spin === "tSpin");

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

  test("builds T-spin slots itself, and mixes T-spins and quads in one back-to-back streak", () => {
    const rounds = [1, 2, 3].map((seed) => play(level, [], "", 100, { seed, garbageEvery: 900 }).clears.filter((clear) => clear !== null));
    const doubles = rounds.flat().filter(({ spin, lines }) => spin === "tSpin" && lines === 2);
    expect(doubles.length).toBeGreaterThanOrEqual(3 * rounds.length);
    const mixed = rounds.map((clears) => Math.max(...streaksOf(clears).filter(hasBoth).map((streak) => streak.length)));
    expect(Math.min(...mixed)).toBeGreaterThanOrEqual(4);
  });

  test("brings every piece to the planned place, with the planned spin", () => {
    for (const seed of [1, 2, 3]) {
      const { places } = play(level, [], "", 150, { seed, garbageEvery: 600 });
      expect(places.filter(({ straight }) => !straight).length, `seed ${seed}`).toBeGreaterThan(5);
      for (const { planned, locked } of places) expect(locked, `seed ${seed}`).toBe(planned);
    }
  });
});
