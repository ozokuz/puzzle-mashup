import type { MatchEvent } from "../../src/core/events";

/**
 * What one seat did in one round. Counters are named freely, so a new game adds its own in
 * `countEvent` and they reach the reports unasked. Names starting with "longest" are maximums.
 */
export type Counters = Record<string, number>;

const add = (counters: Counters, name: string, amount = 1) => {
  counters[name] = (counters[name] ?? 0) + amount;
};
const raise = (counters: Counters, name: string, value: number) => {
  counters[name] = Math.max(counters[name] ?? 0, value);
};

const LINE_NAMES = ["", "single", "double", "triple", "quad"];
const SPIN_NAMES = { tSpin: "T-spin", mini: "T-spin mini", other: "other spin" };

export function countEvent(counters: Counters, event: MatchEvent): void {
  switch (event.type) {
    case "pieceLocked":
      return add(counters, "pieces");
    case "pieceHeld":
      return add(counters, "holds");
    case "linesCleared": {
      add(counters, "lines", event.lines);
      const spin = event.spin === "none" ? "" : `${SPIN_NAMES[event.spin]} `;
      add(counters, `clears: ${spin}${LINE_NAMES[event.lines]}`);
      if (event.perfectClear) add(counters, "clears: perfect");
      // The streaks are 0 under rules that don't have them.
      if (event.combo > 0) raise(counters, "longest combo", event.combo);
      if (event.backToBack > 0) raise(counters, "longest back-to-back", event.backToBack);
      return;
    }
    case "blobsPopped":
      add(counters, "blobs popped", event.blobs);
      add(counters, "points", event.points);
      if (event.garbage > 0) add(counters, "garbage popped", event.garbage);
      if (event.allClear) add(counters, "all clears");
      add(counters, `links: ${event.chain}`);
      return raise(counters, "longest chain", event.chain);
    case "capsulesCleared":
      add(counters, "lines", event.lines);
      if (event.viruses > 0) add(counters, "viruses cleared", event.viruses);
      if (event.emptied) add(counters, "bottles emptied");
      add(counters, `links: ${event.chain}`);
      return raise(counters, "longest chain", event.chain);
    case "virusesRaised":
      return add(counters, event.garbage ? "garbage rows" : "raises");
    case "fusionCleared":
      add(counters, "lines", event.lines);
      add(counters, `links: ${event.chain}`);
      if (event.viruses > 0) add(counters, "viruses cleared", event.viruses);
      for (const game of event.games) add(counters, `clears: ${game}`);
      return raise(counters, "longest chain", event.chain);
    case "panelsSwapped":
      return add(counters, "swaps");
    case "panelsCleared":
      add(counters, "panels cleared", event.panels);
      if (event.blocks > 0) add(counters, "garbage blocks turned", event.blocks);
      add(counters, `clears: ${event.panels >= 11 ? "11 or more" : event.panels} panels`);
      add(counters, `links: ${event.chain}`);
      return raise(counters, "longest chain", event.chain);
    case "attack":
      return add(counters, "attack", event.units);
    case "garbageCancelled":
      return add(counters, "garbage cancelled", event.units);
    case "garbageSent":
      return add(counters, "garbage sent", event.units);
    case "garbageLanded":
      return add(counters, "garbage landed", event.units);
  }
}

/** Adds up rounds, keeping the maximum of "longest" counters. */
export function mergeCounters(all: readonly Counters[]): Counters {
  const total: Counters = {};
  for (const counters of all) {
    for (const [name, value] of Object.entries(counters)) (name.startsWith("longest") ? raise : add)(total, name, value);
  }
  return Object.fromEntries(Object.entries(total).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The value below which `share` of the sorted numbers fall. */
export function percentile(sorted: readonly number[], share: number): number {
  return sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!;
}

/** A share of rounds in percent, with its 95% confidence interval. */
export interface WinRate {
  percent: number;
  low: number;
  high: number;
}

/** Wilson's 95% interval, which also holds near 0 and 100%. */
export function winRate(wins: number, rounds: number): WinRate {
  if (rounds === 0) return { percent: 0, low: 0, high: 100 };
  const z = 1.96;
  const rate = wins / rounds;
  const center = rate + (z * z) / (2 * rounds);
  const spread = z * Math.sqrt((rate * (1 - rate) + (z * z) / (4 * rounds)) / rounds);
  const percent = (value: number) => Math.round((1000 * value) / (1 + (z * z) / rounds)) / 10;
  return { percent: Math.round(1000 * rate) / 10, low: percent(center - spread), high: percent(center + spread) };
}
