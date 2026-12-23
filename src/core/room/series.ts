import { mixSeed } from "../random";

/** How rounds decide a match (GDD 5.3). */
export interface FirstTo {
  mode: "firstTo";
  wins: number;
}
export type Scoring = FirstTo;

/** The default for 2 players. */
export const DEFAULT_SCORING: Scoring = { mode: "firstTo", wins: 3 };

/**
 * One match as its rounds go by. Plain data that functions here replace and never change, so any
 * computer can hold a copy. `Match` in match.ts plays the rounds.
 */
export interface MatchSeries {
  scoring: Scoring;
  seed: number;
  /** The winners of each finished round, by seat. More than one is a true draw. */
  rounds: number[][];
  /** Round wins per seat. */
  roundWins: number[];
  /** Empty until the match is over. More than one is a shared win. */
  winners: number[];
}

export function createSeries(seats: number, scoring: Scoring, seed: number): MatchSeries {
  return { scoring: { ...scoring }, seed: seed >>> 0, rounds: [], roundWins: Array.from({ length: seats }, () => 0), winners: [] };
}

/** The round to play next. Numbers count from 1. */
export function currentRound(series: MatchSeries): { number: number; seed: number } {
  const index = series.rounds.length;
  return { number: index + 1, seed: mixSeed(series.seed, index) };
}

export function recordRound(series: MatchSeries, winners: readonly number[]): MatchSeries {
  if (series.winners.length > 0) throw new Error("The match is over");
  const roundWins = series.roundWins.map((wins, seat) => wins + (winners.includes(seat) ? 1 : 0));
  return {
    ...series,
    rounds: [...series.rounds, [...winners]],
    roundWins,
    winners: roundWins.flatMap((wins, seat) => (wins >= series.scoring.wins ? [seat] : [])),
  };
}
