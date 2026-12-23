import type { RulePreset } from "../gameModes";

/** GDD 2.1. All times are frames. Modern and its extra options arrive with their own ticket. */
export interface TetraRules {
  randomizer: "uniform";
  nextShown: number;
  gravity: number;
  softDrop: number;
  lock: "failedGravityStep";
  repeatDelay: number;
  repeatInterval: number;
  /** Garbage rows sent for clearing 0–4 lines. */
  attackRows: readonly number[];
}

export const TETRA_WIDTH = 10;
export const TETRA_VISIBLE_HEIGHT = 20;
export const TETRA_HEIGHT = TETRA_VISIBLE_HEIGHT + 2;

export const TETRA_RULES: Partial<Record<RulePreset, TetraRules>> = {
  classic: {
    randomizer: "uniform",
    nextShown: 1,
    gravity: 48,
    softDrop: 2,
    lock: "failedGravityStep",
    repeatDelay: 16,
    repeatInterval: 6,
    attackRows: [0, 0, 1, 2, 4],
  },
};
