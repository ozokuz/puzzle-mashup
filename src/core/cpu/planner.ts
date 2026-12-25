import type { BoardView } from "../boardView";
import type { CpuSkill } from "./levels";
import type { CpuPersonality } from "./playstyles";

/** How one CPU plays on one board for a whole match: its level, and what sets it apart from others of that level. */
export interface PersonalSkill extends CpuSkill, CpuPersonality {}

export interface CpuCharacter extends PersonalSkill {
  /**
   * Decides between options that are about equally good. Any whole number, the same for the whole round: another one
   * likes other options. Null once it has done its work, and then the best score always wins. Two equal CPUs are dealt the same pieces, so without it they would build the
   * same board, and equal attacks cancel each other.
   */
  preference: number | null;
}

/** The next input of a plan. A held one stays down until the plan says otherwise; others are taps. */
export interface CpuInput {
  buttons: number;
  held: boolean;
  /** After a tap: what stays down until the next input. */
  between?: number;
  /** The tapped button stays down while the CPU thinks and plays on, for as long as the planner's `keepsHolding` says. */
  keeps?: boolean;
}

/** A plan in words and numbers, for tools. Columns and rows count from 0, and `buttons` are names of `Button`. */
export interface PlanInfo {
  kind: "place" | "swap" | "press";
  [detail: string]: string | number | boolean | null | readonly string[];
}

/**
 * What a score measures. Scores of different kinds, or of different games, can't be compared:
 * - `placement`: everything gained on the way, plus how good the board looks afterwards.
 * - `swap`: Fusion's worth of what a swap clears at once. The board that is left doesn't count.
 * - `clearRate`: Panel's worth of what a plan clears or evens out, by the frames it takes.
 */
export type ScoreKind = "placement" | "swap" | "clearRate";

/** A plan that a CPU had to choose from, as its planner rated it. */
export interface RatedPlan<Plan> {
  plan: Plan;
  /** At once, without looking ahead. Null for a plan that the planner takes without a score. */
  score: number | null;
  scoreKind: ScoreKind | null;
  /**
   * The best score that following this plan led to, and how many pieces that is, this one included. Null if
   * it wasn't followed, or no further piece shows. Only scores after equally many pieces can be compared.
   */
  ahead: { score: number; pieces: number } | null;
  /**
   * Only from a beam search: the points that this CPU's own preference adds to the score, always fewer than
   * `PREFERENCE_POINTS`. Of the options followed the furthest, the first one has the highest sum of both.
   */
  preference?: number;
  /** For a swap: how a placement's rating sees the board before it, and once everything has settled after it. */
  board?: { before: number; after: number };
  /**
   * For the one swap that the CPU compared with placing the piece: the best placement's score without it, and
   * after it with the swap's own clear included. Both are placement scores. It swaps only for a better one, or
   * when every placement without the swap loses.
   */
  placementScores?: { withoutSwap: number; afterSwap: number };
  /**
   * Only for Tetra's first option, when it is taken for a perfect clear or a combo over all the visible pieces and
   * not for its scores. Another option may then have a better one. `units` is the attack it expects.
   */
  sequence?: { kind: "perfectClear" | "combo"; pieces: number; units: number };
}

/**
 * The best placement of its sort. `considered` says whether the CPU scored it for this decision. `ahead` comes
 * from a search over its sort alone, so the CPU may not have followed even a considered one that far.
 */
export type BestPlacement<Plan> = RatedPlan<Plan> & { considered: boolean };

/** Whether or not the CPU looked at them. Null if there is none, such as while the rules don't allow hold. */
export interface BestPlacements<Plan> {
  withoutHold: BestPlacement<Plan> | null;
  withHold: BestPlacement<Plan> | null;
}

/** Takes what a search had to choose from: the plans it returns in the same order, then others it rated but wouldn't take. */
export type ReportOptions<Plan> = (options: RatedPlan<Plan>[]) => void;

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
   *
   * Only while a tool watches is there a `report`. The search calls it once, before it ends. `before` is the last
   * frame's view, for what a person remembers of it.
   */
  search(view: BoardView, character: CpuCharacter, report?: ReportOptions<Plan>, before?: BoardView | null): Generator<void, Plan[]>;
  /**
   * The next input towards the plan, asked again after every input. `presses` counts the plan's inputs so
   * far, to notice being stuck. Null means the plan is done, and the CPU looks for another at once.
   */
  steer(view: BoardView, plan: Plan, presses: number): CpuInput | null;
  /** Whether an input with `keeps` stays down for another frame, after `frames` of them. */
  keepsHolding?(view: BoardView, frames: number): boolean;
  /** For tools. */
  describe(plan: Plan): PlanInfo;
  /** Only for tools, and never asked during ordinary play: placements that the search may have left out. */
  bestPlacements?(view: BoardView, skill: PersonalSkill): BestPlacements<Plan>;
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
