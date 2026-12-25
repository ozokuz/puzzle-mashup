import type { LockLimits } from "../falling";
import type { RulePreset } from "../gameModes";

/** GDD 2.1. All times are frames. */
export interface TetraRules {
  randomizer: "uniform" | "sevenBag";
  nextShown: number;
  /** Kicks and half turns. */
  fullRotation: boolean;
  gravity: number;
  softDrop: number;
  /** Null locks on a failed gravity step. */
  lock: LockLimits | null;
  repeatDelay: number;
  repeatInterval: number;
  holdGhostHardDrop: boolean;
  /** Garbage rows sent for clearing 0–4 lines. */
  attackRows: readonly number[];
  /** Spins, combo, back-to-back and perfect clear. Null leaves them all out. */
  bonuses: TetraBonuses | null;
}

export interface TetraBonuses {
  /** Garbage rows for 0–3 lines. */
  tSpinRows: readonly number[];
  /** T-spin minis and spins with another piece. */
  otherSpinRows: readonly number[];
  maxComboRows: number;
  perfectClearRows: number;
}

export const TETRA_WIDTH = 10;
export const TETRA_VISIBLE_HEIGHT = 20;
export const TETRA_HEIGHT = TETRA_VISIBLE_HEIGHT + 2;

/** The clear delay: from a lock that clears until the full rows go and the next piece appears. Without a clear there is no wait. */
export const CLEAR_FRAMES = 20;

export const TETRA_RULES: Record<RulePreset, TetraRules> = {
  classic: {
    randomizer: "uniform",
    nextShown: 1,
    fullRotation: false,
    gravity: 48,
    softDrop: 2,
    lock: null,
    repeatDelay: 16,
    repeatInterval: 6,
    holdGhostHardDrop: false,
    attackRows: [0, 0, 1, 2, 4],
    bonuses: null,
  },
  modern: {
    randomizer: "sevenBag",
    nextShown: 5,
    fullRotation: true,
    gravity: 42,
    softDrop: 2,
    lock: { groundedFrames: 30, maxResets: 15 },
    repeatDelay: 10,
    repeatInterval: 2,
    holdGhostHardDrop: true,
    attackRows: [0, 0, 1, 2, 4],
    bonuses: { tSpinRows: [0, 2, 4, 6], otherSpinRows: [0, 0, 1, 2], maxComboRows: 4, perfectClearRows: 6 },
  },
};
