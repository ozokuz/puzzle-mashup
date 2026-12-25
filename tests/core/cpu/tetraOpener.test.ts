// #65 and #90: Tetra CPUs whose playstyle is the 4-wide open every round with one, before any garbage comes.
import { describe, expect, test } from "vitest";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import type { Playstyle } from "../../../src/core/cpu/playstyles";
import { RULE_PRESETS, type RulePreset } from "../../../src/core/gameModes";
import { CpuAlone, type TetraClear } from "../../support/cpu";
import { printStack } from "../../support/drive";

interface Turn {
  clear: TetraClear | null;
  /** How many rows lack only their four blocks at a wall, the same one for all, once the piece has locked. */
  ready: number;
}

function readyRows(stack: string[]): number {
  const count = (pattern: RegExp) => stack.filter((row) => pattern.test(row)).length;
  return Math.max(count(/^\.{4}[^.]{6}$/), count(/^[^.]{6}\.{4}$/));
}

interface Situation {
  level: CpuLevel;
  rulePreset: RulePreset;
  playstyle?: Playstyle;
  /** Garbage units that arrive after so many placements. */
  garbage?: { after: number; units: number };
}

/** The first placements of a round that a CPU plays alone. */
function play({ level, rulePreset, playstyle = "fourWide", garbage }: Situation, seed: number, placements: number): Turn[] {
  const cpu = new CpuAlone({ gameMode: "tetra", rulePreset }, level, { seed, personality: { playstyle } });
  const turns: Turn[] = [];
  while (turns.length < placements && cpu.match.phase === "playing") {
    if (garbage && turns.length === garbage.after && cpu.view.waitingGarbage === 0) {
      cpu.match.step([0], [{ seat: 0, units: garbage.units, frame: cpu.match.roundFrame }]);
    }
    const [clear = null] = cpu.clears(1);
    turns.push({ clear, ready: readyRows(printStack(cpu.view)) });
  }
  return turns;
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const mostReady = (turns: Turn[]) => Math.max(0, ...turns.map(({ ready }) => ready));
const longestCombo = (turns: Turn[]) => Math.max(0, ...turns.map(({ clear }) => clear?.combo ?? 0));

describe.each(RULE_PRESETS.flatMap((rulePreset) => ([5, 6] as const).map((level) => ({ rulePreset, level }))))("a level $level Tetra CPU for 4-wides on $rulePreset", (own) => {
  test("begins its rounds by building many rows that lack only the 4-wide's blocks", () => {
    // An early perfect clear or a short combo may use up a few first.
    expect(SEEDS.filter((seed) => mostReady(play(own, seed, 30)) >= 6).length).toBeGreaterThanOrEqual(6);
  });

  // Classic shows one piece, so it gets few clears in a row there.
  test.runIf(own.rulePreset === "modern")("then clears them one after the other", () => {
    const longest = SEEDS.map((seed) => longestCombo(play(own, seed, 60)));
    expect(longest.filter((combo) => combo >= 6).length, longest.join()).toBeGreaterThanOrEqual(5);
  });

  test("gives it up when much garbage waits", () => {
    const garbage = { after: 12, units: 60 };
    for (const seed of SEEDS) {
      const turns = play({ ...own, garbage }, seed, 18).slice(garbage.after);
      expect(turns.some(({ clear }) => clear !== null), `seed ${seed}`).toBe(true);
    }
  });

  test("differs in that from the other playstyles", () => {
    expect(SEEDS.filter((seed) => mostReady(play({ ...own, playstyle: "quadBuilder" }, seed, 30)) >= 6)).toEqual([]);
  });
});
