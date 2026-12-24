// #37: the plan with 3 to 99 players, played in parts.
import { describe, expect, test } from "vitest";
import { describeBoard } from "../../src/core/board";
import { TARGETING_STRATEGIES } from "../../src/core/targeting";
import { scoringFor } from "../../src/core/room/series";
import { combine } from "../../tools/playtest/combine";
import { join, partOf, splitRounds, type PlayedPart } from "../../tools/playtest/parts";
import { PLANS } from "../../tools/playtest/plans";
import { roundTasks } from "../../tools/playtest/pool";
import { TROUBLES } from "../../tools/playtest/playRoom";
import type { ReportedRound } from "../../tools/playtest/report";

const plan = PLANS["step-7"]!();
const trial = PLANS["step-7-trial"]!();
const sizes = (cases: typeof plan) => [...new Set(cases.map(({ players }) => players.length))].sort((a, b) => a - b);

describe("the plan", () => {
  test("has 3, 4, 8 and 99 players in Versus and Fusion, offline and online", () => {
    for (const matchType of ["versus", "fusion"]) {
      const own = plan.filter(({ match }) => match.matchType === matchType);
      expect(sizes(own.filter(({ room }) => !room))).toEqual([3, 4, 8, 99]);
      expect(sizes(own.filter(({ room }) => room))).toEqual([3, 4, 8, 99]);
    }
  });

  test("gives every case a name of its own, a player per seat and people for every guest", () => {
    expect(new Set(plan.map(({ name }) => name)).size).toBe(plan.length);
    for (const { players, match, room, targeting } of plan) {
      expect(players).toHaveLength(match.seats.length);
      if (targeting) expect(targeting).toHaveLength(players.length);
      if (room) expect(room.hostPeople + room.guests.reduce((sum, { people }) => sum + people, 0)).toBeLessThanOrEqual(players.length);
    }
  });

  test("scores matches in every way, with everything going wrong in every online round", () => {
    const scorings = plan.flatMap(({ scoring, players }) => (scoring ? [scoringFor(scoring, players.length)] : []));
    const used = (of: (scoring: (typeof scorings)[number]) => unknown) => new Set(scorings.map(of).filter((value) => value !== undefined));
    expect(used(({ mode }) => mode)).toEqual(new Set(["firstTo", "placement"]));
    expect(used((s) => (s.mode === "placement" ? s.schedule : undefined))).toEqual(new Set(["playerCount", "curve15"]));
    expect(used((s) => (s.mode === "placement" ? s.end : undefined))).toEqual(new Set(["rounds", "points"]));
    expect(used((s) => (s.mode === "placement" ? s.tie : undefined))).toEqual(new Set(["tiebreak", "shared"]));
    const rooms = plan.flatMap(({ room }) => (room ? [room] : []));
    for (const { trouble } of rooms) expect(trouble).toEqual(TROUBLES);
    expect(new Set(rooms.map(({ eliminateAbsent }) => eliminateAbsent))).toEqual(new Set([true, false]));
  });

  test("compares strategies between equal CPUs, each as often in every seat and with every game", () => {
    const compared = plan.filter(({ compared: own }) => own?.what === "targeting");
    expect(sizes(compared)).toEqual([4, 8, 99]);
    for (const { players } of compared) expect(new Set(players.map((player) => JSON.stringify(player))).size).toBe(1);
    for (const where of new Set(compared.map(({ compared: own }) => own!.where))) {
      const own = compared.filter((c) => c.compared!.where === where);
      const seats = new Map<string, number>();
      const games = new Map<string, number>();
      for (const { targeting, match } of own) {
        targeting!.forEach((choice, seat) => {
          for (const [counts, key] of [[seats, `${choice} ${seat}`], [games, `${choice} ${describeBoard(match.seats[seat]!.board)}`]] as const) counts.set(key, (counts.get(key) ?? 0) + 1);
        });
        const each = TARGETING_STRATEGIES.map((strategy) => targeting!.filter((choice) => choice === strategy).length);
        expect(Math.max(...each) - Math.min(...each)).toBeLessThanOrEqual(targeting!.length % 4 === 0 ? 0 : 3);
      }
      expect([...seats.values()].every((count) => count === 1)).toBe(true);
      const perGame = new Map<string, Set<number>>();
      for (const [key, count] of games) perGame.set(key.slice(key.indexOf(" ")), (perGame.get(key.slice(key.indexOf(" "))) ?? new Set()).add(count));
      for (const counts of perGame.values()) expect(counts.size).toBe(1);
    }
  });

  test("has a trial of the same cases on other seeds", () => {
    expect(trial.map(({ name }) => name)).toEqual(plan.map(({ name }) => name));
    const seeds = (cases: typeof plan) => new Set(roundTasks(cases).map(({ seed }) => seed));
    const record = seeds(plan);
    expect([...seeds(trial)].filter((seed) => record.has(seed))).toEqual([]);
    expect(roundTasks(trial).length).toBeLessThan(roundTasks(plan).length / 3);
  });
});

