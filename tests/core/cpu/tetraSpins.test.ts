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
});

test("probe", () => {
  for (const level of LEVELS) for (const seed of [1,2,3]) {
    const p = play(level, [], "", 200, { seed, garbageEvery: 600 });
    const bad = p.places.filter((q) => q.planned !== q.locked);
    const spins = p.clears.filter((c) => c?.spin === "tSpin").map((c) => c!.lines);
    const kinds = p.clears.filter(Boolean).map((c) => (c!.spin === "none" ? "" : c!.spin[0]) + c!.lines).join(" ");
    console.log(level, seed, p.places.length, "routes", p.places.filter((q) => !q.straight).length, "bad", bad.length, JSON.stringify(bad.slice(0, 4)), "tsd", spins.length, kinds);
  }
});
