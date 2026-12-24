// GDD 5.3: a match is a series of rounds.
import { expect, test } from "vitest";
import type { BoardSetup } from "../../../src/core/board";
import { createMatch, type MatchSetup } from "../../../src/core/match";
import { finishingGroups } from "../../../src/core/referee";
import {
  createSeries, currentRound, placementPoints, recordRound, scoringFor, standings, DEFAULT_SCORING, type MatchSeries, type Placement,
} from "../../../src/core/room/series";

const steady: BoardSetup = { gameMode: "tetra", rulePreset: "classic" };
/** Tops out within seconds without any input. */
const doomed: BoardSetup = { ...steady, start: { rows: Array.from({ length: 20 }, () => "....ZZ...."), pieces: "OO" } };
const versus = (...boards: BoardSetup[]): MatchSetup => ({ matchType: "versus", seats: boards.map((board) => ({ board })) });

/** Plays the current round headlessly on these boards, with nobody touching the controls. */
function play(series: MatchSeries, ...boards: BoardSetup[]): MatchSeries {
  const match = createMatch(versus(...boards), currentRound(series).seed);
  for (let i = 0; i < 60_000 && match.phase === "playing"; i++) match.step([]);
  expect(match.phase).toBe("finished");
  return recordRound(series, finishingGroups(match.winners, match.eliminations));
}
test("First-to works for any number of players, and everyone in a true draw gets the win", () => {
  let series = createSeries(5, { mode: "firstTo", wins: 2 }, 7);
  series = play(series, doomed, steady, doomed, doomed, doomed);
  series = recordRound(series, [[0, 1, 4], [2, 3]]);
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
  expect(() => recordRound(play(start(1), steady, doomed), [[1], [0]])).toThrow(/over/);
});

test("rounds are dealt differently, and the same match seed deals them again", () => {
  const seeds = (series: MatchSeries) => [currentRound(series).seed, currentRound(recordRound(series, [[0], [1]])).seed];
  const [first, second] = seeds(start(3));
  expect(first).not.toBe(second);
  expect(seeds(start(3))).toEqual([first, second]);
});

test("a match survives being sent as JSON between rounds", () => {
  const series = play(start(2), doomed, steady);
  expect(play(JSON.parse(JSON.stringify(series)) as MatchSeries, doomed, steady)).toEqual(play(series, doomed, steady));
});

/** Ends a round with these seats in this order, one at a time or a list for a shared position. */
const finish = (series: MatchSeries, ...order: (number | number[])[]) => recordRound(series, order.map((seats) => [seats].flat()));
const placement = (changes: Partial<Placement> = {}): Placement => ({
  mode: "placement", schedule: "playerCount", end: "rounds", count: 5, tie: "tiebreak", ...changes,
});

test("player-count points give the first the number of players, the second two fewer, and then one fewer per place", () => {
  const row = (players: number) => Array.from({ length: players }, (_, i) => placementPoints("playerCount", players, i + 1));
  expect(row(2)).toEqual([2, 0]);
  expect(row(3)).toEqual([3, 1, 0]);
  expect(row(4)).toEqual([4, 2, 1, 0]);
  expect(row(8)).toEqual([8, 6, 5, 4, 3, 2, 1, 0]);
  for (let players = 2; players <= 99; players++) {
    const points = row(players);
    expect(points[0]).toBe(players);
    expect(points[1]).toBe(players - 2);
    expect(points.at(-1)).toBe(0);
    for (let i = 2; i < players; i++) expect(points[i]! - points[i - 1]!).toBe(-1);
  }
});

test("the 15-point curve is the GDD's formula", () => {
  const row = (players: number) => Array.from({ length: players }, (_, i) => placementPoints("curve15", players, i + 1));
  // Worked out by hand: 12 × 49/64 = 9.19, 12 × 36/64 = 6.75, 4.69, 3, 1.69, 0.75, 0.19, 0.
  expect(row(9)).toEqual([15, 9, 7, 5, 3, 2, 1, 0, 0]);
  expect(row(2)).toEqual([15, 0]);
  // 12 × 1/4.
  expect(row(3)).toEqual([15, 3, 0]);
  // 12 × 9/16 = 6.75, 3, 0.75.
  expect(row(5)).toEqual([15, 7, 3, 1, 0]);
  // 12 × 97²/98² = 11.76 and 12 × 49²/98² = 3.
  expect([row(99)[0], row(99)[1], row(99)[49], row(99)[98]]).toEqual([15, 12, 3, 0]);
  for (let players = 2; players <= 99; players++) {
    const points = row(players);
    expect(points[0]).toBe(15);
    for (let place = 2; place <= players; place++) {
      const exact = 12 * ((players - place) / (players - 1)) ** 2;
      expect(Math.abs(points[place - 1]! - exact), `${place} of ${players}`).toBeLessThanOrEqual(0.5 + 1e-9);
    }
  }
});

test("mode and point schedule follow the number of players until they are chosen", () => {
  expect(scoringFor(DEFAULT_SCORING, 2)).toEqual({ mode: "firstTo", wins: 3 });
  for (const players of [3, 8]) expect(scoringFor(DEFAULT_SCORING, players)).toEqual(placement());
  for (const players of [9, 99]) expect(scoringFor(DEFAULT_SCORING, players)).toEqual(placement({ schedule: "curve15" }));
  expect(scoringFor({ ...DEFAULT_SCORING, mode: "firstTo" }, 9)).toEqual({ mode: "firstTo", wins: 3 });
  expect(scoringFor({ ...DEFAULT_SCORING, mode: "placement" }, 2)).toEqual(placement());
  expect(scoringFor({ ...DEFAULT_SCORING, schedule: "playerCount" }, 9)).toEqual(placement());
  expect(scoringFor({ ...DEFAULT_SCORING, end: "points", points: 40, tie: "shared" }, 4)).toEqual(placement({ end: "points", count: 40, tie: "shared" }));
});

