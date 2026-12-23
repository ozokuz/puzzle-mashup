import { describeBoard } from "../../src/core/board";
import { relative } from "node:path";
import { FRAMES_PER_SECOND } from "../../src/core/match";
import type { PlaytestCase, RoundOutcome, RoundResult } from "./playRound";
import { describePlayer } from "./players";
import { mergeCounters, percentile, type Counters } from "./stats";

/** A round as the report keeps it: a problem's inputs are in a file of their own. */
export type ReportedRound = Omit<RoundResult, "problem"> & { problem?: { message: string; file: string } };

export interface SeatSummary {
  label: string;
  /** Rounds won alone, among finished rounds. */
  wins: number;
  totals: Counters;
}

export interface CaseSummary {
  name: string;
  seeds: { first: number; last: number };
  rounds: number;
  outcomes: Record<RoundOutcome, number>;
  /** Finished rounds with more than one winner. */
  draws: number;
  /** Of finished rounds. */
  seconds: { shortest: number; p10: number; median: number; p90: number; longest: number };
  endedInFirstMinute: number;
  simulatedMinutes: number;
  seats: SeatSummary[];
  problems: { seed: number; outcome: RoundOutcome; message: string; file: string }[];
}

/** One CPU level against the one below it at the same game, over both seats. */
export interface LevelStep {
  board: string;
  higher: number;
  lower: number;
  /** Finished rounds with one winner. */
  decided: number;
  wins: number;
  draws: number;
  /** The higher level's share of decided rounds in percent, with its 95% confidence interval. */
  winRate: { percent: number; low: number; high: number };
}

export interface PlaytestReport {
  plan: string;
  passed: boolean;
  /** Only in plans where CPU levels play each other. */
  levels?: LevelStep[];
  cases: CaseSummary[];
}

export function summarize(test: PlaytestCase, rounds: readonly ReportedRound[]): CaseSummary {
  const finished = rounds.filter((r) => r.outcome === "finished");
  const outcomes = { finished: 0, overLimit: 0, failed: 0, replayDiffered: 0 };
  for (const { outcome } of rounds) outcomes[outcome]++;
  const seconds = finished.map((r) => r.frames / FRAMES_PER_SECOND).sort((a, b) => a - b);
  const at = (share: number) => Math.round(percentile(seconds, share) * 10) / 10;
  const seeds = rounds.map((r) => r.seed);
  return {
    name: test.name,
    seeds: { first: Math.min(...seeds), last: Math.max(...seeds) },
    rounds: rounds.length,
    outcomes,
    draws: finished.filter((r) => r.winners.length > 1).length,
    seconds: { shortest: at(0), p10: at(0.1), median: at(0.5), p90: at(0.9), longest: at(1) },
    endedInFirstMinute: seconds.filter((s) => s < 60).length,
    simulatedMinutes: Math.round(rounds.reduce((sum, r) => sum + r.frames, 0) / FRAMES_PER_SECOND / 60),
    seats: test.match.seats.map(({ board }, seat) => ({
      label: `${describeBoard(board)} (${describePlayer(test.players[seat]!)})`,
      wins: finished.filter((r) => r.winners.length === 1 && r.winners[0] === seat).length,
      totals: mergeCounters(rounds.map((r) => r.seats[seat]!)),
    })),
    problems: rounds.flatMap(({ seed, outcome, problem }) =>
      // From the working folder, with "/" on Windows too, so the report is the same on every machine.
      problem ? [{ seed, outcome, ...problem, file: relative("", problem.file).replaceAll("\\", "/") }] : [],
    ),
  };
}

/** Rounds over the limit don't fail a playtest by themselves: #3 has them investigated and reported. */
export function buildReport(plan: string, cases: CaseSummary[], levels: LevelStep[] = []): PlaytestReport {
  const clean = cases.every((c) => c.rounds > 0 && c.outcomes.failed + c.outcomes.replayDiffered === 0);
  // #3: each level wins most rounds against the one below, and luck isn't a likely explanation.
  const ordered = levels.every(({ winRate }) => winRate.low > 50);
  return { plan, passed: cases.length > 0 && clean && ordered, ...(levels.length > 0 ? { levels } : {}), cases };
}

