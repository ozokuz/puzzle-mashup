// #51: all earlier plans once more, in shares that can be repeated alone.
import { describe, expect, test } from "vitest";
import { combine } from "../../tools/playtest/combine";
import { join, splitRounds, type PlayedPart } from "../../tools/playtest/parts";
import { PLANS } from "../../tools/playtest/plans";
import type { PlaytestCase } from "../../tools/playtest/playRound";
import { roundTasks } from "../../tools/playtest/pool";
import type { ReportedRound } from "../../tools/playtest/report";
import { EARLIER_PLANS, FIRST_SEED, shareOf, SHARES } from "../../tools/playtest/step10";

const plan = PLANS["step-10"]!();
const share = (name: (typeof SHARES)[number]) => PLANS[`step-10-${name}`]!();
const planOf = ({ name }: PlaytestCase) => name.slice(0, name.indexOf(": "));

describe("the plan", () => {
  test("has every earlier plan that isn't a trial or a share of another", () => {
    const own = Object.keys(PLANS).filter((name) => !name.startsWith("step-10") && !/-(trial|settled|waiting)$/.test(name));
    expect([...EARLIER_PLANS].sort()).toEqual(own.sort());
  });

  test("repeats each of their cases with all of its rounds", () => {
    for (const name of EARLIER_PLANS) {
      const again = plan.filter((c) => planOf(c) === name);
      const strip = ({ firstSeed: _, ...rest }: PlaytestCase) => rest;
      expect(again.map((c) => strip({ ...c, name: c.name.slice(name.length + 2) }))).toEqual(PLANS[name]!().map(strip));
    }
    expect(new Set(plan.map(({ name }) => name)).size).toBe(plan.length);
  });

  test("uses seeds that no earlier plan or trial has, and other ones for each plan", () => {
    for (const [name, cases] of Object.entries(PLANS)) {
      if (!name.startsWith("step-10")) for (const c of cases()) expect(c.firstSeed + c.rounds).toBeLessThan(FIRST_SEED);
    }
    const ranges = EARLIER_PLANS.map((name) => {
      const own = plan.filter((c) => planOf(c) === name);
      return { first: Math.min(...own.map((c) => c.firstSeed)), last: Math.max(...own.map((c) => c.firstSeed + c.rounds - 1)) };
    });
    ranges.slice(1).forEach(({ first }, i) => expect(first).toBeGreaterThan(ranges[i]!.last));
  });

  test("keeps the seeds of a plan as far apart as they were", () => {
    for (const name of EARLIER_PLANS) {
      const before = PLANS[name]!();
      const moved = plan.filter((c) => planOf(c) === name).map((c, i) => c.firstSeed - before[i]!.firstSeed);
      expect(new Set(moved).size).toBe(1);
    }
  });
});

describe("its shares", () => {
  const seats = (test: PlaytestCase) => test.match.seats.map(({ board, otherBoards = [] }) => [board, ...otherBoards]);

  test("have every case once", () => {
    expect(SHARES.flatMap((name) => share(name)).map(({ name }) => name).sort()).toEqual(plan.map(({ name }) => name).sort());
    for (const name of SHARES) expect(share(name).length).toBeGreaterThan(0);
  });

  test("keep Fusion, Swap and Versus apart", () => {
    for (const { match } of share("fusion")) expect(match.matchType).toBe("fusion");
    for (const { match } of share("swap")) expect(match.matchType).toBe("swap");
    for (const name of ["versus", "balance"] as const) for (const { match } of share(name)) expect(match.matchType).toBe("versus");
    expect(new Set(share("balance").map(planOf))).toEqual(new Set(["balance"]));
  });

  // Written out here, so that a wrong list in the plan shows.
  test("have the four attacks with provisional percentages in one place", () => {
    const provisional = [["tetra", "capsule", "modern"], ["blob", "blob", "modern"], ["blob", "capsule", "modern"], ["capsule", "capsule", "classic"]];
    const happens = (test: PlaytestCase) => {
      const boards = seats(test);
      return provisional.some(([from, to, preset]) => boards.some((senders, a) => senders.some((s) => s.gameMode === from) &&
        boards.some((receivers, b) => a !== b && receivers.some((r) => r.gameMode === to && "rulePreset" in r && r.rulePreset === preset))));
    };
    expect(share("open").every(happens)).toBe(true);
    for (const name of SHARES) if (name !== "open") expect(share(name).some(happens)).toBe(false);
  });

  test("don't split a level step, because both seat orders belong together", () => {
    const shares = new Map<string, Set<string>>();
    for (const c of plan) {
      const step = /^(.*), higher in seat [12]$/.exec(c.name)?.[1];
      if (step) shares.set(step, (shares.get(step) ?? new Set()).add(shareOf(c)));
    }
    expect(shares.size).toBeGreaterThan(200);
    for (const own of shares.values()) expect(own.size).toBe(1);
  });

  test("give the whole plan again, each played in parts of its own", () => {
    const round = (c: PlaytestCase, seed: number): ReportedRound => ({ seed, outcome: "finished", winners: [0], frames: c.name.length, checksum: seed, seats: [] });
    const played = SHARES.map((name, i) => {
      const cases = share(name);
      const of = i + 2;
      const parts = Array.from({ length: of }, (_, at): PlayedPart => {
        const rounds: ReportedRound[][] = cases.map(() => []);
        for (const { test, seed } of splitRounds(cases, { number: at + 1, of })) rounds[test]!.push(round(cases[test]!, seed));
        // As read from a file.
        return JSON.parse(JSON.stringify({ plan: `step-10-${name}`, part: { number: at + 1, of }, cases, rounds })) as PlayedPart;
      });
      return join(parts);
    });
    const whole = combine("step-10", plan, played.reverse());
    expect(whole.rounds.flat()).toHaveLength(roundTasks(plan).length);
    whole.rounds.forEach((rounds, i) => expect(rounds.map(({ seed }) => seed)).toEqual(Array.from({ length: plan[i]!.rounds }, (_, at) => plan[i]!.firstSeed + at)));
  });
});
