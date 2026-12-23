import { existsSync, readFileSync, rmSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import { builtBoards } from "../../src/core/board";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { testDeterminism } from "../support/determinism";
import { playRandomly } from "../support/randomPlay";

const setups = builtBoards().flatMap((board) =>
  [1, 3].map((seats): [string, MatchSetup] => [
    `${seats} × ${board.gameMode} ${board.rulePreset}`,
    { matchType: "versus", seats: Array.from({ length: seats }, () => ({ board })) },
  ]),
);
const first = setups[0]![1];

testDeterminism(setups);

test("one seat's checksum doesn't depend on the other seats' inputs", () => {
  const setup = { ...first, seats: [first.seats[0]!, first.seats[0]!] };
  const quiet = createMatch(setup, 9);
  const busy = createMatch(setup, 9);
  for (let i = 0; i < 300; i++) {
    quiet.step([i % 5, 0]);
    busy.step([i % 5, i % 7]);
  }
  expect(busy.checksum(0)).toBe(quiet.checksum(0));
  expect(busy.checksum(1)).not.toBe(quiet.checksum(1));
});

test("different seeds give different matches", () => {
  const checksums = [1, 2, 3, 4].map((seed) => createMatch(first, seed).checksum());
  expect(new Set(checksums).size).toBe(4);
});

test("a failing random run reports its setup and seed and saves its inputs", () => {
  let message = "";
  try {
    playRandomly(first, 42, 100, (m) => {
      if (m.roundFrame === 10) throw new Error("deliberate");
    });
  } catch (error) {
    message = (error as Error).message;
  }
  expect(message).toContain("deliberate");
  expect(message).toContain("seed 42");
  expect(message).toContain(JSON.stringify(first));
  const file = /saved to (.*)$/.exec(message)![1]!;
  expect(existsSync(file)).toBe(true);
  expect(JSON.parse(readFileSync(file, "utf8")).buttons).toHaveLength(10);
  rmSync(file);
});

describe("isolation", () => {
  afterEach(() => vi.restoreAllMocks());

  test("the match uses no wall-clock time and no unseeded randomness", () => {
    const forbidden = () => {
      throw new Error("not deterministic");
    };
    vi.spyOn(Math, "random").mockImplementation(forbidden);
    vi.spyOn(Date, "now").mockImplementation(forbidden);
    vi.spyOn(performance, "now").mockImplementation(forbidden);
    const match = createMatch(first, 3);
    for (let i = 0; i < 2000; i++) match.step([i % 32]);
    expect(match.roundFrame).toBeGreaterThan(100);
  });
});
