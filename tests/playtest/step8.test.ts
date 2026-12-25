// #41: the step 8 plan, and what its report says about swaps and swap combos.
import { describe, expect, test } from "vitest";
import { CPU_LEVELS } from "../../src/core/cpu/levels";
import { boardsOf } from "../../src/core/swap";
import { DEFAULT_TUNING, matchupPercent, setMatchup, type GarbageGame, type GarbageReceiver, type MatchTuning } from "../../src/core/tuning";
import { combine } from "../../tools/playtest/combine";
import { PLANS } from "../../tools/playtest/plans";
import type { PlaytestCase } from "../../tools/playtest/playRound";
import { roundTasks } from "../../tools/playtest/pool";
import { CLOSE_STEPS } from "../../tools/playtest/step8";
import { buildReport, toMarkdown, type ReportedRound } from "../../tools/playtest/report";
import type { Counters } from "../../tools/playtest/stats";
import { boardsFor, gameSets, swapMatch } from "../../tools/playtest/swapSets";
import { compareSwaps } from "../../tools/playtest/swapUse";

const plan = PLANS["step-8"]!();
const trial = PLANS["step-8-trial"]!();
const gamesOf = ({ match }: PlaytestCase, seat = 0) => boardsOf(match.seats[seat]!).map(({ gameMode }) => gameMode);
const levelsOf = ({ players }: PlaytestCase) => players.map((player) => (player.kind === "cpu" ? player.level : 0));
/** The set of games and the seconds between swaps. */
const kindOf = (test: PlaytestCase) => `${gamesOf(test).sort().join("+")} ${test.match.swapFrames! / 60}`;
const everyKind = gameSets().flatMap((games) => [10, 30, 120].map((seconds) => `${[...games].sort().join("+")} ${seconds}`)).sort();
const kinds = (cases: PlaytestCase[]) => [...new Set(cases.map(kindOf))].sort();
const pairs = plan.filter(({ players }) => players.length === 2);

describe("the plan", () => {
  test("plays every set of games at 10, 30 and 120 seconds, on one computer and online", () => {
    expect(everyKind).toHaveLength(33);
    for (const level of CPU_LEVELS) expect(kinds(pairs.filter((test) => !test.link && levelsOf(test).every((own) => own === level))), `level ${level}`).toEqual(everyKind);
    expect(kinds(pairs.filter(({ players }) => players[0]!.kind === "random"))).toEqual(everyKind);
    const online = pairs.filter(({ link }) => link);
    for (const link of new Set(online.map((test) => JSON.stringify(test.link)))) expect(kinds(online.filter((test) => JSON.stringify(test.link) === link))).toEqual(everyKind);
    expect(new Set(online.map(({ link }) => link!.delay)).size).toBe(3);
  });

  test("compares each level with the one below at every set and interval, both ways around with the same boards", () => {
    const steps = pairs.filter((test) => levelsOf(test)[0] !== levelsOf(test)[1]);
    const rounds = new Map<string, number>();
    for (const test of steps) {
      expect(test.match.seats[0]).toEqual(test.match.seats[1]);
      const key = `${kindOf(test)}: ${levelsOf(test).join()}`;
      rounds.set(key, (rounds.get(key) ?? 0) + test.rounds);
    }
    expect(rounds.size).toBe(33 * 6 * 2);
    for (const kind of everyKind) for (const level of CPU_LEVELS.slice(1)) {
      const own = rounds.get(`${kind}: ${level},${level - 1}`)!;
      expect(own).toBeGreaterThanOrEqual(50);
      expect(rounds.get(`${kind}: ${level - 1},${level}`)).toBe(own);
    }
  });

  test("gives more rounds to every step that was close in the trial", () => {
    const rounds = new Map<number, number>();
    for (const test of pairs.filter((own) => levelsOf(own)[0]! > levelsOf(own)[1]!)) rounds.set(test.rounds * 2, (rounds.get(test.rounds * 2) ?? 0) + 1);
    const close = Object.entries(CLOSE_STEPS).map(([count, steps]) => [Number(count), steps.length] as const);
    expect(rounds).toEqual(new Map([...close, [100, 33 * 6 - close.reduce((sum, [, steps]) => sum + steps, 0)]]));
  });

  test("plays rounds of 3 to 99 players with every interval", () => {
    const crowds = plan.filter(({ players }) => players.length > 2);
    for (const seconds of [10, 30, 120]) {
      const own = crowds.filter(({ match }) => match.swapFrames === seconds * 60);
      expect([...new Set(own.map(({ players }) => players.length))].sort((a, b) => a - b)).toEqual([3, 4, 8, 12, 99]);
      for (const test of own.filter(({ players }) => players.length >= 12)) expect(new Set(test.match.seats.map((_, seat) => gamesOf(test, seat).sort().join())).size).toBe(11);
    }
  });

  test("gives every case a name of its own and a player per seat", () => {
    expect(new Set(plan.map(({ name }) => name)).size).toBe(plan.length);
    for (const { match, players } of plan) expect(players).toHaveLength(match.seats.length);
  });

  test("never plays the same round of a level step twice", () => {
    const seen = new Set<string>();
    for (const test of pairs.filter((own) => levelsOf(own)[0] !== levelsOf(own)[1])) {
      for (let seed = test.firstSeed; seed < test.firstSeed + test.rounds; seed++) {
        const key = `${kindOf(test)} ${levelsOf(test).sort().join()} ${seed}`;
        expect(seen.has(key), key).toBe(false);
        seen.add(key);
      }
    }
  });

  test("has a trial of the same cases on other seeds", () => {
    expect(trial.map(({ name }) => name)).toEqual(plan.map(({ name }) => name));
    const seeds = (cases: PlaytestCase[]) => new Set(roundTasks(cases).map(({ seed }) => seed));
    const record = seeds(plan);
    expect([...seeds(trial)].filter((seed) => record.has(seed))).toEqual([]);
    expect(roundTasks(trial).length).toBeLessThan(roundTasks(plan).length / 2);
  });
});

