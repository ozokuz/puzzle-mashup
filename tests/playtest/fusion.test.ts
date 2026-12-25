// #45: the step 9 plan, what it counts in Fusion, and how a plan is played in parts.
import { expect, test } from "vitest";
import type { FusionBoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { Button } from "../../src/core/buttons";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import type { MatchEvent } from "../../src/core/events";
import type { GameMode } from "../../src/core/gameModes";
import { createMatch } from "../../src/core/match";
import { compareLengths, comparePlay, FusionUse, fusionMarkdown } from "../../tools/playtest/fusionUse";
import { join, partOf, splitRounds } from "../../tools/playtest/parts";
import { chooseCases, PLANS } from "../../tools/playtest/plans";
import { playRound, type PlaytestCase } from "../../tools/playtest/playRound";
import { summarize, type ReportedRound } from "../../tools/playtest/report";
import type { Counters } from "../../tools/playtest/stats";

/** Presses one button after another, each for a frame, and counts what a tool would. */
function count(pieces: string, presses: number[], rows: string[] = []): Counters {
  const board: FusionBoardSetup = { gameMode: "fusion", games: ["tetra", "blob"], start: { rows, pieces } };
  const match = createMatch({ matchType: "fusion", seats: [{ board }] }, 1);
  const counters: Counters = {};
  const use = new FusionUse();
  let before: BoardView = match.view(0);
  const frame = (buttons: number) => {
    const events = match.step([buttons]).filter((event): event is MatchEvent & { seat: number } => "seat" in event);
    const after = match.view(0);
    use.count(counters, before, after, events);
    before = after;
  };
  for (const button of presses) {
    frame(button);
    frame(0);
    while (before.falling.length === 0) frame(0);
  }
  return counters;
}

test("fillers and shifters are counted when they lock, a shifter with the shape it has then", () => {
  expect(count("+rg *T/rg O", [Button.HardDrop, Button.ChangeShifter, Button.HardDrop, Button.HardDrop])).toMatchObject({
    "fillers placed": 1, "shifters placed": 1, "shifter changes": 1, "shifters placed changed": 1, "shifters placed as: blob": 1,
  });
  const unchanged = count("*T/rg O O", [Button.HardDrop, Button.HardDrop]);
  expect(unchanged).toMatchObject({ "shifters placed": 1, "shifters placed as: tetra": 1 });
  expect(unchanged).not.toHaveProperty("shifters placed changed");
});

test("a shifter in hold is counted once it is placed, and held helpers are counted apart", () => {
  expect(count("*T/rg O O", [Button.Hold, Button.HardDrop])).toEqual({ "shifters held": 1 });
  expect(count("*T/rg O O", [Button.ChangeShifter, Button.Hold, Button.HardDrop, Button.Hold, Button.HardDrop])).toMatchObject({
    "shifters held": 1, "shifters placed": 1, "shifters placed changed": 1,
  });
});

test("held and dropped on the same frame, the piece that comes in is the one that locks", () => {
  expect(count("O +rg O", [Button.Hold | Button.HardDrop])).toMatchObject({ "fillers placed": 1 });
});

test("a clear made while a helper settles counts as that helper's", () => {
  // The filler makes four red blobs.
  expect(count("+r O O", [Button.HardDrop], ["...rrr.."])).toMatchObject({ "fillers placed": 1, "fillers that cleared": 1 });
  expect(count("O +r O", [Button.HardDrop], ["...rrr.."])).not.toHaveProperty("fillers that cleared");
});

test("play adds up over both seats and levels, with every chain counted once by its longest link", () => {
  const cases = [equal(["tetra", "blob"], 4), equal(["tetra", "blob"], 6), equal(["tetra", "blob"], 1)];
  const seat = (counters: Counters) => ({ label: "", wins: 0, totals: counters });
  const totals = [
    // Of 10 chains 4 went on to a second link, and 1 of those to a third.
    [{ pieces: 80, "fillers placed": 8, "links: 1": 10, "links: 2": 4, "links: 3": 1, "longest chain": 3 }, { pieces: 20, "shifters placed": 8, "shifters placed changed": 2 }],
    [{ pieces: 100, "links: 1": 2 }, { "shifters that cleared": 4 }],
    [{ pieces: 1000 }, { pieces: 1000 }],
  ];
  const summaries = cases.map((c, i) => ({ ...summarize(c, lasting(1)), seats: totals[i]!.map(seat) }));
  expect(comparePlay(cases, summaries)).toEqual([{
    board: "fusion tetra+blob", pieces: 200, fillers: { placed: 8, cleared: 0 }, shifters: { placed: 8, cleared: 4, changed: 2 },
    chains: [8, 3, 1, 0, 0], longest: 3, swaps: 0,
  }]);
});

const plan = PLANS["step-9"]!();
const setsOf = (cases: PlaytestCase[]) => new Set(cases.flatMap((c) => c.match.seats.map(({ board }) => (board as FusionBoardSetup).games.join("+"))));

test("the plan has every combination between equal CPUs, at every level step, with random buttons and online", () => {
  const cpus = plan.filter(({ players }) => players.every(({ kind }) => kind === "cpu"));
  const levelsOf = (c: PlaytestCase) => c.players.map((p) => (p.kind === "cpu" ? p.level : 0));
  for (const level of CPU_LEVELS) expect(setsOf(cpus.filter((c) => c.players.length === 2 && levelsOf(c).every((own) => own === level))).size).toBe(11);
  for (const higher of CPU_LEVELS.slice(1)) {
    for (const order of [[higher, higher - 1], [higher - 1, higher]]) {
      expect(setsOf(cpus.filter((c) => levelsOf(c).join() === order.join())).size).toBe(11);
    }
  }
  expect(setsOf(plan.filter(({ link }) => link)).size).toBe(11);
  expect(setsOf(plan.filter(({ players }) => players[0]!.kind === "random")).size).toBe(11);
  expect(plan.some(({ players }) => players.length === 99)).toBe(true);
  expect(new Set(plan.map(({ name }) => name)).size).toBe(plan.length);
});

test("the trial plays the same cases on seeds of its own", () => {
  const trial = PLANS["step-9-trial"]!();
  const seeds = (cases: PlaytestCase[]) => cases.flatMap((c) => [c.firstSeed, c.firstSeed + c.rounds - 1]);
  expect(trial.map(({ name }) => name)).toEqual(plan.map(({ name }) => name));
  expect(Math.max(...seeds(plan))).toBeLessThan(Math.min(...seeds(trial)));
});

const equal = (games: GameMode[], level: CpuLevel): PlaytestCase => {
  const board: FusionBoardSetup = { gameMode: "fusion", games };
  return { name: `${games.join("+")} ${level}`, match: { matchType: "fusion", seats: [{ board }, { board }] }, players: [{ kind: "cpu", level }, { kind: "cpu", level }], rounds: 1, firstSeed: 1 };
};
const lasting = (...minutes: number[]): ReportedRound[] => minutes.map((m, i) => ({ seed: i + 1, outcome: "finished", frames: m * 3600, winners: [0], seats: [{}, {}], checksum: 0 }));

test("lengths are judged over levels 4 to 6 together, for the same combination on both sides", () => {
  const cases = [equal(["tetra", "blob"], 1), equal(["tetra", "blob"], 4), equal(["tetra", "blob"], 5), equal(["tetra", "blob"], 6), equal(["blob", "panel"], 4)];
  const [first, second] = compareLengths(cases, [lasting(20, 20, 20), lasting(1, 2, 3), lasting(4, 4, 9), lasting(6, 6, 9), lasting(1, 6, 9)]);
  expect(first).toMatchObject({ board: "fusion tetra+blob", rounds: 9, seconds: 240, meetsLength: true });
  expect(first!.levels.map(({ level, seconds }) => [level, seconds])).toEqual([[1, 1200], [4, 120], [5, 240], [6, 360]]);
  expect(second).toMatchObject({ rounds: 3, seconds: 360, meetsLength: false });
  expect(fusionMarkdown([first!, second!], []).join("\n")).toContain("**missed**");
});

test("a round over the limit counts with the time it had", () => {
  const over = lasting(1, 2, 30, 30, 30).map((round) => ({ ...round, outcome: round.frames > 100_000 ? "overLimit" as const : "finished" as const }));
  expect(compareLengths([equal(["tetra", "blob"], 4)], [over])[0]).toMatchObject({ rounds: 5, seconds: 1800, meetsLength: false });
});

test("a real round reports them", () => {
  const [test] = chooseCases(plan, { case: "fusion tetra+panel vs fusion tetra+panel, CPU level 5", rounds: "1" });
  const round = playRound(test!, 1);
  expect(round.outcome).toBe("finished");
  const [counters] = round.seats;
  expect(counters!["fillers placed"]).toBeGreaterThan(0);
  expect(counters!["shifters placed"]).toBeGreaterThan(0);
});

test("parts share out every round once, and together give what one run gives", () => {
  const cases = [{ ...equal(["tetra", "blob"], 3), rounds: 5 }, { ...equal(["blob", "panel"], 3), rounds: 4 }];
  const play = (tasks: { test: number; seed: number }[]) =>
    cases.map((_, own) => tasks.filter(({ test }) => test === own).map(({ seed }): ReportedRound => ({ ...lasting(seed)[0]!, seed })));
  const parts = [1, 2, 3].map((number) => {
    const part = partOf(`${number}/3`);
    return { plan: "p", part, cases, rounds: play(splitRounds(cases, part)) };
  });
  const joined = join([parts[2]!, parts[0]!, parts[1]!]);
  expect(joined.rounds.map((rounds) => rounds.map(({ seed }) => seed))).toEqual([[1, 2, 3, 4, 5], [1, 2, 3, 4]]);
  expect(summarize(cases[0]!, joined.rounds[0]!).rounds).toBe(5);

  expect(() => join(parts.slice(1))).toThrow("part 1 of 3 is missing");
  expect(() => join([...parts, parts[0]!])).toThrow("twice");
  expect(() => join([parts[0]!, parts[1]!, { ...parts[2]!, cases: cases.slice(1) }])).toThrow("other cases");
  expect(() => join([parts[0]!, parts[1]!, { ...parts[2]!, rounds: [[], []] }])).toThrow("rounds");
  for (const wrong of ["0/3", "4/3", "2", "a/b"]) expect(() => partOf(wrong)).toThrow("--part");
});
