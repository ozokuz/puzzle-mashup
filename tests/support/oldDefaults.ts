import type { MatchTuning } from "../../src/core/tuning";

const REST = {
  multiplierPercent: 100,
  landingLimits: { tetra: 48, blob: 24, capsule: 4, panel: 24, fusion: 16 },
  travelFrames: 20,
  openerPlacements: 14,
};

/** What the game saved before the balance changes of #24, when a matchup had one percentage for both rule presets. */
export const SAVED_FIRST_DEFAULTS = {
  ...REST,
  matchups: {
    tetra: { tetra: 100, blob: 50, capsule: 33, panel: 50 },
    blob: { tetra: 100, blob: 75, capsule: 33, panel: 50 },
    capsule: { tetra: 100, blob: 100, capsule: 100, panel: 100 },
    panel: { tetra: 100, blob: 75, capsule: 33, panel: 100 },
    fusion: { fusion: 100 },
  },
};

/** The same after them (#56). */
export const SAVED_SECOND_DEFAULTS = {
  ...REST,
  matchups: {
    tetra: { tetra: 100, blob: 35, capsule: 75, panel: 25 },
    blob: { tetra: 45, blob: 10, capsule: 33, panel: 10 },
    capsule: { tetra: 200, blob: 60, capsule: 275, panel: 40 },
    panel: { tetra: 100, blob: 40, capsule: 60, panel: 50 },
    fusion: { fusion: 100 },
  },
};

/** Tuning saved back then as it is now: every percentage counts for both rule presets. */
export function forBothPresets({ matchups: { fusion, ...table }, ...rest }: typeof SAVED_FIRST_DEFAULTS): MatchTuning {
  return { ...rest, matchups: { classic: table, modern: table }, fusionPercent: fusion.fusion };
}

/** The percentages of #56, for tests whose numbers or recordings were made with them, so that no change of balance touches those. */
export const RECORDED_TUNING: MatchTuning = forBothPresets(SAVED_SECOND_DEFAULTS);
