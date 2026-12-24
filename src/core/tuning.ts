import type { BoardGame } from "./gameModes";
import { checksumPlain, fields } from "./plainData";

export type GarbageGame = BoardGame;

/** The five settings a host can change (GDD 3.5). Plain integer data, the same for the whole match. */
export interface MatchTuning {
  /** The overall multiplier, in percent. */
  multiplierPercent: number;
  /** Matchup percentages by sender, then receiver. */
  matchups: Partial<Record<GarbageGame, Partial<Record<GarbageGame, number>>>>;
  /** The most that lands at once, in units. */
  landingLimits: Record<GarbageGame, number>;
  travelFrames: number;
  /** How many placements opener protection lasts, scaled for Panel by `openerActions`. 0 turns it off. */
  openerPlacements: number;
}

/** GDD 3.2 and 3.3. */
export const DEFAULT_TUNING: MatchTuning = {
  multiplierPercent: 100,
  matchups: {
    tetra: { tetra: 100, blob: 35, capsule: 75, panel: 25 },
    blob: { tetra: 45, blob: 10, capsule: 33, panel: 10 },
    capsule: { tetra: 200, blob: 60, capsule: 275, panel: 40 },
    panel: { tetra: 100, blob: 40, capsule: 60, panel: 50 },
    fusion: { fusion: 100 },
  },
  landingLimits: { tetra: 48, blob: 24, capsule: 4, panel: 24, fusion: 16 },
  travelFrames: 20,
  openerPlacements: 14,
};

/**
 * The defaults before #24. Settings saved back then hold all of them, changed or not. Every value is written
 * out, because these must stay when `DEFAULT_TUNING` changes again.
 */
const FIRST_DEFAULTS: MatchTuning = {
  multiplierPercent: 100,
  matchups: {
    tetra: { tetra: 100, blob: 50, capsule: 33, panel: 50 },
    blob: { tetra: 100, blob: 75, capsule: 33, panel: 50 },
    capsule: { tetra: 100, blob: 100, capsule: 100, panel: 100 },
    panel: { tetra: 100, blob: 75, capsule: 33, panel: 100 },
    fusion: { fusion: 100 },
  },
  landingLimits: { tetra: 48, blob: 24, capsule: 4, panel: 24, fusion: 16 },
  travelFrames: 20,
  openerPlacements: 14,
};

/**
 * Raise it when a default changes. Settings are saved with it, so that only a tuning from before the change
 * can move to the new defaults, and not one that the host has set to the old values since.
 */
export const DEFAULTS_VERSION = 2;

/** For tuning saved with another `DEFAULTS_VERSION`: the new defaults if the host had never changed it. */
export function renewTuning(saved: MatchTuning): MatchTuning {
  return checksumPlain(saved) === checksumPlain(FIRST_DEFAULTS) ? DEFAULT_TUNING : saved;
}

/**
 * Opener protection for a Panel player, in swaps (GDD 3.3 and 11). Measured with `pnpm opener-swaps`: what
 * a level 3 CPU swaps in the median time that other games take for 14 placements, and at least 15.
 */
export const PANEL_OPENER_SWAPS = 23;

/** How many placements, or swaps in Panel, are protected. The host's setting changes both alike. */
export function openerActions({ openerPlacements }: MatchTuning, game: GarbageGame): number {
  if (game !== "panel") return openerPlacements;
  return Math.round((openerPlacements * PANEL_OPENER_SWAPS) / DEFAULT_TUNING.openerPlacements);
}

export function matchupPercent({ matchups }: MatchTuning, sender: GarbageGame, receiver: GarbageGame): number {
  const percent = matchups[sender]?.[receiver];
  if (percent === undefined) throw new Error(`No matchup percentage for ${sender} against ${receiver}`);
  return percent;
}

const steps = (from: number, to: number, by: number) =>
  Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by);
const including = (values: number[], ...more: number[]) => [...new Set([...values, ...more])].sort((a, b) => a - b);

/** The values a host can pick, lowest first. Today's default and the first one are always among them. */
export const TUNING_CHOICES = {
  multiplierPercent: steps(25, 300, 25),
  matchup: (sender: GarbageGame, receiver: GarbageGame) =>
    including(steps(5, 200, 5), matchupPercent(DEFAULT_TUNING, sender, receiver), matchupPercent(FIRST_DEFAULTS, sender, receiver)),
  landingLimit: (receiver: GarbageGame) =>
    including(receiver === "capsule" || receiver === "fusion" ? steps(1, 32, 1) : steps(6, 120, 6), DEFAULT_TUNING.landingLimits[receiver]),
  travelFrames: steps(0, 120, 5),
  openerPlacements: steps(0, 40, 1),
};

export function setMatchup(tuning: MatchTuning, sender: GarbageGame, receiver: GarbageGame, percent: number): MatchTuning {
  return { ...tuning, matchups: { ...tuning.matchups, [sender]: { ...tuning.matchups[sender], [receiver]: percent } } };
}

export function setLandingLimit(tuning: MatchTuning, receiver: GarbageGame, units: number): MatchTuning {
  return { ...tuning, landingLimits: { ...tuning.landingLimits, [receiver]: units } };
}

/** Reads saved or received tuning. Anything a host couldn't have picked falls back to its default. */
export function readTuning(raw: unknown): MatchTuning {
  const source = fields(raw);
  const pick = (value: unknown, choices: readonly number[], normal: number) =>
    choices.includes(value as number) ? (value as number) : normal;
  let tuning: MatchTuning = {
    ...DEFAULT_TUNING,
    multiplierPercent: pick(source.multiplierPercent, TUNING_CHOICES.multiplierPercent, DEFAULT_TUNING.multiplierPercent),
    travelFrames: pick(source.travelFrames, TUNING_CHOICES.travelFrames, DEFAULT_TUNING.travelFrames),
    openerPlacements: pick(source.openerPlacements, TUNING_CHOICES.openerPlacements, DEFAULT_TUNING.openerPlacements),
  };
  for (const [sender, row] of Object.entries(DEFAULT_TUNING.matchups) as [GarbageGame, Record<GarbageGame, number>][]) {
    for (const [receiver, normal] of Object.entries(row) as [GarbageGame, number][]) {
      const saved = fields(fields(source.matchups)[sender])[receiver];
      tuning = setMatchup(tuning, sender, receiver, pick(saved, TUNING_CHOICES.matchup(sender, receiver), normal));
    }
  }
  for (const [receiver, normal] of Object.entries(DEFAULT_TUNING.landingLimits) as [GarbageGame, number][]) {
    const saved = fields(source.landingLimits)[receiver];
    tuning = setLandingLimit(tuning, receiver, pick(saved, TUNING_CHOICES.landingLimit(receiver), normal));
  }
  return tuning;
}
