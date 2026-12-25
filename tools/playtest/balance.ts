import { CPU_LEVELS } from "../../src/core/cpu/levels";
import { FRAMES_PER_SECOND } from "../../src/core/match";
import { table, time } from "./markdown";
import type { PlaytestCase } from "./playRound";
import type { ReportedRound } from "./report";
import { percentile, winRate, type WinRate } from "./stats";

/** The only level that Versus is balanced at: the top one. See docs/adr/0002. */
export const BALANCED_LEVEL = CPU_LEVELS[CPU_LEVELS.length - 1]!;
/**
 * The balance targets of #93. The share is in percent, and there is no lower limit to a round's length.
 * With fewer rounds than `rounds`, or only one seat order, a matchup isn't judged.
 */
const TARGETS = { share: [40, 60], mostMinutes: 5, rounds: 200 } as const;

/** Two games on the same preset between CPUs of the top level, over both seat orders. */
export interface MatchupResult {
  /** Wins are counted for the first game. */
  matchup: string;
  rulePreset: string;
  /** Rounds with one winner, the first game's share of them, and the median length of all rounds. */
  decided: number;
  winRate: WinRate | null;
  seconds: number;
  /** Null for a game against itself, which can't be uneven. */
  meetsWins: boolean | null;
  meetsLength: boolean;
}

interface Played {
  /** The game in the first seat. */
  first: string;
  seconds: number;
  winner: string | null;
}

/** The preset of a case that counts for balance: CPUs of the top level on the same preset, on one computer, with the default tuning. */
function balancedPreset({ match, players, link }: PlaytestCase): string | null {
  const [first, second] = match.seats.map(({ board }) => board);
  if (players.length !== 2 || players.some((player) => player.kind !== "cpu" || player.level !== BALANCED_LEVEL)) return null;
  if (link || match.tuning || match.matchType === "swap") return null;
  if (!first || !second || first.gameMode === "fusion" || second.gameMode === "fusion" || first.rulePreset !== second.rulePreset) return null;
  return first.rulePreset;
}

/** Judges every matchup that has enough rounds, with both seat orders. `cases` and `results` go together. */
export function compareMatchups(cases: readonly PlaytestCase[], results: readonly (readonly ReportedRound[])[]): MatchupResult[] {
  const matchups = new Map<string, { games: string[]; rulePreset: string; rounds: Played[] }>();
  cases.forEach((test, i) => {
    const rulePreset = balancedPreset(test);
    if (!rulePreset) return;
    const games = test.match.seats.map(({ board }) => board.gameMode);
    const key = `${rulePreset} ${[...games].sort().join(" ")}`;
    const matchup = matchups.get(key) ?? { games, rulePreset, rounds: [] };
    for (const { outcome, frames, winners } of results[i]!) {
      if (outcome !== "finished" && outcome !== "overLimit") continue;
      matchup.rounds.push({ first: games[0]!, seconds: frames / FRAMES_PER_SECOND, winner: winners.length === 1 ? games[winners[0]!]! : null });
    }
    matchups.set(key, matchup);
  });
  return [...matchups.values()]
    .filter(({ games, rounds }) => rounds.length >= TARGETS.rounds && games.every((game) => rounds.some(({ first }) => first === game)))
    .map(({ games, rulePreset, rounds }) => judge(games, rulePreset, rounds));
}

function judge(games: string[], rulePreset: string, rounds: Played[]): MatchupResult {
  const isMirror = games[0] === games[1];
  const decided = rounds.filter(({ winner }) => winner !== null);
  const wins = decided.filter(({ winner }) => winner === games[0]).length;
  /** Not rounded, unlike a `WinRate`. */
  const share = (100 * wins) / decided.length;
  const seconds = percentile(rounds.map((round) => round.seconds).sort((a, b) => a - b), 0.5);
  return {
    matchup: games.join(" vs "),
    rulePreset,
    decided: decided.length,
    winRate: isMirror ? null : winRate(wins, decided.length),
    seconds,
    meetsWins: isMirror ? null : share >= TARGETS.share[0] && share <= TARGETS.share[1],
    meetsLength: seconds <= TARGETS.mostMinutes * 60,
  };
}

/** The report's section on balance, as lines. */
export function balanceMarkdown(matchups: readonly MatchupResult[]): string[] {
  const met = (meets: boolean | null) => (meets === null ? "–" : meets ? "met" : "**missed**");
  return [
    "", "## Balance", "",
    `CPUs of level ${BALANCED_LEVEL} on the same preset. Wins are the first game's share of rounds with one winner. The range is a 95% confidence interval. ` +
      `Targets: ${TARGETS.share.join("–")}% of the wins, and a median of at most ${TARGETS.mostMinutes} minutes. Missing one doesn't fail the playtest.`, "",
    table(
      ["Matchup", "Preset", "Wins", "Target", "Median", "Target"],
      matchups.map((m) => [
        m.matchup, m.rulePreset, m.winRate ? `${m.winRate.percent}% (${m.winRate.low}–${m.winRate.high}%)` : "–", met(m.meetsWins), time(m.seconds), met(m.meetsLength),
      ]),
    ),
  ];
}
