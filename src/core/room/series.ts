import { mixSeed } from "../random";
import { fields } from "../plainData";

/** GDD 5.3: the first player to win this many rounds. */
export interface FirstTo {
  mode: "firstTo";
  wins: number;
}

export const POINT_SCHEDULES = ["playerCount", "curve15"] as const;
export type PointSchedule = (typeof POINT_SCHEDULES)[number];

/** GDD 5.3: points for finishing position. */
export interface Placement {
  mode: "placement";
  schedule: PointSchedule;
  /** The match ends after `count` rounds, or after the round in which someone has `count` points. */
  end: "rounds" | "points";
  count: number;
  /** What a tie for the lead leads to. */
  tie: "tiebreak" | "shared";
}

/** How the rounds of one match decide it. */
export type Scoring = FirstTo | Placement;

/** What the host picks in the lobby. Everything is kept while it doesn't count, so changing the mode and back loses nothing. */
export interface ScoringChoices {
  /** Null follows the number of players. */
  mode: Scoring["mode"] | null;
  wins: number;
  /** Null follows the number of players. */
  schedule: PointSchedule | null;
  end: Placement["end"];
  /** The round limit. */
  rounds: number;
  /** The target score. */
  points: number;
  tie: Placement["tie"];
}

/** The GDD gives no target score of its own. */
export const DEFAULT_SCORING: ScoringChoices = { mode: null, wins: 3, schedule: null, end: "rounds", rounds: 5, points: 30, tie: "tiebreak" };

const upTo = (last: number, step = 1) => Array.from({ length: last / step }, (_, i) => (i + 1) * step);
/** The numbers a host can pick. */
export const SCORING_NUMBERS = { wins: upTo(9), rounds: upTo(20), points: upTo(300, 5) } as const;

/** Reads choices from untrusted JSON. Until build step 7 First-to was all there was, so nobody had chosen it. */
export function readScoring(raw: unknown): ScoringChoices {
  const source = fields(raw);
  const { mode, schedule, end, tie } = source;
  const number = (name: keyof typeof SCORING_NUMBERS) => SCORING_NUMBERS[name].find((known) => known === source[name]) ?? DEFAULT_SCORING[name];
  const isOld = source.rounds === undefined;
  return {
    mode: !isOld && (mode === "firstTo" || mode === "placement") ? mode : null,
    wins: number("wins"),
    schedule: POINT_SCHEDULES.find((known) => known === schedule) ?? null,
    end: end === "rounds" || end === "points" ? end : DEFAULT_SCORING.end,
    rounds: number("rounds"),
    points: number("points"),
    tie: tie === "tiebreak" || tie === "shared" ? tie : DEFAULT_SCORING.tie,
  };
}

/** GDD 5.3's defaults, wherever the host hasn't chosen. */
export function scoringFor(choices: ScoringChoices, players: number): Scoring {
  if ((choices.mode ?? (players <= 2 ? "firstTo" : "placement")) === "firstTo") return { mode: "firstTo", wins: choices.wins };
  const { end, tie } = choices;
  return { mode: "placement", schedule: choices.schedule ?? (players <= 8 ? "playerCount" : "curve15"), end, count: choices[end], tie };
}

/** What a finishing position is worth. Positions count from 1. */
export function placementPoints(schedule: PointSchedule, players: number, place: number): number {
  if (schedule === "playerCount") return place === 1 ? players : players - place;
  if (place === 1) return 15;
  // round(12 × (behind / others)²), in whole numbers so that every computer agrees.
  const [behind, others] = [players - place, players - 1];
  return Math.floor((24 * behind * behind + others * others) / (2 * others * others));
}

/** Seats as in the lobby. */
export interface RoundResult {
  /** Best first. Those in one group share a position. Whoever only watched is left out. */
  finish: number[][];
  /** What each seat got for it, 0 in First-to and in a tiebreak round. */
  points: number[];
  isTiebreak: boolean;
}

/**
 * One match as its rounds go by. Plain data that functions here replace and never change, so any
 * computer can hold a copy. `Match` in match.ts plays the rounds.
 */
export interface MatchSeries {
  scoring: Scoring;
  seed: number;
  rounds: RoundResult[];
  /** Round wins per seat. */
  roundWins: number[];
  /** Total points per seat. */
  points: number[];
  /** Who plays the next round to settle a tie for the lead. Empty for an ordinary round. */
  tied: number[];
  /** Empty until the match is over. More than one is a shared win. */
  winners: number[];
}

