// GDD 5.3: a match is a series of rounds.
import { expect, test } from "vitest";
import type { BoardSetup } from "../../../src/core/board";
import { createMatch, type MatchSetup } from "../../../src/core/match";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../../../src/core/room/series";

const steady: BoardSetup = { gameMode: "tetra", rulePreset: "classic" };
/** Tops out within seconds without any input. */
const doomed: BoardSetup = { ...steady, start: { rows: Array.from({ length: 20 }, () => "....ZZ...."), pieces: "OO" } };
const versus = (...boards: BoardSetup[]): MatchSetup => ({ matchType: "versus", seats: boards.map((board) => ({ board })) });

/** Plays the current round headlessly on these boards, with nobody touching the controls. */
function play(series: MatchSeries, ...boards: BoardSetup[]): MatchSeries {
  const match = createMatch(versus(...boards), currentRound(series).seed);
  for (let i = 0; i < 1000 && match.phase === "playing"; i++) match.step([]);
  expect(match.phase).toBe("finished");
  return recordRound(series, match.winners);
}
test("First-to works for any number of players, and everyone in a true draw gets the win", () => {
  let series = createSeries(5, { mode: "firstTo", wins: 2 }, 7);
  series = play(series, doomed, steady, doomed, doomed, doomed);
  series = recordRound(series, [0, 1, 4]);
  expect(series.roundWins).toEqual([1, 2, 0, 0, 1]);
  expect(series.winners).toEqual([1]);
  const fallen = play(createSeries(3, { mode: "firstTo", wins: 1 }, 7), doomed, doomed, doomed);
  expect(fallen.winners).toEqual([0, 1, 2]);
  expect(createSeries(99, { mode: "firstTo", wins: 3 }, 7).roundWins).toHaveLength(99);
});

const start = (wins: number) => createSeries(2, { mode: "firstTo", wins }, 7);

test("First-to 3 goes on until a player has outlasted the other three times", () => {
  let series = start(3);
  series = play(series, doomed, steady);
  series = play(series, steady, doomed);
  series = play(series, doomed, steady);
  expect(series.roundWins).toEqual([1, 2]);
  expect(series.winners).toEqual([]);
  expect(currentRound(series).number).toBe(4);
  series = play(series, doomed, steady);
  expect(series.roundWins).toEqual([1, 3]);
  expect(series.winners).toEqual([1]);
});

test("the number of wins can be changed", () => {
  expect(play(start(1), steady, doomed).winners).toEqual([0]);
  expect(play(start(2), steady, doomed).winners).toEqual([]);
});

test("a true draw gives each player the win", () => {
  let series = play(start(2), doomed, doomed);
  expect(series.roundWins).toEqual([1, 1]);
  expect(series.winners).toEqual([]);
  series = play(series, doomed, steady);
  expect(series.winners).toEqual([1]);
});

test("a draw that takes both players to the target is a shared match win", () => {
  expect(play(play(start(2), doomed, doomed), doomed, doomed).winners).toEqual([0, 1]);
});

test("a finished match takes no more rounds", () => {
  expect(() => recordRound(play(start(1), steady, doomed), [1])).toThrow(/over/);
});

test("rounds are dealt differently, and the same match seed deals them again", () => {
  const seeds = (series: MatchSeries) => [currentRound(series).seed, currentRound(recordRound(series, [0])).seed];
  const [first, second] = seeds(start(3));
  expect(first).not.toBe(second);
  expect(seeds(start(3))).toEqual([first, second]);
});

test("a match survives being sent as JSON between rounds", () => {
  const series = play(start(2), doomed, steady);
  expect(play(JSON.parse(JSON.stringify(series)) as MatchSeries, doomed, steady)).toEqual(play(series, doomed, steady));
});
