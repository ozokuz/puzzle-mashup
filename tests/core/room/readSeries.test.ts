// GDD 9.2: a computer that comes in during a match gets the match so far from the host.
import { expect, test } from "vitest";
import { createSeries, DEFAULT_SCORING, readSeries, recordRound, scoringFor, type MatchSeries } from "../../../src/core/room/series";

const sent = (series: MatchSeries): unknown => JSON.parse(JSON.stringify(series));

test("a series arrives as it was, in every mode and at every point", () => {
  for (const choices of [DEFAULT_SCORING, { ...DEFAULT_SCORING, mode: "firstTo" as const }, { ...DEFAULT_SCORING, end: "points" as const, points: 5 }]) {
    let series = createSeries(3, scoringFor(choices, 3), 0xffff_fff0);
    for (const finish of [[[0], [1, 2]], [[1], [0], [2]], [[2, 0], [1]]]) {
      expect(readSeries(sent(series), 3)).toEqual(series);
      if (series.winners.length === 0) series = recordRound(series, finish);
    }
    expect(series.rounds.length).toBeGreaterThan(1);
    expect(readSeries(sent(series), 3)).toEqual(series);
  }
});

test("anything that can't be one is refused", () => {
  const good = recordRound(createSeries(3, scoringFor(DEFAULT_SCORING, 3), 7), [[0], [1, 2]]);
  const [round] = good.rounds;
  const changes: object[] = [
    { scoring: null }, { scoring: { mode: "firstTo", wins: 0 } }, { scoring: { ...good.scoring, schedule: "none" } }, { scoring: { ...good.scoring, end: 3 } },
    { seed: -1 }, { seed: 1.5 }, { rounds: {} }, { rounds: [null] }, { rounds: [{ ...round, finish: [[0], []] }] }, { rounds: [{ ...round, finish: [[0], [0]] }] },
    { rounds: [{ ...round, finish: [[9]] }] }, { rounds: [{ ...round, points: [1] }] }, { rounds: [{ ...round, isTiebreak: 0 }] },
    { roundWins: [1, 2] }, { points: ["1", 2, 3] }, { tied: [3] }, { winners: [0, 0] }, { winners: null },
  ];
  for (const change of changes) expect(readSeries({ ...(sent(good) as object), ...change }, 3), JSON.stringify(change)).toBeNull();
  expect(readSeries(sent(good), 4)).toBeNull();
  for (const other of [null, 5, "x", []]) expect(readSeries(other, 3)).toBeNull();
});
