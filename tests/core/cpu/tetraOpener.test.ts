// #65: strong Tetra CPUs open a quarter of their Modern rounds with a 4-wide, before any garbage comes.
import { beforeAll, describe, expect, test } from "vitest";
import { createCpu, type CpuDecision } from "../../../src/core/cpu/cpuPlayer";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import type { RulePreset } from "../../../src/core/gameModes";
import { createMatch } from "../../../src/core/match";
import { withoutOpening, type TetraClear } from "../../support/cpu";
import { printStack } from "../../support/drive";

interface Situation {
  placements: number;
  /** The seat the CPU thinks it has. */
  seat?: number;
  rulePreset?: RulePreset;
  /** Garbage units that arrive after so many placements. */
  garbage?: { after: number; units: number };
}

interface Turn {
  clear: TetraClear | null;
  /** How many rows lack only their four blocks at a wall, the same one for all, once the piece has locked. */
  ready: number;
  /** The stack and the garbage that waits, in rows, when the CPU decided. */
  height: number;
  /** Whether a CPU that never opens with a 4-wide would have placed the piece in the same way on this board. */
  asUsual: boolean;
}

function readyRows(stack: string[]): number {
  const count = (pattern: RegExp) => stack.filter((row) => pattern.test(row)).length;
  return Math.max(count(/^\.{4}[^.]{6}$/), count(/^[^.]{6}\.{4}$/));
}

/** A CPU that plays alone, beside one that looks at the same boards and never opens with a 4-wide. */
function play(level: CpuLevel, seed: number, { placements, seat = 0, rulePreset = "modern", garbage }: Situation): Turn[] {
  const board = { gameMode: "tetra" as const, rulePreset };
  const match = createMatch({ matchType: "versus", seats: [{ board }] }, seed);
  const decisions: { own?: CpuDecision; usual?: CpuDecision } = {};
  let height = 0;
  const cpu = createCpu(board, level, seed, seat, (decision) => {
    decisions.own = decision;
    const { incoming } = match.view(0);
    height = printStack(match.view(0)).length + incoming.reduce((rows, { shape }) => rows + shape.height, 0);
  });
  const usual = withoutOpening(() => createCpu(board, level, seed, seat, (decision) => (decisions.usual = decision)));
  const best = (decision?: CpuDecision) => JSON.stringify(decision?.options[0]?.plan);
  const turns: Turn[] = [];
  let isSent = false;
  while (turns.length < placements && match.phase === "playing") {
    const view = match.view(0);
    const buttons = cpu.buttons(view);
    withoutOpening(() => usual.buttons(view));
    const isDue = garbage !== undefined && !isSent && turns.length === garbage.after;
    if (isDue) isSent = true;
    const events = match.step([buttons], isDue ? [{ seat: 0, units: garbage.units, frame: match.roundFrame }] : []);
    if (!events.some(({ type }) => type === "pieceLocked")) continue;
    const clear = events.find((event) => event.type === "linesCleared") ?? null;
    turns.push({ clear, ready: readyRows(printStack(match.view(0))), height, asUsual: best(decisions.own) === best(decisions.usual) });
  }
  return turns;
}

const ROUNDS = 100;
const seeds = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

/** Enough pieces to tell a 4-wide from a stack for quads. */
const BEGINNING = 4;
const opens = (level: CpuLevel, seed: number, situation: Partial<Situation> = {}) =>
  play(level, seed, { placements: BEGINNING, ...situation }).some(({ asUsual }) => !asUsual);

/** The placement after which the first combo of 2 or more is over. */
function endOfCombo(turns: Turn[]): number {
  const begun = turns.findIndex(({ clear }) => (clear?.combo ?? 0) >= 2);
  const over = turns.findIndex(({ clear }, i) => i > begun && clear === null);
  return begun < 0 || over < 0 ? turns.length : over + 1;
}
const longestCombo = (turns: Turn[]) => Math.max(...turns.map(({ clear }) => clear?.combo ?? 0));

describe.each([4, 5] as const)("a level %i Tetra CPU", (level) => {
  let opened: number[] = [];
  let someOpened: number[] = [];
  beforeAll(() => {
    opened = seeds(ROUNDS).filter((seed) => opens(level, seed));
    someOpened = opened.slice(0, 5);
  }, 60_000);

  test("opens about a quarter of its rounds with a 4-wide", () => {
    expect(opened.length).toBeGreaterThanOrEqual(ROUNDS * 0.15);
    expect(opened.length).toBeLessThanOrEqual(ROUNDS * 0.35);
  });

  test("decides it for each seat", () => {
    expect(seeds(16).some((seed) => opens(level, seed) !== opens(level, seed, { seat: 1 }))).toBe(true);
  });

  test("builds many rows that lack only the 4-wide's blocks, and then clears them with a long combo", () => {
    const wentThrough = someOpened.filter((seed) => {
      const turns = play(level, seed, { placements: 60 });
      const opening = turns.slice(0, endOfCombo(turns));
      return Math.max(...opening.map(({ ready }) => ready)) >= 6 && longestCombo(opening) >= 6;
    });
    // An early perfect clear or a short combo may use up the others first.
    expect(wentThrough.length).toBeGreaterThan(someOpened.length / 2);
  });

  test("plays as usual once its combo is over, and opens no other 4-wide", () => {
    const placed = opened.slice(0, 10).map((seed) => {
      const turns = play(level, seed, { placements: 75 });
      const after = turns.slice(endOfCombo(turns));
      expect(after.every(({ asUsual }) => asUsual), `seed ${seed}`).toBe(true);
      return after.length;
    });
    // On average, because a combo now and then begins late.
    expect(placed.reduce((sum, count) => sum + count, 0) / placed.length).toBeGreaterThan(30);
  });

  test.each([
    { danger: "much garbage waits", garbage: { after: 12, units: 60 } },
    { danger: "some garbage pushes a high stack past the height limit", garbage: { after: 16, units: 36 } },
  ])("gives it up for good when $danger", ({ garbage }) => {
    let given = 0;
    for (const seed of someOpened) {
      const turns = play(level, seed, { placements: 45, garbage });
      const tooHigh = turns.findIndex(({ height }) => height > 15);
      // Its stack was low, because of an early perfect clear.
      if (tooHigh < 0) continue;
      given++;
      expect(tooHigh, `seed ${seed}`).toBeLessThan(endOfCombo(turns));
      expect(turns.slice(0, tooHigh).some(({ asUsual }) => !asUsual), `seed ${seed}`).toBe(true);
      expect(turns.slice(tooHigh).every(({ asUsual }) => asUsual), `seed ${seed}`).toBe(true);
    }
    expect(given).toBeGreaterThanOrEqual(3);
  });

  test("never does it on Classic", () => {
    expect(seeds(16).filter((seed) => opens(level, seed, { rulePreset: "classic" }))).toEqual([]);
  });
});

test("levels below 4 never do it", () => {
  expect(seeds(16).filter((seed) => opens(3, seed))).toEqual([]);
});
