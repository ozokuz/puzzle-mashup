import type { CpuLevel } from "../../src/core/cpu/levels";
import { FRAMES_PER_SECOND } from "../../src/core/match";
import { boardsOf } from "../../src/core/swap";
import { table, time } from "./markdown";
import type { PlaytestCase } from "./playRound";
import type { ReportedRound } from "./report";
import { mergeCounters, percentile } from "./stats";

/** How far a swap combo can get, in percent. */
export const COMBO_BONUSES = [25, 50, 75, 100] as const;

/** Rounds of Swap between two equal CPUs on one computer, added up by set of games or by level. */
export interface SwapResult {
  /** Seconds from one swap to the next. */
  interval: number;
  /** Either the set of games, over all levels, or the level, over all sets. */
  games?: string;
  level?: CpuLevel;
  /** Finished rounds. */
  rounds: number;
  medianSeconds: number;
  /** Rounds that ended without a single swap. */
  endedBeforeSwap: number;
  /** Rounds in which somebody got a swap combo. */
  withCombo: number;
  /** Per player, for the time they played. */
  combosPerMinute: number;
  /** For each of `COMBO_BONUSES`, how many swap combos got that far. The first is all of them. */
  combos: number[];
  /** Players who lost, and those of them who did within a second of a swap. */
  toppedOut: number;
  toppedOutAtSwap: number;
}

export function compareSwaps(cases: readonly PlaytestCase[], rounds: readonly (readonly ReportedRound[])[]): SwapResult[] {
  const groups = new Map<string, Pick<SwapResult, "interval" | "games" | "level"> & { rounds: ReportedRound[] }>();
  cases.forEach(({ match, players, link, pressure }, i) => {
    const [a, b] = players;
    if (match.swapFrames === undefined || players.length !== 2 || link || pressure) return;
    if (a?.kind !== "cpu" || b?.kind !== "cpu" || a.level !== b.level) return;
    const interval = match.swapFrames / FRAMES_PER_SECOND;
    // Each player may have the set in an order of their own.
    const games = [...new Set(match.seats.flatMap(boardsOf).map(({ gameMode }) => gameMode))].sort().join(" + ");
    for (const group of [{ interval, level: a.level }, { interval, games }]) {
      const key = JSON.stringify(group);
      const own = groups.get(key) ?? { ...group, rounds: [] };
      own.rounds.push(...rounds[i]!.filter(({ outcome }) => outcome === "finished"));
      groups.set(key, own);
    }
  });
  return [...groups.values()].map(({ rounds: own, ...group }) => {
    const totals = mergeCounters(own.flatMap(({ seats }) => seats));
    const combos = COMBO_BONUSES.map((bonus) => totals[`swap combos: ${bonus}%`] ?? 0);
    const minutes = own.reduce((sum, { frames, seats }) => sum + frames * seats.length, 0) / FRAMES_PER_SECOND / 60;
    return {
      ...group,
      rounds: own.length,
      medianSeconds: percentile(own.map(({ frames }) => frames / FRAMES_PER_SECOND).sort((a, b) => a - b), 0.5),
      endedBeforeSwap: own.filter(({ seats }) => seats.every((seat) => !seat["board swaps"])).length,
      withCombo: own.filter(({ seats }) => seats.some((seat) => seat["swap combos: 25%"])).length,
      combosPerMinute: minutes === 0 ? 0 : Math.round((100 * combos[0]!) / minutes) / 100,
      combos,
      toppedOut: Object.entries(totals).reduce((sum, [name, value]) => sum + (name.startsWith("topped out: ") ? value : 0), 0),
      toppedOutAtSwap: totals["topped out within a second of a swap"] ?? 0,
    };
  });
}

const share = (part: number, whole: number) => (whole === 0 ? "–" : `${Math.round((100 * part) / whole)}%`);

export function swapMarkdown(results: readonly SwapResult[]): string[] {
  const rows = (own: readonly SwapResult[], nameOf: (result: SwapResult) => string) => own.map((r) => [
    nameOf(r), `${r.interval} s`, r.rounds, time(r.medianSeconds), share(r.endedBeforeSwap, r.rounds), share(r.withCombo, r.rounds),
    r.combosPerMinute.toFixed(2), r.combos[0]!, ...r.combos.slice(1).map((count) => share(count, r.combos[0]!)), share(r.toppedOutAtSwap, r.toppedOut),
  ]);
  const heads = [
    "Interval", "Rounds", "Median length", "Ended before a swap", "Rounds with a swap combo", "Combos per player and minute", "Swap combos",
    ...COMBO_BONUSES.slice(1).map((bonus) => `Reached ${bonus}%`), "Lost within 1 s of a swap",
  ];
  return [
    "", "## Swap", "", "Rounds between two equal CPUs on one computer. Every swap combo gives 25% at least, so the shares are of all swap combos.",
    "", "### By CPU level", "", table(["Level", ...heads], rows(results.filter(({ level }) => level !== undefined), ({ level }) => `${level}`)),
    "", "### By set of games", "", table(["Games", ...heads], rows(results.filter(({ games }) => games !== undefined), ({ games }) => games!)),
  ];
}
