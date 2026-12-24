// GDD 5.4 and #27: a kicked player keeps their points but plays no more rounds.
import { expect, test } from "vitest";
import { createStream, nextInt } from "../../../src/core/random";
import {
  createSeries, currentRound, dropPlayers, readSeries, recordRound, standings, type MatchSeries, type Placement,
} from "../../../src/core/room/series";

const placement = (changes: Partial<Placement> = {}): Placement => ({ mode: "placement", schedule: "playerCount", end: "rounds", count: 3, tie: "tiebreak", ...changes });

test("someone kicked during a round has the points of that round, and isn't in the next one", () => {
  const series = recordRound(createSeries(4, placement(), 1), [[2], [0], [1], [3]], [3, 1]);
  expect(series).toMatchObject({ points: [2, 1, 4, 0], outOfMatch: [1, 3], winners: [] });
  expect(currentRound(series).players).toEqual([0, 2]);
  // The round's seats are those who still play.
  const next = recordRound(series, [[0], [1]]);
  expect(next.points).toEqual([4, 1, 4, 0]);
  expect(standings(next).map(({ seat, place }) => [seat, place])).toEqual([[0, 1], [2, 1], [1, 3], [3, 4]]);
});

test("the last one left wins the match, whatever the points, and stands first", () => {
  const series = recordRound(createSeries(3, placement(), 1), [[1], [2], [0]]);
  expect(dropPlayers(series, [2]).winners).toEqual([]);
  const over = dropPlayers(dropPlayers(series, [2]), [1]);
  expect(over).toMatchObject({ winners: [0], points: [0, 3, 1], outOfMatch: [1, 2] });
  expect(standings(over).map(({ seat, place, total }) => [seat, place, total])).toEqual([[0, 1, 0], [1, 2, 3], [2, 3, 1]]);
  expect(recordRound(createSeries(2, { mode: "firstTo", wins: 3 }, 1), [[0], [1]], [1]).winners).toEqual([0]);
  // Nobody wins it after that.
  expect(dropPlayers(over, [0])).toBe(over);
});

test("if the last ones go together, the best of the latest round win", () => {
  const series = recordRound(createSeries(3, placement(), 1), [[1], [2], [0]]);
  expect(dropPlayers(series, [0, 1, 2]).winners).toEqual([1]);
  expect(recordRound(createSeries(2, placement(), 1), [[0, 1]], [0, 1]).winners).toEqual([0, 1]);
});

test("a kicked player can't win, neither by points nor by round wins", () => {
  const shared = recordRound(createSeries(4, placement({ count: 1 }), 1), [[3], [1], [0], [2]], [3]);
  expect(shared.winners).toEqual([1]);
  const first = recordRound(createSeries(3, { mode: "firstTo", wins: 1 }, 1), [[2], [1], [0]], [2]);
  expect(first).toMatchObject({ winners: [], roundWins: [0, 0, 1] });
  expect(currentRound(first).players).toEqual([0, 1]);
});

test("in a tiebreak the others who are tied go on, or the only one left wins", () => {
  const tied = recordRound(createSeries(4, placement({ count: 1 }), 1), [[0, 1, 2], [3]]);
  expect(tied.tied).toEqual([0, 1, 2]);
  expect(currentRound(dropPlayers(tied, [1]))).toMatchObject({ players: [0, 2], isTiebreak: true });
  expect(dropPlayers(tied, [1, 0]).winners).toEqual([2]);
  // Kicked during the tiebreak round itself. Seats are the round's in `finish` and the lobby's in the rest.
  expect(recordRound(tied, [[2], [0, 1]], [0]).winners).toEqual([2]);
  expect(recordRound(tied, [[1, 2], [0]], [1]).winners).toEqual([2]);
  // All of them are gone, so the best of the others wins.
  expect(dropPlayers(tied, [0, 1, 2]).winners).toEqual([3]);
});

test("whoever hears of kicks only after the round comes to the same result", () => {
  const random = createStream(3);
  const some = (seats: number[], odds: number) => seats.filter(() => nextInt(random, odds) === 0);
  let decided = 0;
  for (let i = 0; i < 3000; i++) {
    const scoring = nextInt(random, 3) === 0 ? { mode: "firstTo" as const, wins: 2 }
      : placement({ end: nextInt(random, 2) ? "rounds" : "points", count: 1 + nextInt(random, 6), tie: nextInt(random, 2) ? "shared" : "tiebreak" });
    let series: MatchSeries = createSeries(2 + nextInt(random, 4), scoring, i);
    for (let round = 0; round < 6 && series.winners.length === 0; round++) {
      const { players } = currentRound(series);
      expect(players.length).toBeGreaterThan(1);
      const finish: number[][] = [];
      players.forEach((_, seat) => (finish.length > 0 && nextInt(random, 3) === 0 ? finish.at(-1)!.push(seat) : finish.push([seat])));
      const roster = series.points.map((_, seat) => seat).filter((seat) => !series.outOfMatch.includes(seat));
      const during = some(roster, 6);
      const after = some(roster.filter((seat) => !during.includes(seat)), 6);
      const apart = recordRound(series, finish, during);
      const isOver = apart.winners.length > 0;
      const both = dropPlayers(apart, after);
      expect(recordRound(series, finish, isOver ? during : [...after, ...during])).toEqual(both);
      expect(readSeries(JSON.parse(JSON.stringify(both)), both.points.length)).toEqual(both);
      if (both.winners.length > 0) decided++;
      series = both;
    }
  }
  expect(decided).toBeGreaterThan(500);
});

test("a series from another computer has to say who was kicked", () => {
  const { outOfMatch: _, ...without } = createSeries(3, placement(), 1);
  expect(readSeries(without, 3)).toBeNull();
  expect(readSeries({ ...without, outOfMatch: [3] }, 3)).toBeNull();
});
