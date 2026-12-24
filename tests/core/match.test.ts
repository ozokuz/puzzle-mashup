import { expect, test } from "vitest";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { soloTetra } from "../support/drive";
import type { GameMode } from "../../src/core/gameModes";

const board = soloTetra("classic").seats[0]!.board;
const doomed = { ...board, start: { rows: Array.from({ length: 20 }, () => "....ZZ...."), pieces: "OO" } };
const versus = (...boards: MatchSetup["seats"][number]["board"][]): MatchSetup => ({
  matchType: "versus",
  seats: boards.map((b) => ({ board: b })),
});

function finish(setup: MatchSetup) {
  const match = createMatch(setup, 5);
  for (let i = 0; i < 1000 && match.phase === "playing"; i++) match.step([]);
  return match;
}

test("the last player standing wins the round", () => {
  expect(finish(versus(doomed, board)).winners).toEqual([1]);
  expect(finish(versus(doomed, doomed, board)).winners).toEqual([2]);
});

test("players who top out on the same frame share the win", () => {
  expect(finish(versus(doomed, doomed)).winners).toEqual([0, 1]);
});

test("the end of a round tells everyone's position, best first", () => {
  const match = createMatch(versus(doomed, board, doomed), 5);
  const events = [];
  while (match.phase === "playing") events.push(...match.step([]));
  expect(events.at(-1)).toEqual({ type: "roundOver", winners: [1], finish: [[1], [0, 2]] });
});

test("a finished match stays as it ended", () => {
  const match = finish(versus(doomed, board));
  const before = match.checksum();
  expect(match.step([1, 1])).toEqual([]);
  expect(match.checksum()).toBe(before);
});

test("garbage for a frame already played is refused", () => {
  const match = createMatch(versus(board), 1);
  match.step([0]);
  expect(() => match.step([0], [{ seat: 0, units: 6, frame: 0 }])).toThrow(/already|played/);
});

test("a game that isn't built yet is refused", () => {
  expect(() => createMatch(versus({ gameMode: "marbles" as GameMode, rulePreset: "modern" }), 1)).toThrow(/Not built/);
});
