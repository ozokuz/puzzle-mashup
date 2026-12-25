// #40: the playtest plays Swap: its players, its checks, its counters and its cases.
import { describe, expect, test } from "vitest";
import type { BoardView, SwapView } from "../../src/core/boardView";
import { CPU_LEVELS } from "../../src/core/cpu/levels";
import type { MatchEvent } from "../../src/core/events";
import { createMatch } from "../../src/core/match";
import { compareMatchups } from "../../tools/playtest/balance";
import { checkFrame } from "../../tools/playtest/invariants";
import { PLANS, swapLevels } from "../../tools/playtest/plans";
import { playRound, type PlaytestCase } from "../../tools/playtest/playRound";
import type { PlayerSpec } from "../../tools/playtest/players";
import { buildReport, compareLevels, summarize, type ReportedRound } from "../../tools/playtest/report";
import { countSwap, type Counters } from "../../tools/playtest/stats";
import { boardsFor, gameSets, swapMatch } from "../../tools/playtest/swapSets";
import { SwapDriver } from "../support/swap";

const everyGame = gameSets().at(-1)!;
const caseOf = (seconds: number, ...players: PlayerSpec[]): PlaytestCase => ({
  name: "swap", match: swapMatch(players.map((_, i) => boardsFor(everyGame, i)), seconds), players, rounds: 1, firstSeed: 1,
});

describe("players", () => {
  test("a scripted player plays each of its boards, and outlasts a random one", () => {
    const result = playRound(caseOf(10, { kind: "scripted", mistakes: 0, thinkFrames: 8 }, { kind: "random" }), 1);
    expect(result.problem?.message).toBeUndefined();
    expect(result.winners).toEqual([0]);

    const alone = playRound(caseOf(10, { kind: "scripted", mistakes: 0, thinkFrames: 8 }), 1, { frameLimit: 2400 });
    for (const game of everyGame) expect(alone.seats[0]![`placements: ${game}`], game).toBeGreaterThan(3);
  });

  test("CPUs end a round, which replays the same", () => {
    const result = playRound(caseOf(10, { kind: "cpu", level: 2 }, { kind: "cpu", level: 5 }), 1);
    expect(result.problem?.message).toBeUndefined();
    expect(result.outcome).toBe("finished");
    expect(result.seats[0]!["board swaps"]).toBe(Math.floor((result.frames - 1) / 600));
  });
});

/** The next frame's view and events, after the round has been played up to this frame. */
function frameOf(roundFrame: number): { before: BoardView; after: BoardView; events: MatchEvent[] } {
  const match = createMatch(swapMatch([boardsFor(everyGame, 0)], 10), 1);
  while (match.roundFrame < roundFrame) match.step([0]);
  const before = match.view(0);
  const events = match.step([0]);
  return { before, after: match.view(0), events };
}
const withSwap = (view: BoardView, change: Partial<SwapView>): BoardView => ({ ...view, swap: { ...view.swap!, ...change } });

describe("checks", () => {
  test("a swap comes on its frame and goes to the next board", () => {
    const { before, after, events } = frameOf(600);
    expect(() => checkFrame(before, after, events)).not.toThrow();
    // As if it had come one frame early.
    expect(() => checkFrame(withSwap(before, { framesLeft: 1 }), after, events)).toThrow("swap");
    const usual = frameOf(599);
    expect(() => checkFrame(usual.before, usual.after, usual.events)).not.toThrow();
    // As if it hadn't come.
    expect(() => checkFrame(withSwap(usual.before, { framesLeft: 0 }), usual.after, usual.events)).toThrow("swap");
    expect(() => checkFrame(usual.before, withSwap(usual.after, { framesLeft: 200 }), usual.events)).toThrow("swap");
  });

  test("no piece comes into play on a board that was left", () => {
    const { before, after, events } = frameOf(300);
    const others = before.swap!.others.map((other, i) => (i === 0 ? { ...other, falling: [] } : other));
    expect(() => checkFrame(withSwap(before, { others }), after, events)).toThrow("left");
  });

  test("a swap combo is 25% to double and lasts 5 seconds", () => {
    const { before, after, events } = frameOf(300);
    for (const combo of [{ bonusPercent: 125, framesLeft: 10 }, { bonusPercent: 30, framesLeft: 10 }, { bonusPercent: 25, framesLeft: 301 }]) {
      expect(() => checkFrame(before, withSwap(after, { combo }), events)).toThrow("combo");
    }
  });
});

