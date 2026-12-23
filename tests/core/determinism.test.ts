import { existsSync, readFileSync, rmSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import { builtBoards } from "../../src/core/board";
import { createMatch, restoreMatch, type MatchSetup } from "../../src/core/match";
import { checkBoard, checkTetra, playRandomly, replay } from "../support/randomPlay";

const setups: [string, MatchSetup][] = builtBoards().flatMap((board) =>
  [1, 2, 3].map((seats): [string, MatchSetup] => [
    `${seats} × ${board.gameMode} ${board.rulePreset}`,
    { matchType: "versus", seats: Array.from({ length: seats }, () => ({ board })) },
  ]),
);
const first = setups[0]![1];

describe.each(setups)("%s", (_, setup) => {
  test("random inputs never crash or corrupt a board, and a replay ends with the same checksum", () => {
    let topOuts = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const { match, recording } = playRandomly(setup, seed, 12_000, (m) => {
        for (const view of m.views()) (view.gameMode === "tetra" ? checkTetra : checkBoard)(view);
      });
      if (match.phase === "finished") topOuts++;
      expect(replay(recording).checksum(), `seed ${seed}`).toBe(match.checksum());
    }
    expect(topOuts).toBeGreaterThan(0);
  });

  test("saving as JSON and restoring partway changes nothing", () => {
    for (let seed = 1; seed <= 5; seed++) {
      const checksums: number[] = [];
      const { recording } = playRandomly(setup, seed, 3000, (m) => checksums.push(m.checksum()));
      let frame = 0;
      replay(recording, (m) => {
        const next = frame % 97 === 50 ? restoreMatch(JSON.parse(JSON.stringify(m.save()))) : m;
        expect(next.checksum()).toBe(checksums[frame++]);
        return next;
      });
    }
  });
});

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
