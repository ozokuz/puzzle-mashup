import type { BoardView } from "../boardView";
import type { CpuCharacter } from "./planner";

/** What a search came to: the plans, best first, and the step on which it ended, counted from 1. */
export interface Answer {
  plans: unknown[];
  steps: number;
}

/** Does a CPU's searches somewhere else. */
export interface ThinkingHelper {
  /** Starts a search, with what the planner's `search` takes. The CPU wants to act in `framesLeft` frames. */
  ask(view: BoardView, character: CpuCharacter, before: BoardView | null, framesLeft: number): Asked;
}

/** A search that a helper was asked for. */
export interface Asked {
  /** The answer once it is there. */
  answer(): Answer | null;
  /** Called at most once, when the search begins here after all. Only for measuring. */
  onLate?(): void;
  /** Called at most once: the answer isn't needed any more. */
  forget?(): void;
}

/** With this many frames left, the CPU stops relying on its helper and starts on the search itself. */
const SPARE_FRAMES = 2;

/**
 * One decision's search. By the rules of `CpuPlanner` it does one step per frame, and a CPU may use its plans only
 * then. A helper is usually done long before, so its answer waits here until that frame. When the answer is late,
 * the same search is done here, spread over the last few frames. So where and how fast a CPU thinks never shows in
 * its play, and nobody ever waits for a helper.
 */
export class Thought {
  /** Frames of thinking so far. */
  private frames = 0;
  /** Steps done here. */
  private steps = 0;
  private own: Answer | null = null;

  constructor(
    private readonly search: Generator<void, unknown[]>,
    private readonly asked?: Asked,
  ) {}

  /**
   * Thinks for another frame. Gives the plans once the search has ended. With a helper that may be noticed later,
   * but no later than when `framesLeft`, the frames before the CPU needs a plan, is 0.
   */
  frame(framesLeft: number): unknown[] | null {
    this.frames++;
    if (!this.asked) this.workUpTo(this.frames);
    else if (framesLeft <= SPARE_FRAMES && !this.asked.answer()) {
      const missing = this.frames + framesLeft - this.steps;
      this.workUpTo(this.steps + Math.ceil(missing / (framesLeft + 1)));
    }
    return this.known();
  }

  /** The plans if the search has ended by now, for a CPU that has to know. */
  settle(): unknown[] | null {
    if (!this.asked?.answer()) {
      this.workUpTo(this.frames);
      if (!this.own) this.asked?.forget?.();
    }
    return this.known();
  }

  private known(): unknown[] | null {
    const answer = this.own ?? this.asked?.answer() ?? null;
    return answer && answer.steps <= this.frames ? answer.plans : null;
  }

  private workUpTo(step: number): void {
    while (!this.own && this.steps < step) {
      if (this.steps === 0) this.asked?.onLate?.();
      const { done, value } = this.search.next();
      this.steps++;
      if (!done) continue;
      this.own = { plans: value, steps: this.steps };
      this.asked?.forget?.();
    }
  }
}