describe("counters", () => {
  const view = (active: number, framesLeft: number, combo: SwapView["combo"]): BoardView =>
    withSwap(frameOf(0).after, { active, framesLeft, combo });
  const countAll = (steps: [BoardView, BoardView, MatchEvent[]][]) => {
    const counters: Counters = {};
    for (const step of steps) countSwap(counters, ...step);
    return counters;
  };

  test("swap combos are counted by how far they got", () => {
    const combo = (bonusPercent: number) => view(0, 100, { bonusPercent, framesLeft: 300 });
    const none = view(0, 100, null);
    expect(countAll([[none, combo(25), []], [combo(25), combo(50), []], [combo(50), combo(50), []], [combo(50), none, []], [none, combo(25), []]]))
      .toEqual({ "swap combos: 25%": 2, "swap combos: 50%": 1, "longest swap combo": 50 });
    // Two clears on one frame.
    expect(countAll([[none, combo(50), []]])).toEqual({ "swap combos: 25%": 1, "swap combos: 50%": 1, "longest swap combo": 50 });
    // One ran out just as the next began.
    expect(countAll([[combo(75), combo(25), []]])).toEqual({ "swap combos: 25%": 1, "longest swap combo": 25 });
  });

  test("what happens counts for the game of its board", () => {
    // Boards in order: Tetra, Blob, Capsule, Panel. The second one is active.
    const swap = new SwapDriver([boardsFor(everyGame, 0)], 600);
    swap.frames(650);
    const now = swap.view();
    const events: MatchEvent[] = [
      { type: "attack", units: 12, seat: 0, board: 0 },
      { type: "garbageLanded", units: 5, seat: 0, board: 1 },
      { type: "linesCleared", seat: 0, board: 0 } as MatchEvent,
      { type: "toppedOut", seat: 0, board: 1 },
    ];
    expect(countAll([[now, now, events]])).toEqual({
      "attack: tetra": 12, "garbage landed: blob": 5, "clears on a board that was left": 1, "topped out: blob": 1, "topped out within a second of a swap": 1,
    });
  });
});

describe("reports", () => {
  const round = (seed: number, winner: number): ReportedRound => ({ seed, outcome: "finished", winners: [winner], checksum: 1, frames: 6000, seats: [{}, {}] });

  test("CPU levels are compared by the whole set of boards and the interval", () => {
    const cases = [...swapLevels(boardsFor(["tetra", "blob"], 0), 30, 40), ...swapLevels(boardsFor(["tetra", "panel"], 0), 10, 40)];
    const summaries = cases.map((c) => summarize(c, Array.from({ length: c.rounds }, (_, i) => round(i, 0))));
    const steps = compareLevels(cases, summaries);
    expect(steps).toHaveLength(12);
    expect(steps[0]).toMatchObject({ board: "tetra classic + blob modern every 30 s", higher: 1, lower: 0, decided: 40, wins: 20 });
    expect(steps[6]!.board).toBe("tetra classic + panel modern every 10 s");
    expect(buildReport("p", summaries, steps).cases[0]!.seats[0]!.label).toBe("tetra classic + blob modern (CPU level 1)");
  });

  test("Swap rounds never count towards the balance of Versus", () => {
    const cases = ([4, 5, 6] as const).map((level): PlaytestCase => ({
      ...caseOf(30), match: swapMatch([boardsFor(["tetra", "blob"], 0), boardsFor(["tetra", "blob"], 0)], 30), players: [{ kind: "cpu", level }, { kind: "cpu", level }],
    }));
    expect(compareMatchups(cases, cases.map(() => Array.from({ length: 100 }, (_, i) => round(i, 0))))).toEqual([]);
  });

  test("the swap plan has every set of games at every level", () => {
    const names = PLANS.swap!().map(({ name }) => name);
    for (const games of gameSets()) for (const level of CPU_LEVELS) {
      const own = names.filter((name) => name.endsWith(`CPU level ${level}`) && games.every((game) => name.includes(game)));
      expect(own.length, `${games.join()} ${level}`).toBeGreaterThan(0);
    }
    expect(new Set(names).size).toBe(names.length);
  });
});
