import { GAME_MODES, RULE_PRESETS, type BoardGame, type GameMode, type RulePreset } from "./gameModes";
import { checksumPlain, fields } from "./plainData";

export type GarbageGame = BoardGame;

/** Whoever an attack goes to: a game mode with its rule preset, or Fusion, which has none. Any `BoardSetup` will do. */
export type GarbageReceiver = { gameMode: GameMode; rulePreset: RulePreset } | { gameMode: "fusion" };

/** Matchup percentages by sender, then receiver. */
type MatchupTable = Record<GameMode, Record<GameMode, number>>;

/** The five settings a host can change (GDD 3.5). Plain integer data, the same for the whole match. */
export interface MatchTuning {
  /** The overall multiplier, in percent. */
  multiplierPercent: number;
  /** By the receiver's rule preset. Use `matchupPercent` and `setMatchup`. */
  matchups: Record<RulePreset, MatchupTable>;
  /** The matchup percentage of Fusion against Fusion. */
  fusionPercent: number;
  /** The most that lands at once, in units. */
  landingLimits: Record<GarbageGame, number>;
  travelFrames: number;
  /** How many placements opener protection lasts, scaled for Panel by `openerActions`. 0 turns it off. */
  openerPlacements: number;
}

/** GDD 3.2 and 3.3. When any of it changes, see "Changing garbage defaults" in docs/architecture.md. */
export const DEFAULT_TUNING: MatchTuning = {
  multiplierPercent: 100,
  matchups: {
    classic: {
      tetra: { tetra: 100, blob: 30, capsule: 68, panel: 130 },
      blob: { tetra: 60, blob: 100, capsule: 45, panel: 55 },
      capsule: { tetra: 200, blob: 52, capsule: 100, panel: 205 },
      panel: { tetra: 80, blob: 14, capsule: 34, panel: 100 },
    },
    modern: {
      tetra: { tetra: 100, blob: 15, capsule: 25, panel: 40 },
      blob: { tetra: 85, blob: 100, capsule: 35, panel: 50 },
      capsule: { tetra: 415, blob: 90, capsule: 100, panel: 200 },
      panel: { tetra: 160, blob: 33, capsule: 48, panel: 100 },
    },
  },
  fusionPercent: 100,
  landingLimits: { tetra: 48, blob: 24, capsule: 4, panel: 24, fusion: 16 },
  travelFrames: 20,
  openerPlacements: 14,
};

/** What earlier defaults had in common. Written out, because it must stay when `DEFAULT_TUNING` changes. */
const OLD_REST = {
  multiplierPercent: 100,
  fusionPercent: 100,
  landingLimits: { tetra: 48, blob: 24, capsule: 4, panel: 24, fusion: 16 },
  travelFrames: 20,
  openerPlacements: 14,
};
/** Defaults from before #67 had one table. It counted for both presets, so that is how it is read now. */
const forBothPresets = (table: MatchupTable): MatchTuning => ({ ...OLD_REST, matchups: { classic: table, modern: table } });

/** Every earlier set of defaults. Settings saved back then hold all the values, changed or not. */
const OLD_DEFAULTS: readonly MatchTuning[] = [
  // Before #24.
  forBothPresets({
    tetra: { tetra: 100, blob: 50, capsule: 33, panel: 50 },
    blob: { tetra: 100, blob: 75, capsule: 33, panel: 50 },
    capsule: { tetra: 100, blob: 100, capsule: 100, panel: 100 },
    panel: { tetra: 100, blob: 75, capsule: 33, panel: 100 },
  }),
  // From #24 (merged as #56) until #68.
  forBothPresets({
    tetra: { tetra: 100, blob: 35, capsule: 75, panel: 25 },
    blob: { tetra: 45, blob: 10, capsule: 33, panel: 10 },
    capsule: { tetra: 200, blob: 60, capsule: 275, panel: 40 },
    panel: { tetra: 100, blob: 40, capsule: 60, panel: 50 },
  }),
  // From #68 until #93.
  {
    ...OLD_REST,
    matchups: {
      classic: {
        tetra: { tetra: 100, blob: 35, capsule: 75, panel: 120 },
        blob: { tetra: 50, blob: 15, capsule: 45, panel: 20 },
        capsule: { tetra: 175, blob: 45, capsule: 240, panel: 150 },
        panel: { tetra: 90, blob: 10, capsule: 45, panel: 70 },
      },
      modern: {
        tetra: { tetra: 100, blob: 15, capsule: 25, panel: 40 },
        blob: { tetra: 30, blob: 12, capsule: 33, panel: 25 },
        capsule: { tetra: 200, blob: 90, capsule: 200, panel: 170 },
        panel: { tetra: 120, blob: 35, capsule: 50, panel: 70 },
      },
    },
  },
];

