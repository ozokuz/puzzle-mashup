import type { RulePreset } from "../gameModes";
import type { LockLimits } from "../falling";

/** GDD 2.2. All times are frames. */
export interface BlobRules {
  colors: number;
  nextShown: number;
  gravity: number;
  softDrop: number;
  lock: LockLimits;
  repeatDelay: number;
  repeatInterval: number;
  halfTurn: boolean;
  ghostHardDrop: boolean;
  /** Garbage added to the first pop of the chain after an all clear. 0 means no such bonus. */
  allClearUnits: number;
}

export const BLOB_WIDTH = 6;
export const BLOB_VISIBLE_HEIGHT = 12;
export const BLOB_HEIGHT = BLOB_VISIBLE_HEIGHT + 1;
/** The spawn cell: column 3, top visible row. A blob here after settling is a top-out. */
export const BLOB_SPAWN_X = 2;
export const BLOB_SPAWN_Y = BLOB_VISIBLE_HEIGHT - 1;

/** After a lock or landed garbage, if nothing pops. Fusion waits this long in any case. */
export const SETTLE_FRAMES = 18;
/** After a pop, if it was the last. Fusion waits this long in any case. */
export const LINK_FRAMES = 24;
/** The clear delay: before every pop, whatever led to it. */
export const CLEAR_FRAMES = 42;

export const BLOB_RULES: Record<RulePreset, BlobRules> = {
  classic: {
    colors: 5,
    nextShown: 2,
    gravity: 36,
    softDrop: 2,
    lock: { groundedFrames: 30, maxResets: 15 },
    repeatDelay: 12,
    repeatInterval: 4,
    halfTurn: false,
    ghostHardDrop: false,
    allClearUnits: 0,
  },
  modern: {
    colors: 4,
    nextShown: 3,
    gravity: 30,
    softDrop: 2,
    lock: { groundedFrames: 30, maxResets: 15 },
    repeatDelay: 10,
    repeatInterval: 2,
    halfTurn: true,
    ghostHardDrop: true,
    allClearUnits: 30,
  },
};
