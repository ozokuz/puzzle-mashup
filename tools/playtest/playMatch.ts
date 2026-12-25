import { createSeries, currentRound, recordRound, scoringFor, type ScoringChoices } from "../../src/core/room/series";
import { playRound, ROUND_LIMIT_FRAMES, type PlaytestCase, type RoundOptions, type RoundOutcome, type RoundResult } from "./playRound";
import { ScoringRules } from "./scoringRules";
import type { Traffic } from "./playRoom";
import { mergeCounters, type Counters } from "./stats";

/** One round of a match. Seats are the lobby's. */
export interface MatchRound {
  frames: number;
  finish: number[][];
  isTiebreak: boolean;
}

export interface PlayedMatch {
  rounds: MatchRound[];
  /** Only online: how often each kind of trouble came, and what the connections carried. */
  trouble?: Counters;
  traffic?: Traffic;
}

/** Plays rounds until the scoring says that the match is over, and compares it with the playtest's own scoring after each. */
export function playMatch(test: PlaytestCase, scoring: ScoringChoices, seed: number, options: RoundOptions): RoundResult {
  const { match: setup, players, targeting } = test;
  const all = setup.seats.length;
  const rules = new ScoringRules(scoring, all);
  let series = createSeries(all, scoringFor(scoring, all), seed);
  const rounds: MatchRound[] = [];
  const seats: Counters[] = setup.seats.map(() => ({}));
  let checksum = 0;
  const result = (outcome: RoundOutcome, problem?: RoundResult["problem"]): RoundResult => ({
    seed, outcome, frames: rounds.reduce((sum, { frames }) => sum + frames, 0), winners: [...series.winners], finish: rounds.at(-1)?.finish ?? [], seats, checksum,
    match: { rounds }, ...(problem ? { problem } : {}),
  });
  while (series.winners.length === 0) {
    const round = currentRound(series);
    const of = <T>(list: readonly T[]) => round.players.map((seat) => list[seat]!);
    const { scoring: _, compared: __, ...alone } = test;
    const played = playRound({
      ...alone, match: { ...setup, seats: of(setup.seats) }, players: of(players),
      // A specific opponent may not be in a tiebreak round.
      ...(targeting ? { targeting: of(targeting).map((choice) => (typeof choice !== "number" ? choice : round.players.includes(choice) ? round.players.indexOf(choice) : "random")) } : {}),
    }, round.seed, { frameLimit: ROUND_LIMIT_FRAMES, ...options, of: { matchSeed: seed, players: round.players } });
    round.players.forEach((seat, i) => (seats[seat] = mergeCounters([seats[seat]!, played.seats[i]!])));
    checksum = played.checksum;
    const finish = played.finish!.map((group) => group.map((seat) => round.players[seat]!));
    rounds.push({ frames: played.frames, finish, isTiebreak: round.isTiebreak });
    if (played.outcome !== "finished") return result(played.outcome, { ...played.problem!, message: `Round ${round.number}: ${played.problem!.message}` });
    try {
      series = recordRound(series, played.finish!);
      rules.record(finish);
      rules.check(series);
    } catch (error) {
      const message = `Round ${round.number}, scoring: ${(error as Error).message}`;
      return result("failed", { message, recording: { setup: { ...setup, seats: of(setup.seats) }, seed: round.seed, buttons: [], garbage: [] } });
    }
  }
  return result("finished");
}
