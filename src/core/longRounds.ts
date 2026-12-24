/** GDD 3.4: after 3 minutes of play, garbage and speed grow until the round ends. Frames of play don't count pauses. */

export const FRAMES_PER_SECOND = 60;
const START = 3 * 60 * FRAMES_PER_SECOND;
const SPEED_STEP = 30 * FRAMES_PER_SECOND;

export const NORMAL_SPEED = 10;
const MAX_SPEED = 4 * NORMAL_SPEED;

/** Falling and rising speed in tenths of normal. */
export function speedAt(frame: number): number {
  return Math.min(MAX_SPEED, NORMAL_SPEED + Math.max(0, Math.floor((frame - START) / SPEED_STEP)));
}

/** Garbage strength in thousandths of normal. */
export function strengthAt(frame: number): number {
  return 1000 + 8 * Math.max(0, Math.floor((frame - START) / FRAMES_PER_SECOND));
}
