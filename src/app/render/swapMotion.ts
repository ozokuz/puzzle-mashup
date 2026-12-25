/** How a player's boards change places when everyone swaps. It is only drawn: the new board takes input from the first frame on. */

/** Where a board stands: the middle and the floor of its visible part, and its height, in pixels. */
export interface Standing {
  middle: number;
  floor: number;
  height: number;
}

export interface SwapMotion {
  /** The new active board, on its way from the first waiting place. */
  active: Standing;
  /** All others in their order. The last one is the board that was left, on its way from the main place. */
  others: Standing[];
}

/** Long enough to follow, and with most of the way in the first third. */
export const SWAP_MOTION_FRAMES = 18;
/** In Reduced nothing moves. The new board fades in, for this part of that time. */
const FADE_PART = 0.45;
const FADE_FROM = 0.6;

const between = (from: Standing, to: Standing, way: number): Standing => ({
  middle: from.middle + (to.middle - from.middle) * way,
  floor: from.floor + (to.floor - from.floor) * way,
  height: from.height + (to.height - from.height) * way,
});

/** `progress` is the part of the time that has passed. `active` and `others` are where the boards go. */
export function swapMotion(progress: number, active: Standing, others: readonly Standing[]): SwapMotion {
  const way = 1 - (1 - progress) ** 3;
  return { active: between(others[0]!, active, way), others: others.map((place, i) => between(others[i + 1] ?? active, place, way)) };
}

/** How strongly the new board is still covered in Reduced. */
export const swapCover = (progress: number): number => FADE_FROM * Math.max(0, 1 - progress / FADE_PART);
