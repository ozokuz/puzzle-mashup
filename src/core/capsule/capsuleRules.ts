import type { LockLimits } from "../falling";
import type { RulePreset } from "../gameModes";

/** GDD 2.3. All times are frames. */
export interface CapsuleRules {
  nextShown: number;
  gravity: number;
  softDrop: number;
  /** Null locks on a failed gravity step. */
  lock: LockLimits | null;
  repeatDelay: number;
  repeatInterval: number;
  /** Turns move out of the way in every direction. Without it, only one cell left when lying down. */
  kicks: boolean;
  halfTurn: boolean;
  ghostHardDrop: boolean;
}

export const CAPSULE_WIDTH = 8;
export const CAPSULE_VISIBLE_HEIGHT = 16;
export const CAPSULE_HEIGHT = CAPSULE_VISIBLE_HEIGHT + 2;
/** The left half's cell. The capsule appears lying down in columns 4 and 5 of the top visible row. */
export const CAPSULE_SPAWN_X = 3;
export const CAPSULE_SPAWN_Y = CAPSULE_VISIBLE_HEIGHT - 1;

export const STARTING_VIRUSES = 12;
export const VIRUS_ROWS = 6;
/** A raise or a garbage row brings this many viruses, or one more. */
export const RAISED_VIRUSES = 3;
export const RAISE_WAIT = 60;
/** What a garbage row uses up of the waiting garbage. */
export const GARBAGE_ROW_UNITS = 8;
/** This long without viruses, and the board raises itself. */
export const STALL_FRAMES = 600;
/** It doesn't while the stack is higher than this. */
export const STALL_HEIGHT = CAPSULE_VISIBLE_HEIGHT / 2;

/** After a lock, whether or not something clears, and after landed garbage that clears nothing. */
export const SETTLE_FRAMES = 18;
/** After a clear, if it was the last. */
export const LINK_FRAMES = 24;
/** The clear delay of a later link, and of a clear made by the garbage that landed. The first one after a lock has only SETTLE_FRAMES. */
export const CLEAR_FRAMES = 36;

export const CAPSULE_RULES: Record<RulePreset, CapsuleRules> = {
  classic: {
    nextShown: 1,
    gravity: 36,
    softDrop: 2,
    lock: null,
    repeatDelay: 12,
    repeatInterval: 4,
    kicks: false,
    halfTurn: false,
    ghostHardDrop: false,
  },
  modern: {
    nextShown: 3,
    gravity: 30,
    softDrop: 2,
    lock: { groundedFrames: 30, maxResets: 0 },
    repeatDelay: 10,
    repeatInterval: 2,
    kicks: true,
    halfTurn: true,
    ghostHardDrop: true,
  },
};

/** What one move did, its cascades included. */
export interface MoveResult {
  lines: number;
  viruses: number;
  /** It cleared the last virus. */
  emptied: boolean;
}

/**
 * GDD 2.3, "Attack": pieces for another Capsule player, units for any other game. Only viruses count differently:
 * between Capsule players they send more, or rounds would last too long (#93).
 */
export function capsuleAttack({ lines, viruses, emptied }: MoveResult): { pieces: number; units: number } {
  const size = Math.min(lines, 4);
  const withoutViruses = (size >= 2 ? (size - 1) * 4 : 0) + (emptied ? 12 : 0);
  return { pieces: withoutViruses + viruses * 3, units: withoutViruses + viruses * 2 };
}
