// What a tool can learn about a CPU's decisions, and that asking changes nothing.
import { describe, expect, test } from "vitest";
import { builtBoards, describeBoard, type BoardSetup } from "../../src/core/board";
import { Button } from "../../src/core/buttons";
import { createCpu, type CpuDecision } from "../../src/core/cpu/cpuPlayer";
import type { CpuLevel } from "../../src/core/cpu/levels";
import type { Playstyle } from "../../src/core/cpu/playstyles";
import { createMatch } from "../../src/core/match";
import { CpuAlone } from "../support/cpu";

const fusion = (start?: { rows: string[]; pieces?: string }): BoardSetup => ({ gameMode: "fusion", games: ["blob", "panel"], ...(start ? { start } : {}) });

interface Started {
  frame: number;
  decision: CpuDecision;
}

/** One CPU alone. Every decision it starts, updated once it has chosen. */
function watch(board: BoardSetup, level: CpuLevel, frames: number, playstyle?: Playstyle) {
  const decisions: Started[] = [];
  const cpu: CpuAlone = new CpuAlone(board, level, { ...(playstyle && { personality: { playstyle } }), observer: (decision) => decisions.push({ frame: cpu.match.roundFrame, decision }) });
  cpu.playFrames(frames);
  return { cpu, decisions };
}

const chosenOf = ({ options, chosen }: CpuDecision) => (chosen === null ? null : options[chosen]!);

describe.each([...builtBoards(), fusion()].map((board) => ({ board, name: describeBoard(board) })))("$name", ({ board }) => {
  test("a CPU that looks ahead tells its options and which one it took", () => {
    const { decisions } = watch(board, 4, 3000);
    const chosen = decisions.flatMap(({ decision }) => chosenOf(decision) ?? []);
    expect(chosen.length).toBeGreaterThan(10);
    for (const { options } of decisions.map(({ decision }) => decision)) {
      for (const { score, scoreKind } of options) expect(score === null).toBe(scoreKind === null);
    }
    if (board.gameMode === "panel") return;
    const placements = decisions.filter(({ decision }) => decision.chosen === 0 && decision.options[0]!.plan.kind === "place");
    expect(placements.length).toBeGreaterThan(10);
    const followed = placements.filter(({ decision }) => decision.options.some(({ ahead }) => ahead));
    expect(followed.length).toBeGreaterThan(10);
    for (const { decision: { options } } of followed) {
      // As far ahead as anyone got, nothing did better once the CPU's own preference is added, and nothing was clearly
      // better without it. Tetra also takes perfect clears and combos for what they send. It says so, and what is best
      // by these scores then comes second, if it isn't the same placement.
      const reached = Math.max(...options.map(({ ahead }) => ahead?.pieces ?? 0));
      const furthest = options.map(({ ahead, preference }) => (ahead?.pieces === reached ? { score: ahead.score, liked: ahead.score + preference! } : null));
      const best = furthest.slice(0, options[0]!.sequence ? 2 : 1).reduce((a, b) => (b && (!a || b.liked > a.liked) ? b : a), null)!;
      const others = furthest.filter((option) => option !== null);
      expect(best.liked).toBe(Math.max(...others.map(({ liked }) => liked)));
      expect(best.score).toBeGreaterThan(Math.max(...others.map(({ score }) => score)) - 4);
    }
  });

  test("a level without look-ahead has no look-ahead scores, and marks its mistakes", () => {
    const { decisions } = watch(board, 1, 6000);
    const all = decisions.map(({ decision }) => decision);
    expect(all.every(({ options }) => options.every(({ ahead }) => ahead === null))).toBe(true);
    const mistakes = all.filter(({ mistake }) => mistake);
    expect(mistakes.length).toBeGreaterThan(0);
    for (const { chosen } of mistakes) expect(chosen).toBeGreaterThan(0);
    for (const { chosen } of all.filter(({ mistake }) => !mistake)) expect(chosen ?? 0).toBe(0);
  });
});

