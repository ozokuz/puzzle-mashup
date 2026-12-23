import type { MatchTuning } from "../../src/core/tuning";

/** What the game remembered before the balance changes of #24. */
export const FIRST_DEFAULTS: MatchTuning = {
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