export interface NextRound {
  /** Counts from 1, tiebreak rounds included. */
  number: number;
  seed: number;
  /**
   * Who plays, in the order of the seats. The round's `MatchSetup` has seats for them alone, so its seat `i` is
   * `players[i]` in the lobby. Everyone else watches.
   */
  players: number[];
  isTiebreak: boolean;
}

export function createSeries(seats: number, scoring: Scoring, seed: number): MatchSeries {
  const perSeat = () => Array.from({ length: seats }, () => 0);
  return { scoring: { ...scoring }, seed: seed >>> 0, rounds: [], roundWins: perSeat(), points: perSeat(), tied: [], winners: [] };
}

/** The round to play next. */
export function currentRound({ seed, rounds, roundWins, tied }: MatchSeries): NextRound {
  const isTiebreak = tied.length > 0;
  return { number: rounds.length + 1, seed: mixSeed(seed, rounds.length), players: isTiebreak ? [...tied] : roundWins.map((_, seat) => seat), isTiebreak };
}

/** Whether this names each of a round's seats once, in groups that aren't empty. */
export function isFullFinish(finish: readonly (readonly number[])[], players: number): boolean {
  const seats = finish.flat();
  return finish.every((group) => group.length > 0) && seats.length === players && new Set(seats).size === players && seats.every((seat) => seat >= 0 && seat < players);
}

/** Adds the result of the current round. `finish` comes from `finishingGroups` and counts the round's own seats. */
export function recordRound(series: MatchSeries, finish: readonly (readonly number[])[]): MatchSeries {
  if (series.winners.length > 0) throw new Error("The match is over");
  const { scoring } = series;
  const { players, isTiebreak } = currentRound(series);
  if (!isFullFinish(finish, players.length)) throw new Error(`Not a place for everyone: ${JSON.stringify(finish)}`);
  const groups = finish.map((group) => group.map((seat) => players[seat]!).sort((a, b) => a - b));

  const gained = series.points.map(() => 0);
  if (scoring.mode === "placement" && !isTiebreak) {
    let place = 1;
    for (const group of groups) {
      for (const seat of group) gained[seat] = placementPoints(scoring.schedule, players.length, place);
      place += group.length;
    }
  }
  const next: MatchSeries = {
    ...series,
    rounds: [...series.rounds, { finish: groups, points: gained, isTiebreak }],
    roundWins: series.roundWins.map((wins, seat) => wins + (groups[0]!.includes(seat) ? 1 : 0)),
    points: series.points.map((points, seat) => points + gained[seat]!),
    tied: [],
  };
  if (scoring.mode === "firstTo") return { ...next, winners: next.roundWins.flatMap((wins, seat) => (wins >= scoring.wins ? [seat] : [])) };

  const most = Math.max(...next.points);
  if (!isTiebreak && (scoring.end === "rounds" ? next.rounds.length : most) < scoring.count) return next;
  const leaders = isTiebreak ? groups[0]! : next.points.flatMap((points, seat) => (points === most ? [seat] : []));
  return leaders.length === 1 || scoring.tie === "shared" ? { ...next, winners: leaders } : { ...next, tied: leaders };
}

export interface Standing {
  seat: number;
  /** Shared by those with the same total. The next ones are skipped. */
  place: number;
  /** Points of the latest round, or in First-to whether it was won. */
  last: number;
  /** Points, or in First-to round wins. */
  total: number;
}

/** Everyone in the match, best first. A tiebreak round lifts its winner above the others who were tied, and changes nothing else. */
export function standings({ scoring, rounds, roundWins, points, winners }: MatchSeries): Standing[] {
  const isFirstTo = scoring.mode === "firstTo";
  const totals = isFirstTo ? roundWins : points;
  const latest = rounds.at(-1);
  const isAhead = (a: number, b: number) => totals[a]! > totals[b]! || (totals[a] === totals[b] && winners.includes(a) && !winners.includes(b));
  const seats = totals.map((_, seat) => seat);
  return seats
    .map((seat) => ({
      seat,
      place: 1 + seats.filter((other) => isAhead(other, seat)).length,
      last: isFirstTo ? (latest?.finish[0]!.includes(seat) ? 1 : 0) : (latest?.points[seat] ?? 0),
      total: totals[seat]!,
    }))
    .sort((a, b) => a.place - b.place || a.seat - b.seat);
}