/** Adds up the cases in which two CPU levels play the same game and preset. `cases` and `summaries` go together. */
export function compareLevels(cases: readonly PlaytestCase[], summaries: readonly CaseSummary[]): LevelStep[] {
  const steps = new Map<string, Omit<LevelStep, "winRate">>();
  cases.forEach(({ match, players }, i) => {
    const [a, b] = players;
    const [first, second] = match.seats.map(({ board }) => `${describeBoard(board)}`);
    if (a?.kind !== "cpu" || b?.kind !== "cpu" || a.level === b.level || first !== second) return;
    const [higher, lower] = [Math.max(a.level, b.level), Math.min(a.level, b.level)];
    const key = `${first} ${higher} ${lower}`;
    const step = steps.get(key) ?? { board: first!, higher, lower, decided: 0, wins: 0, draws: 0 };
    const { seats, draws } = summaries[i]!;
    step.decided += seats[0]!.wins + seats[1]!.wins;
    step.wins += seats[a.level === higher ? 0 : 1]!.wins;
    step.draws += draws;
    steps.set(key, step);
  });
  return [...steps.values()].map((step) => ({ ...step, winRate: winRate(step.wins, step.decided) }));
}

/** Wilson's 95% interval, which also holds near 0 and 100%. */
function winRate(wins: number, rounds: number): LevelStep["winRate"] {
  if (rounds === 0) return { percent: 0, low: 0, high: 100 };
  const z = 1.96;
  const rate = wins / rounds;
  const center = rate + (z * z) / (2 * rounds);
  const spread = z * Math.sqrt((rate * (1 - rate) + (z * z) / (4 * rounds)) / rounds);
  const percent = (value: number) => Math.round((1000 * value) / (1 + (z * z) / rounds)) / 10;
  return { percent: Math.round(1000 * rate) / 10, low: percent(center - spread), high: percent(center + spread) };
}

const table = (head: string[], rows: (string | number)[][]) =>
  [head, head.map(() => "---"), ...rows].map((cells) => `| ${cells.join(" | ")} |`).join("\n");
const share = (part: number, whole: number) => (whole === 0 ? "–" : `${Math.round((100 * part) / whole)}%`);
const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function toMarkdown(report: PlaytestReport): string {
  const { cases } = report;
  const over = cases.reduce((sum, c) => sum + c.outcomes.overLimit, 0);
  const lines = [
    `# Playtest ${report.plan}: ${report.passed ? "passed" : "FAILED"}`,
    "",
    `${cases.reduce((sum, c) => sum + c.rounds, 0)} rounds, ${cases.reduce((sum, c) => sum + c.simulatedMinutes, 0)} simulated minutes. ` +
      `${over} rounds went over 30 simulated minutes.`,
    "",
    "## Rounds",
    "",
    table(
      ["Case", "Seeds", "Finished", "Over 30 min", "Failed", "Replay differed", "Median length", "10–90%", "Longest", "Ended in 1st minute"],
      cases.map((c) => [
        c.name, `${c.seeds.first}–${c.seeds.last}`, `${c.outcomes.finished} / ${c.rounds}`, c.outcomes.overLimit,
        c.outcomes.failed, c.outcomes.replayDiffered, time(c.seconds.median), `${time(c.seconds.p10)}–${time(c.seconds.p90)}`,
        time(c.seconds.longest), share(c.endedInFirstMinute, c.outcomes.finished),
      ]),
    ),
  ];

  if (report.levels) {
    lines.push("", "## CPU levels", "", "The higher level's share of the rounds with one winner. The range is a 95% confidence interval.", "", table(
      ["Game", "Levels", "Won by the higher", "95% range", "Rounds", "Draws"],
      report.levels.map((l) => [l.board, `${l.higher} vs ${l.lower}`, `${l.winRate.percent}%`, `${l.winRate.low}–${l.winRate.high}%`, l.decided, l.draws]),
    ));
  }

  const versus = cases.filter((c) => c.seats.length > 1);
  if (versus.length > 0) {
    lines.push("", "## Wins", "", table(
      ["Case", "Wins", "Draws"],
      versus.map((c) => [c.name, c.seats.map((s) => `${s.label}: ${share(s.wins, c.outcomes.finished)}`).join("<br>"), c.draws]),
    ));
  }

  lines.push("", "## Play", "", "Averages per round. “Longest” is the highest in any round. Garbage is in units.", "");
  for (const c of cases) {
    for (const seat of c.seats) {
      const counters = Object.entries(seat.totals).map(
        ([name, value]) => `${name} ${name.startsWith("longest") ? value : (value / c.rounds).toFixed(value / c.rounds < 10 ? 2 : 0)}`,
      );
      lines.push(`- **${c.name}**${c.seats.length > 1 ? `, ${seat.label}` : ""}: ${counters.join(", ")}`);
    }
  }

  const problems = cases.flatMap((c) => c.problems.map((p) => [c.name, p.seed, p.outcome, p.message, `\`${p.file}\``]));
  if (problems.length > 0) {
    lines.push("", "## Problems", "", "Play one again with `pnpm playtest --replay <file>`.", "");
    lines.push(table(["Case", "Seed", "Outcome", "Message", "Inputs"], problems));
  }
  return `${lines.join("\n")}\n`;
}
