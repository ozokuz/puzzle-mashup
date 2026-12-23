import type { BoardView } from "../boardView";
import type { CpuSkill } from "./levels";

/** The next input of a plan. A held one stays down until the plan says otherwise; others are taps. */
export interface CpuInput {
  buttons: number;
  held: boolean;
  /** After a tap: what stays down until the next input. */
  between?: number;
}

/**
 * How a CPU plays one game: the only part a new game has to write. It sees a `BoardView` and nothing
 * else. `Plan` is whatever the game needs to steer by: a placement, or a list of buttons.
 */
export interface CpuPlanner<Plan> {
  /** Whether there is something new to decide, such as the next piece. `before` is the last frame's view. */
  decides(before: BoardView | null, now: BoardView): boolean;
  /**
   * Finds plans, best first. One step of the generator is one simulation frame of work, so yield after
   * a fixed amount of it. It must not depend on time or on unseeded randomness.
   */
  search(view: BoardView, skill: CpuSkill): Generator<void, Plan[]>;
  /**
   * The next input towards the plan, asked again after every input. `presses` counts the plan's inputs so
   * far, to notice being stuck. Null means the plan is done, and the CPU looks for another at once.
   */
  steer(view: BoardView, plan: Plan, presses: number): CpuInput | null;
}

export const tap = (buttons: number): CpuInput => ({ buttons, held: false });
export const hold = (buttons: number): CpuInput => ({ buttons, held: true });
/** Nothing for now, such as while the board settles. */
export const WAIT: CpuInput = hold(0);

/** For games with a falling piece: true on the frame the next one comes into play. Holding is part of a plan. */
export function newPieceInPlay(before: BoardView | null, now: BoardView): boolean {
  if (now.falling.length === 0) return false;
  if (!before || before.falling.length === 0) return true;
  // Locking a piece always changes the board, and nothing else does while a piece is in play.
  return now.cells.some((tile, i) => tile !== before.cells[i]);
}
