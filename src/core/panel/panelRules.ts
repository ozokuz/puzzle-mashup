import type { RulePreset } from "../gameModes";

export const PANEL_WIDTH = 6;
export const PANEL_VISIBLE_HEIGHT = 12;
/** One hidden row, where garbage comes in. Taller garbage reaches above it. */
export const PANEL_HEIGHT = PANEL_VISIBLE_HEIGHT + 1;
export const PANEL_START_ROWS = 5;

/** GDD 2.4. */
export interface PanelRules {
  colors: number;
  /** Frames for the stack to rise by one row, at normal speed. */
  riseFrames: number;
  /** Idle frames at the top before the player loses. */
  topOutFrames: number;
  repeatDelay: number;
  repeatInterval: number;
}

export const PANEL_RULES: Record<RulePreset, PanelRules> = {
  classic: { colors: 5, riseFrames: 180, topOutFrames: 60, repeatDelay: 12, repeatInterval: 4 },
  modern: { colors: 4, riseFrames: 240, topOutFrames: 120, repeatDelay: 10, repeatInterval: 2 },
};

/** GDD 2.4: how long a combo or a chain link from the second on pauses the rise, and the most that adds up. */
export const PAUSE_FRAMES = 60;
export const MAX_PAUSE_FRAMES = 180;

// The GDD gives no timings for the waits below except the clear's. They are close to the original games'.
export const SWAP_FRAMES = 4;
/** Between losing its support and falling. After that a panel falls one row per frame. */
export const HOVER_FRAMES = 9;
/** GDD 2.4. Shorter than in the original games, so that players wait less. */
export const CLEAR_FRAMES = 30;
export const CLEAR_FRAMES_PER_PANEL = 4;
/** How long panels made from garbage hover. */
export const TURNED_HOVER_FRAMES = 21;
/** For one row, while the player raises the stack. */
export const RAISE_FRAMES = 16;
/** From one batch of garbage landing to the next one coming in, so that the landing limit means something. */
export const GARBAGE_GAP_FRAMES = 60;

/** How long a clear takes, counting the garbage cells that turn with it. */
export const clearFrames = (cells: number): number => CLEAR_FRAMES + CLEAR_FRAMES_PER_PANEL * cells;
