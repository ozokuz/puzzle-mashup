import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import { FRAMES_PER_SECOND } from "../../src/core/match";
import { table, time } from "./markdown";
import type { PlaytestCase } from "./playRound";
import type { ReportedRound } from "./report";
import { percentile, winRate, type WinRate } from "./stats";

/**
 * The balance targets of #25, over these CPU levels together. Shares are in percent and lengths in minutes.
 * With fewer rounds than `rounds`, or only one seat order at a level, a matchup isn't judged.
 */
const TARGETS = { levels: [3, 4, 5], share: [35, 65], levelShare: [20, 80], minutes: [1, 5], rounds: 200 } as const;

/** Two games on the same preset between CPUs of equal level, over both seat orders. */
export interface MatchupResult {
  /** Wins are counted for the first game. */
  matchup: string;
  rulePreset: string;
  /** Over the levels of the targets: rounds with one winner, the first game's share of them, and the median length of all rounds. */
  decided: number;
  winRate: WinRate | null;
  seconds: number;
  /** Null for a game against itself, which can't be uneven. */
  meetsWins: boolean | null;
  meetsLength: boolean;
  levels: { level: CpuLevel; winRate: WinRate | null; seconds: number }[];
}

interface Played {
  level: CpuLevel;
  /** The game in the first seat. */
  first: string;
  seconds: number;
  winner: string | null;
}

const isJudged = (level: CpuLevel) => TARGETS.levels.some((own) => own === level);
const within = (value: number, [low, high]: readonly [number, number]) => value >= low && value <= high;

/** The level and preset of a case that counts for balance: equal CPUs on the same preset, on one computer, with the default tuning. */
function balanceCase({ match, players, link }: PlaytestCase): { level: CpuLevel; rulePreset: string } | null {
  const [a, b] = players;
  const [first, second] = match.seats.map(({ board }) => board);
  if (a?.kind !== "cpu" || b?.kind !== "cpu" || a.level !== b.level || link || match.tuning || match.matchType === "swap") return null;
  if (!first || !second || first.gameMode === "fusion" || second.gameMode === "fusion" || first.rulePreset !== second.rulePreset) return null;
  return { level: a.level, rulePreset: first.rulePreset };
}

/** Judges every matchup that has enough rounds, with both seat orders at every level of the targets. `cases` and `results` go together. */
export function compareMatchups(cases: readonly PlaytestCase[], results: readonly (readonly ReportedRound[])[]): MatchupResult[] {
  const matchups = new Map<string, { games: string[]; rulePreset: string; rounds: Played[] }>();
  cases.forEach((test, i) => {
    const counts = balanceCase(test);
    if (!counts) return;
    const { level, rulePreset } = counts;
    const games = test.match.seats.map(({ board }) => board.gameMode);
    const key = `${rulePreset} ${[...games].sort().join(" ")}`;
    const matchup = matchups.get(key) ?? { games, rulePreset, rounds: [] };
    for (const { outcome, frames, winners } of results[i]!) {
      if (outcome !== "finished" && outcome !== "overLimit") continue;
      matchup.rounds.push({ level, first: games[0]!, seconds: frames / FRAMES_PER_SECOND, winner: winners.length === 1 ? games[winners[0]!]! : null });
    }
    matchups.set(key, matchup);
  });
  return [...matchups.values()]
    .filter(({ games, rounds }) =>
      rounds.filter(({ level }) => isJudged(level)).length >= TARGETS.rounds
        && TARGETS.levels.every((own) => games.every((game) => rounds.some(({ level, first }) => level === own && first === game))))
    .map(({ games, rulePreset, rounds }) => judge(games, rulePreset, rounds));
}

function judge(games: string[], rulePreset: string, rounds: Played[]): MatchupResult {
  const isMirror = games[0] === games[1];
  /** Whether the first game's share of the decided rounds is within the range. Not rounded, unlike a `WinRate`. */
  const sharesWithin = (played: Played[], range: readonly [number, number]) => {
    const decided = played.filter(({ winner }) => winner !== null);
    return within((100 * decided.filter(({ winner }) => winner === games[0]).length) / decided.length, range);
  };
  const measure = (played: Played[]) => {
    const decided = played.filter(({ winner }) => winner !== null);
    return {
      decided: decided.length,
      winRate: isMirror ? null : winRate(decided.filter(({ winner }) => winner === games[0]).length, decided.length),
      seconds: percentile(played.map(({ seconds }) => seconds).sort((a, b) => a - b), 0.5),
    };
  };
  const levels = CPU_LEVELS.filter((own) => rounds.some(({ level }) => level === own)).map((own) => {
    const { winRate, seconds } = measure(rounds.filter(({ level }) => level === own));
    return { level: own, winRate, seconds };
  });
  const judged = rounds.filter(({ level }) => isJudged(level));
  const all = measure(judged);
  return {
    matchup: games.join(" vs "),
    rulePreset,
    ...all,
    meetsWins: isMirror ? null : sharesWithin(judged, TARGETS.share)
      && TARGETS.levels.every((own) => sharesWithin(judged.filter(({ level }) => level === own), TARGETS.levelShare)),
    meetsLength: within(all.seconds / 60, TARGETS.minutes),
    levels,
  };
}

/** The report's section on balance, as lines. */
export function balanceMarkdown(matchups: readonly MatchupResult[]): string[] {
  const met = (meets: boolean | null) => (meets === null ? "–" : meets ? "met" : "**missed**");
  const range = ([low, high]: readonly [number, number]) => `${low}–${high}`;
  const levels = `levels ${TARGETS.levels[0]}–${TARGETS.levels.at(-1)}`;
  return [
    "", "## Balance", "",
    "CPUs of equal level on the same preset. Wins are the first game's share of rounds with one winner. The range is a 95% confidence interval. " +
      `Targets for ${levels}: ${range(TARGETS.share)}% together and ${range(TARGETS.levelShare)}% at each level, and a median of ${range(TARGETS.minutes)} minutes. ` +
      "Missing one doesn't fail the playtest.", "",
    table(
      ["Matchup", "Preset", `Wins, ${levels}`, "Target", `Median, ${levels}`, "Target", ...CPU_LEVELS.map((level) => `Level ${level}`)],
      matchups.map((m) => [
        m.matchup, m.rulePreset, m.winRate ? `${m.winRate.percent}% (${m.winRate.low}–${m.winRate.high}%)` : "–", met(m.meetsWins),
        time(m.seconds), met(m.meetsLength),
        ...CPU_LEVELS.map((level) => {
          const own = m.levels.find((l) => l.level === level);
          return own ? `${own.winRate ? `${own.winRate.percent}%, ` : ""}${time(own.seconds)}` : "–";
        }),
      ]),
    ),
  ];
}