/**
 * Raise it when a default changes. Settings are saved with it, so that only a tuning from before the change
 * can move to the new defaults, and not one that the host has set to old values since.
 */
export const DEFAULTS_VERSION = 5;

/** For tuning saved with another `DEFAULTS_VERSION`: the new defaults if it equals any earlier ones. */
export function renewTuning(saved: MatchTuning): MatchTuning {
  return OLD_DEFAULTS.some((old) => checksumPlain(old) === checksumPlain(saved)) ? DEFAULT_TUNING : saved;
}

/**
 * Opener protection for a Panel player, in swaps (GDD 3.3 and 11). Measured with `pnpm opener-swaps`: what
 * a level 4 CPU (level 3 before #90) swaps in the median time that other games take for 14 placements, and at least 15. The tool now says 17, for the slower level 3 of today.
 */
export const PANEL_OPENER_SWAPS = 23;

/** How many placements, or swaps in Panel, are protected. The host's setting changes both alike. */
export function openerActions({ openerPlacements }: MatchTuning, game: GarbageGame): number {
  if (game !== "panel") return openerPlacements;
  return Math.round((openerPlacements * PANEL_OPENER_SWAPS) / DEFAULT_TUNING.openerPlacements);
}

export function matchupPercent(tuning: MatchTuning, sender: GarbageGame, receiver: GarbageReceiver): number {
  if (sender === "fusion" && receiver.gameMode === "fusion") return tuning.fusionPercent;
  if (sender === "fusion" || receiver.gameMode === "fusion") throw noMatchup(sender, receiver);
  return tuning.matchups[receiver.rulePreset][sender][receiver.gameMode];
}

function noMatchup(sender: GarbageGame, receiver: GarbageReceiver): Error {
  return new Error(`No matchup percentage for ${sender} against ${receiver.gameMode}`);
}

const steps = (from: number, to: number, by: number) =>
  Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by);
const including = (values: number[], ...more: number[]) => [...new Set([...values, ...more])].sort((a, b) => a - b);

/** The values a host can pick, lowest first. Today's defaults and all earlier ones are always among them. */
export const TUNING_CHOICES = {
  multiplierPercent: steps(25, 300, 25),
  matchup: (sender: GarbageGame, receiver: GarbageReceiver) =>
    including(steps(5, 200, 5), ...[DEFAULT_TUNING, ...OLD_DEFAULTS].map((tuning) => matchupPercent(tuning, sender, receiver))),
  landingLimit: (receiver: GarbageGame) =>
    including(receiver === "capsule" || receiver === "fusion" ? steps(1, 32, 1) : steps(6, 120, 6), DEFAULT_TUNING.landingLimits[receiver]),
  travelFrames: steps(0, 120, 5),
  openerPlacements: steps(0, 40, 1),
};

export function setMatchup(tuning: MatchTuning, sender: GarbageGame, receiver: GarbageReceiver, percent: number): MatchTuning {
  if (sender === "fusion" && receiver.gameMode === "fusion") return { ...tuning, fusionPercent: percent };
  if (sender === "fusion" || receiver.gameMode === "fusion") throw noMatchup(sender, receiver);
  const { rulePreset, gameMode } = receiver;
  const table = tuning.matchups[rulePreset];
  return { ...tuning, matchups: { ...tuning.matchups, [rulePreset]: { ...table, [sender]: { ...table[sender], [gameMode]: percent } } } };
}

export function setLandingLimit(tuning: MatchTuning, receiver: GarbageGame, units: number): MatchTuning {
  return { ...tuning, landingLimits: { ...tuning.landingLimits, [receiver]: units } };
}

/**
 * Reads saved or received tuning. Anything a host couldn't have picked falls back to its default.
 * Before #67, `matchups` was a single table for both presets, with Fusion in it.
 */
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
  const readMatchup = (saved: unknown, sender: GarbageGame, receiver: GarbageReceiver) => {
    tuning = setMatchup(tuning, sender, receiver, pick(saved, TUNING_CHOICES.matchup(sender, receiver), matchupPercent(DEFAULT_TUNING, sender, receiver)));
  };
  const matchups = fields(source.matchups);
  for (const rulePreset of RULE_PRESETS) {
    const table = fields(matchups[rulePreset] ?? matchups);
    for (const sender of GAME_MODES) {
      for (const gameMode of GAME_MODES) readMatchup(fields(table[sender])[gameMode], sender, { gameMode, rulePreset });
    }
  }
  readMatchup(source.fusionPercent ?? fields(matchups.fusion).fusion, "fusion", { gameMode: "fusion" });
  for (const [receiver, normal] of Object.entries(DEFAULT_TUNING.landingLimits) as [GarbageGame, number][]) {
    const saved = fields(source.landingLimits)[receiver];
    tuning = setLandingLimit(tuning, receiver, pick(saved, TUNING_CHOICES.landingLimit(receiver), normal));
  }
  return tuning;
}