describe("Tetra tells when it follows", () => {
  const rows = (count: number, row: string) => Array.from({ length: count }, () => row);
  const first = (start: { rows: string[]; pieces: string }, playstyle: Playstyle) => {
    const { cpu, decisions } = watch({ gameMode: "tetra", rulePreset: "modern", start }, 6, 30, playstyle);
    const { options } = decisions[0]!.decision;
    expect(options.slice(1).every(({ sequence }) => sequence === undefined)).toBe(true);
    return { cpu, sequence: options[0]!.sequence! };
  };

  test("a perfect clear, and what that sends", () => {
    const { cpu, sequence } = first({ rows: rows(4, "JJJJ......"), pieces: "OLJOLJT" }, "allClearer");
    // The gap has 24 cells.
    expect(sequence).toMatchObject({ kind: "perfectClear", pieces: 6 });
    cpu.playPieces(6);
    expect(cpu.of("linesCleared").at(-1)!.perfectClear).toBe(true);
    // The perfect clear alone sends 6 rows of 6 units. On the way, the CPU may still find a better one.
    expect(sequence.units).toBeGreaterThan(36);
    expect(cpu.of("attack").reduce((sum, { units }) => sum + units, 0)).toBeGreaterThanOrEqual(sequence.units);
  });

  test("a combo, and what that sends", () => {
    const { cpu, sequence } = first({ rows: [...rows(11, "JJJJJJ...."), "JJJJJJJJJ."], pieces: "JTOIZSLSTJIOZL" }, "fourWide");
    // One for the falling piece and one for each that shows, except the one that stays held.
    expect(sequence).toMatchObject({ kind: "combo", pieces: 5 });
    cpu.playPieces(5);
    expect(cpu.of("linesCleared").map(({ combo }) => combo)).toEqual([1, 2, 3, 4, 5]);
    // It counts on going on, so it expects more than these five send.
    expect(sequence.units).toBeGreaterThan(cpu.of("attack").reduce((sum, { units }) => sum + units, 0));
  });
});

test("Panel's raise and waiting have no score", () => {
  const { decisions } = watch({ gameMode: "panel", rulePreset: "modern" }, 4, 3000);
  const options = decisions.flatMap(({ decision }) => decision.options);
  const raises = options.filter(({ plan }) => String(plan.buttons) === "Raise");
  expect(raises.length).toBeGreaterThan(0);
  for (const option of raises) expect(option).toMatchObject({ score: null, scoreKind: null, ahead: null });
  expect(options.some(({ score }) => score !== null)).toBe(true);
});

describe("in Fusion", () => {
  // Moving the 1 on the right next to the other two clears a line, which neither piece can.
  const swappable = fusion({ rows: ["11.1...."], pieces: "gb yg gb yg" });

  test("a swap also comes with what it was compared with", () => {
    const [{ decision }] = watch(swappable, 2, 3).decisions as [Started];
    expect(decision.chosen).toBe(0);
    const swap = decision.options[0]!;
    expect(swap.plan).toEqual({ kind: "swap", x: 2, y: 0 });
    expect(swap.scoreKind).toBe("swap");
    expect(swap.score).toBeGreaterThan(0);
    // The board is empty afterwards, which rates 0.
    expect(swap.board).toEqual({ before: expect.any(Number), after: 0 });

    const { withoutHold, withHold } = decision.placements!;
    expect(withoutHold).toMatchObject({ plan: { kind: "place", first: null }, scoreKind: "placement", considered: true });
    expect(withHold).toMatchObject({ plan: { kind: "place", first: "hold" }, scoreKind: "placement", considered: true });
    const { withoutSwap, afterSwap } = swap.placementScores!;
    expect(withoutSwap).toBe(Math.max(withoutHold!.score!, withHold!.score!));
    expect(afterSwap).toBeGreaterThan(withoutSwap);
  });

  test("a swap that was turned down comes after the placements", () => {
    // Placed between the 1s, the red blob clears one more than the swap.
    const [{ decision }] = watch(fusion({ rows: ["11.1...."], pieces: "rg yb gb yg" }), 6, 30).decisions as [Started];
    expect(chosenOf(decision)!.plan.kind).toBe("place");
    const kinds = decision.options.map(({ plan }) => plan.kind);
    expect(kinds.lastIndexOf("place")).toBeLessThan(kinds.indexOf("swap"));
    const { withoutSwap, afterSwap } = decision.options.find(({ plan }) => plan.kind === "swap")!.placementScores!;
    expect(afterSwap).toBeLessThanOrEqual(withoutSwap);
  });

  test("a level that never swaps or holds shows what holding would have given", () => {
    const [{ decision }] = watch(swappable, 1, 3).decisions as [Started];
    expect(chosenOf(decision)!.plan.kind).toBe("place");
    expect(decision.placements!.withoutHold!.considered).toBe(true);
    expect(decision.placements!.withHold!.considered).toBe(false);
  });

  test("a level that holds has considered both", () => {
    const { decisions } = watch(fusion(), 3, 6000);
    const placing = decisions.filter(({ decision }) => decision.options[0]?.plan.kind === "place" && decision.placements!.withHold);
    expect(placing.length).toBeGreaterThan(5);
    for (const { decision: { placements } } of placing) {
      expect(placements).toMatchObject({ withHold: { considered: true }, withoutHold: { considered: true } });
    }
  });

  test("hold isn't offered while the rules don't allow it", () => {
    const match = createMatch({ matchType: "fusion", seats: [{ board: swappable }] }, 1);
    match.step([Button.Hold]);
    expect(match.view(0).hold!.available).toBe(false);
    const decisions: CpuDecision[] = [];
    createCpu(swappable, 1, 1, 0, (decision) => decisions.push(decision)).buttons(match.view(0));
    expect(decisions[0]!.placements).toMatchObject({ withoutHold: { considered: true }, withHold: null });
  });
});