describe("the plan in two halves, for percentages that aren't final yet", () => {
  const settled = PLANS["step-8-settled"]!();
  const waiting = PLANS["step-8-waiting"]!();
  const percent = (tuning: MatchTuning, test: PlaytestCase) => test.match.seats.flatMap((own, seat) => test.match.seats.flatMap((other, i) => (i === seat ? [] :
    boardsOf(own).flatMap((from) => boardsOf(other).map((to) => matchupPercent(tuning, from.gameMode as GarbageGame, to as GarbageReceiver))))));

  test("keeps exactly the cases that a change of those percentages can touch for the second half, with the same seeds", () => {
    let changed = DEFAULT_TUNING;
    for (const [preset, sender, gameMode] of [["modern", "tetra", "capsule"], ["modern", "blob", "blob"], ["modern", "blob", "capsule"], ["classic", "capsule", "capsule"]] as const) {
      changed = setMatchup(changed, sender, { gameMode, rulePreset: preset }, 1);
    }
    const isLate = (test: PlaytestCase) => percent(changed, test).join() !== percent(DEFAULT_TUNING, test).join();
    expect(settled).toEqual(plan.filter((test) => !isLate(test)));
    expect(waiting).toEqual(plan.filter(isLate));
    expect(settled.length).toBeGreaterThan(0);
    expect(waiting.length).toBeGreaterThan(0);
  });

  test("gives the report of a single run", () => {
    const played = (name: string, cases: PlaytestCase[]) => ({
      plan: name, cases,
      rounds: cases.map((c) => Array.from({ length: c.rounds }, (_, i): ReportedRound => ({ seed: c.firstSeed + i, outcome: "finished", winners: [0], frames: 1, checksum: c.firstSeed + i, seats: [] }))),
    });
    expect(combine("step-8", plan, [played("b", waiting), played("a", settled)])).toEqual(played("step-8", plan));
    expect(() => combine("step-8", plan, [played("a", settled)])).toThrow("is missing");
  });
});

describe("the report on Swap", () => {
  const equal = (games: Parameters<typeof boardsFor>[0], seconds: number, level: 1 | 2 | 3 | 4 | 5, more: Partial<PlaytestCase> = {}): PlaytestCase => ({
    name: "equal", match: swapMatch([boardsFor(games, 0), boardsFor(games, 1)], seconds), players: [{ kind: "cpu", level }, { kind: "cpu", level }], rounds: 1, firstSeed: 1, ...more,
  });
  const round = (seconds: number, ...seats: Counters[]): ReportedRound => ({ seed: 1, outcome: "finished", winners: [0], checksum: 1, frames: seconds * 60, seats });

  const cases = [equal(["tetra", "blob"], 10, 3), equal(["tetra", "panel"], 10, 3)];
  const rounds = [
    [
      round(60, { "board swaps": 5, "swap combos: 25%": 3, "swap combos: 50%": 1, "longest swap combo": 50 }, { "board swaps": 5, "swap combos: 25%": 1, "topped out: blob": 1, "topped out within a second of a swap": 1 }),
      round(6, {}, { "topped out: tetra": 1 }),
      { ...round(1800, { "swap combos: 25%": 99 }, {}), outcome: "failed" as const },
    ],
    [round(30, { "board swaps": 2 }, { "board swaps": 2, "topped out: panel": 1 })],
  ];

  test("adds up finished rounds between equal CPUs by level and by set of games, whatever their order", () => {
    expect(compareSwaps(cases, rounds)).toEqual([
      { interval: 10, level: 3, rounds: 3, medianSeconds: 30, endedBeforeSwap: 1, withCombo: 1, combosPerMinute: 1.25, combos: [4, 1, 0, 0], toppedOut: 3, toppedOutAtSwap: 1 },
      { interval: 10, games: "blob + tetra", rounds: 2, medianSeconds: 60, endedBeforeSwap: 1, withCombo: 1, combosPerMinute: 1.82, combos: [4, 1, 0, 0], toppedOut: 2, toppedOutAtSwap: 1 },
      { interval: 10, games: "panel + tetra", rounds: 1, medianSeconds: 30, endedBeforeSwap: 0, withCombo: 0, combosPerMinute: 0, combos: [0, 0, 0, 0], toppedOut: 1, toppedOutAtSwap: 0 },
    ]);
    const text = toMarkdown(buildReport("p", [], [], [], [], compareSwaps(cases, rounds)));
    expect(text).toContain("| 3 | 10 s | 3 | 0:30 | 33% | 33% | 1.25 | 4 | 25% | 0% | 0% | 33% |");
  });

  test("leaves out other match types, unequal levels, online rounds and other players", () => {
    const link = { delay: 1, jitter: 1 };
    const others: PlaytestCase[] = [
      equal(["tetra", "blob"], 10, 3, { link }),
      equal(["tetra", "blob"], 10, 3, { players: [{ kind: "cpu", level: 3 }, { kind: "cpu", level: 2 }] }),
      equal(["tetra", "blob"], 10, 3, { players: [{ kind: "random" }, { kind: "random" }] }),
      equal(["tetra", "blob"], 10, 3, { match: { matchType: "versus", seats: [{ board: boardsFor(["tetra", "blob"], 0)[0]! }, { board: boardsFor(["tetra", "blob"], 0)[1]! }] } }),
    ];
    expect(compareSwaps(others, others.map(() => rounds[0]!))).toEqual([]);
    expect(toMarkdown(buildReport("p", []))).not.toContain("## Swap");
  });
});
