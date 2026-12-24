// #37: the playtest's own scoring, against the GDD's examples and against the game's.
import { expect, test } from "vitest";
import { createStream, nextInt } from "../../src/core/random";
import { createSeries, currentRound, DEFAULT_SCORING, recordRound, scoringFor, type ScoringChoices } from "../../src/core/room/series";
import { ScoringRules } from "../../tools/playtest/scoringRules";

/** Plays a match with random positions, sometimes shared, and compares after every round. Returns how many tiebreak rounds it had. */
function compare(choices: ScoringChoices, seats: number, seed: number): number {
  const random = createStream(seed);
  const rules = new ScoringRules(choices, seats);
  let series = createSeries(seats, scoringFor(choices, seats), 1);
  while (series.winners.length === 0) {
    const { players } = currentRound(series);
    expect(rules.players).toEqual(players);
    const left = players.map((_, i) => i);
    const finish: number[][] = [];
    while (left.length > 0) {
      const next = left.splice(nextInt(random, left.length), 1)[0]!;
      if (finish.length > 0 && nextInt(random, 4) === 0) finish.at(-1)!.push(next);
      else finish.push([next]);
    }
    series = recordRound(series, finish);
    rules.record(finish.map((group) => group.map((seat) => players[seat]!)));
    rules.check(series);
  }
  expect(rules.isOver).toBe(true);
  return series.rounds.filter(({ isTiebreak }) => isTiebreak).length;
}

test("both count the same in every mode, with ties and tiebreaks", () => {
  let tiebreaks = 0;
  for (const seats of [2, 3, 4, 8, 9, 99]) {
    for (const mode of [null, "firstTo", "placement"] as const) {
      for (const schedule of [null, "playerCount", "curve15"] as const) {
        for (const end of ["rounds", "points"] as const) {
          for (const tie of ["tiebreak", "shared"] as const) {
            for (const seed of [1, 2, 3, 4, 5]) tiebreaks += compare({ ...DEFAULT_SCORING, mode, schedule, end, tie, wins: 2, rounds: 2, points: 20 }, seats, seed);
          }
        }
      }
    }
  }
  expect(tiebreaks).toBeGreaterThan(20);
});

test("wrong points, a wrong winner and a round with the wrong players are noticed", () => {
  const rules = () => new ScoringRules({ ...DEFAULT_SCORING, rounds: 1 }, 4);
  const series = recordRound(createSeries(4, scoringFor({ ...DEFAULT_SCORING, rounds: 1 }, 4), 1), [[2], [0], [3], [1]]);
  const played = rules();
  played.record([[2], [0], [3], [1]]);
  // The GDD's example: four players get 4, 2, 1 and 0.
  played.check({ ...series, points: [2, 0, 4, 1] });
  expect(() => played.check({ ...series, points: [2, 0, 3, 1] })).toThrow("Points");
  expect(() => played.check({ ...series, winners: [0] })).toThrow("Winners");
  expect(() => played.record([[2], [0], [3], [1]])).toThrow("after the match was over");
  expect(() => rules().record([[2], [0], [3]])).toThrow("had to play");
});

test("both end a tiebreak that three rounds in a row can't decide", () => {
  const choices: ScoringChoices = { ...DEFAULT_SCORING, rounds: 1 };
  const rules = new ScoringRules(choices, 4);
  let series = createSeries(4, scoringFor(choices, 4), 1);
  for (const finish of [[[1, 3], [0], [2]], [[1, 3]], [[1, 3]], [[1, 3]]]) {
    expect(rules.isOver).toBe(false);
    const { players } = currentRound(series);
    series = recordRound(series, finish.map((group) => group.map((seat) => players.indexOf(seat))));
    rules.record(finish);
    rules.check(series);
  }
  expect(rules.isOver).toBe(true);
});