describe("parts", () => {
  const played = (number: number, of: number, cases = trial): PlayedPart => {
    const rounds: ReportedRound[][] = cases.map(() => []);
    for (const { test, seed } of splitRounds(cases, { number, of })) rounds[test]!.push({ seed, outcome: "finished", winners: [0], frames: seed % 1000, checksum: seed, seats: [] });
    return { plan: "p", part: { number, of }, cases, rounds };
  };

  test("together have every round once, in any order", () => {
    const whole = join([played(1, 1)]);
    expect(join([played(3, 3), played(1, 3), played(2, 3)])).toEqual(whole);
    expect(whole.rounds.flat()).toHaveLength(roundTasks(trial).length);
  });

  test("aren't put together if one is missing, there twice or from another plan", () => {
    expect(() => join([played(1, 3), played(2, 3)])).toThrow("part 3 of 3 is missing");
    expect(() => join([played(1, 2), played(1, 2)])).toThrow("twice");
    expect(() => join([played(1, 2), played(2, 2, trial.slice(1))])).toThrow("other cases");
    expect(() => join([])).toThrow("no parts");
  });

  test("are read from the command line", () => {
    expect(partOf("2/4")).toEqual({ number: 2, of: 4 });
    for (const text of ["0/4", "5/4", "2", "a/b"]) expect(() => partOf(text)).toThrow("--part");
  });
});

describe("the plan in two halves, for CPUs that aren't final yet", () => {
  const settled = PLANS["step-7-settled"]!();
  const waiting = PLANS["step-7-waiting"]!();
  const played = (name: string, cases: typeof plan) => ({
    plan: name, cases,
    rounds: cases.map((c) => Array.from({ length: c.rounds }, (_, i): ReportedRound => ({ seed: c.firstSeed + i, outcome: "finished", winners: [0], frames: i, checksum: c.firstSeed + i, seats: [] }))),
  });

  test("has the whole plan's cases once, with the same seeds", () => {
    const own = [...settled, ...waiting];
    expect(own).toHaveLength(plan.length);
    for (const test of plan) expect(own).toContainEqual(test);
  });

  /** By hand from the matchup table, which goes by the receiver's preset. */
  const boardsOf = ({ match }: (typeof plan)[number]) => match.seats.map(({ board }) => describeBoard(board));
  const plays = (test: (typeof plan)[number], game: string) => boardsOf(test).some((board) => board.startsWith(`${game} `));
  const hasLowTetra = (test: (typeof plan)[number]) => boardsOf(test).some((board, seat) => board === "tetra modern" && [1, 2, 3].includes((test.players[seat] as { level?: number }).level ?? 0));
  const hasChangedMatchup = (test: (typeof plan)[number]) =>
    (boardsOf(test).includes("capsule modern") && plays(test, "tetra")) || (boardsOf(test).includes("tetra modern") && plays(test, "capsule"));

  test("keeps what #58 still changed for the second half: weak CPUs at Modern Tetra, and Modern Tetra with Capsule", () => {
    expect(settled.filter((test) => hasLowTetra(test) || hasChangedMatchup(test)).map(({ name }) => name)).toEqual([]);
    expect(waiting.filter((test) => !hasLowTetra(test) && !hasChangedMatchup(test)).map(({ name }) => name)).toEqual([]);
    expect(waiting.some((test) => hasLowTetra(test) && !hasChangedMatchup(test))).toBe(true);
    expect(waiting.some((test) => !hasLowTetra(test) && hasChangedMatchup(test))).toBe(true);
    expect(settled.some(({ match }) => match.matchType === "versus")).toBe(true);
  });

  test("gives the report of a single run, whichever half comes first", () => {
    const whole = played("step-7", plan);
    const halves = [played("step-7-waiting", waiting), played("step-7-settled", settled)];
    expect(combine("step-7", plan, halves)).toEqual(whole);
    expect(combine("step-7", plan, halves.reverse())).toEqual(whole);
  });

  test("isn't put together with a half missing, there twice or changed", () => {
    const [first, second] = [played("a", settled), played("b", waiting)];
    expect(() => combine("step-7", plan, [first])).toThrow("is missing");
    expect(() => combine("step-7", plan, [first, second, second])).toThrow("twice");
    expect(() => combine("step-7", plan, [first, played("b", waiting.map((c) => ({ ...c, firstSeed: c.firstSeed + 1 })))])).toThrow("isn't the one");
    expect(() => combine("step-7", plan, [first, second, played("c", trial.map((c) => ({ ...c, name: `other ${c.name}` })).slice(0, 1))])).toThrow("isn't in step-7");
  });
});