test("a played round gives points by who fell when, and those who fell together share them", () => {
  const series = play(createSeries(5, placement(), 7), steady, doomed, steady, doomed, steady);
  // The three steady boards are the same, so they last equally long.
  expect(series.rounds[0]!.finish).toEqual([[0, 2, 4], [1, 3]]);
  expect(series.points).toEqual([5, 1, 5, 1, 5]);
});

test("a shared position skips the next ones", () => {
  const series = finish(createSeries(6, placement(), 7), 3, [0, 5], 1, [2, 4]);
  expect(series.rounds[0]!.points).toEqual([4, 2, 1, 6, 1, 4]);
  expect(standings(series).map(({ seat, place }) => [seat, place])).toEqual([[3, 1], [0, 2], [5, 2], [1, 4], [2, 5], [4, 5]]);
});

test("the match ends after the round limit, and the most points win", () => {
  let series = createSeries(3, placement({ count: 2 }), 7);
  series = finish(series, 0, 1, 2);
  expect(series.winners).toEqual([]);
  series = finish(series, 1, 2, 0);
  expect(series.points).toEqual([3, 4, 1]);
  expect(series.winners).toEqual([1]);
  expect(standings(series)).toEqual([
    { seat: 1, place: 1, last: 3, total: 4 }, { seat: 0, place: 2, last: 0, total: 3 }, { seat: 2, place: 3, last: 1, total: 1 },
  ]);
  expect(() => finish(series, 0, 1, 2)).toThrow(/over/);
});

test("at a target score the match ends after the round that reaches it", () => {
  let series = createSeries(3, placement({ end: "points", count: 6 }), 7);
  series = finish(series, 0, 1, 2);
  expect(series.winners).toEqual([]);
  series = finish(series, 0, 2, 1);
  expect(series.points).toEqual([6, 1, 1]);
  expect(series.winners).toEqual([0]);
});

test("a tie for the lead goes to a tiebreak round between the leaders alone, again among those still tied", () => {
  let series = createSeries(5, placement({ count: 1 }), 7);
  expect(currentRound(series)).toMatchObject({ players: [0, 1, 2, 3, 4], isTiebreak: false });
  series = finish(series, [1, 3, 4], 0, 2);
  expect(series.winners).toEqual([]);
  expect(currentRound(series)).toMatchObject({ number: 2, players: [1, 3, 4], isTiebreak: true });
  // The round has three seats of its own, for seats 1, 3 and 4. The last two fall together.
  series = play(series, doomed, steady, steady);
  expect(series.rounds[1]).toEqual({ finish: [[3, 4], [1]], points: [0, 0, 0, 0, 0], isTiebreak: true });
  expect(series.points).toEqual([1, 5, 0, 5, 5]);
  expect(currentRound(series)).toMatchObject({ number: 3, players: [3, 4], isTiebreak: true });
  series = play(series, doomed, steady);
  expect(series.winners).toEqual([4]);
  expect(standings(series).map(({ seat, place }) => [seat, place])).toEqual([[4, 1], [1, 2], [3, 2], [0, 4], [2, 5]]);
});

test("three tiebreak rounds in a row that everyone tied loses together make them share the match", () => {
  const tied = finish(createSeries(4, placement({ count: 1 }), 7), [1, 2, 3], 0);
  // Seats 1, 2 and 3 have the round's seats 0, 1 and 2.
  let series = finish(finish(tied, [0, 1, 2]), [0, 1, 2]);
  expect(series).toMatchObject({ tied: [1, 2, 3], winners: [] });
  expect(finish(series, [0, 1, 2])).toMatchObject({ tied: [], winners: [1, 2, 3], points: [0, 4, 4, 4] });
  // A round that decides something starts the count again.
  series = finish(series, [1, 2], 0);
  expect(series).toMatchObject({ tied: [2, 3], winners: [] });
  series = finish(finish(series, [0, 1]), [0, 1]);
  expect(series.winners).toEqual([]);
  expect(finish(series, 1, 0).winners).toEqual([3]);
  expect(finish(series, [0, 1]).winners).toEqual([2, 3]);
});

test("with a shared victory every tied leader wins at once", () => {
  const series = finish(createSeries(4, placement({ count: 1, tie: "shared" }), 7), [2, 0], 1, 3);
  expect(series.winners).toEqual([0, 2]);
  expect(standings(series).map(({ place }) => place)).toEqual([1, 1, 3, 4]);
});

test("a tie below the lead needs no tiebreak", () => {
  expect(finish(createSeries(4, placement({ count: 1 }), 7), 2, [0, 1], 3).winners).toEqual([2]);
});

test("a round's result must name everyone who played once", () => {
  const series = createSeries(3, placement(), 7);
  for (const wrong of [[[0], [1]], [[0], [1], [1]], [[0], [1], [3]], [[], [0, 1, 2]]]) expect(() => recordRound(series, wrong)).toThrow(/everyone/);
});

test("standings in First-to count round wins", () => {
  const series = finish(finish(createSeries(3, { mode: "firstTo", wins: 2 }, 7), 1, 0, 2), [1, 2], 0);
  expect(standings(series)).toEqual([
    { seat: 1, place: 1, last: 1, total: 2 }, { seat: 2, place: 2, last: 1, total: 1 }, { seat: 0, place: 3, last: 0, total: 0 },
  ]);
});
