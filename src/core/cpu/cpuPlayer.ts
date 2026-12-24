import type { BoardSetup, FusionBoardSetup } from "../board";
import type { BoardView } from "../boardView";
import type { GameMode } from "../gameModes";
import { createStream, mixSeed, nextInt, nextUint32, type RandomStream } from "../random";
import { blobPlanner } from "./blobPlanner";
import { capsulePlanner } from "./capsulePlanner";
import { fusionPlanner } from "./fusionPlanner";
import { CPU_SKILLS, type CpuLevel, type CpuSkill } from "./levels";
import type { BestPlacements, CpuCharacter, CpuPlanner, PlanInfo, RatedPlan, ReportOptions } from "./planner";
import { panelPlanner } from "./panelPlanner";
import { newTetraPlanner } from "./tetraPlanner";
import { Thought, type ThinkingHelper } from "./thought";

/** What a CPU needs to know about its board besides the view. In Fusion, that is the chosen games. */
export type CpuBoard = Pick<Exclude<BoardSetup, FusionBoardSetup>, "gameMode"> | Pick<FusionBoardSetup, "gameMode" | "games">;

/** Add a game's planner here. Each CPU asks for its own, in case the planner remembers something. */
const PLANNERS: Record<GameMode, () => CpuPlanner<unknown>> = {
  tetra: () => newTetraPlanner() as CpuPlanner<unknown>,
  blob: () => blobPlanner as CpuPlanner<unknown>,
  capsule: () => capsulePlanner as CpuPlanner<unknown>,
  panel: () => panelPlanner as CpuPlanner<unknown>,
};

/** A mistake takes one of this many options after the best one. */
const MISTAKE_OPTIONS = 5;
/** So a CPU only ever takes one of the first this many. */
export const OPTIONS_IN_REACH = 1 + MISTAKE_OPTIONS;
/**
 * A CPU follows its own preference for this many decisions. By then its board differs from an equal opponent's, which
 * is all that the preference is for. Going on would cost strong Tetra CPUs a few rounds in a hundred.
 */
const PREFERRED_DECISIONS = 200;
/** Keeps a CPU's random choices apart from every stream of the match. */
const CPU_STREAM = 0xc90;

/** What a tool learns about one decision. The CPU fills it in when it has chosen. */
export interface CpuDecision {
  /** In the order in which the CPU ranks them. Empty until it has chosen. */
  options: RatedPlan<PlanInfo>[];
  /** An index into `options`. Stays null if the board changed, or the round ended, before the CPU chose. */
  chosen: number | null;
  /** It took one of the next best options on purpose. */
  mistake: boolean;
  /** Only in Fusion, where a CPU may leave placements out. */
  placements?: BestPlacements<PlanInfo>;
}

/** Called when a decision starts, while the CPU chooses its buttons for that frame. */
export type CpuObserver = (decision: CpuDecision) => void;

/**
 * Plays one seat with the buttons a person has. It is given only its own board's view, once for every
 * frame, and the same views always get the same buttons. Those are ordinary per-frame masks, so
 * whoever runs the CPU can send them like any other player's.
 */
export class CpuPlayer {
  private readonly random: RandomStream;
  /** See `CpuCharacter`. */
  private readonly preference: number;
  private decisions = 0;
  private before: BoardView | null = null;
  private thought: Thought | null = null;
  private plan: { value: unknown } | null = null;
  /** Frames until the first input of this decision. */
  private thinking = 0;
  /** Frames until the next press. */
  private wait = 0;
  private presses = 0;
  /** Held until the next press. */
  private between = 0;
  /** The current decision, for the observer. */
  private watched: CpuDecision | null = null;

  constructor(
    private readonly planner: CpuPlanner<unknown>,
    private readonly skill: CpuSkill,
    seed: number,
    /** For tools. It never changes what the CPU does. */
    private readonly observer?: CpuObserver,
    /** Never changes what the CPU does either. Not used with an observer, which needs every option. */
    private readonly helper?: ThinkingHelper,
  ) {
    this.random = createStream(seed);
    // From a copy, so that no other random choice changes. Panel, which has no use for it, plays as it would without.
    this.preference = nextUint32([...this.random]);
  }

  /** The buttons to hold on the next frame. `view` is the board as it is before that frame. */
  buttons(view: BoardView): number {
    const { before } = this;
    this.before = view;
    if (!view.alive) return 0;
    if (this.planner.decides(before, view)) this.decide(view, before);
    this.think();
    if (this.thinking > 0) {
      this.thinking--;
      return 0;
    }
    if (this.wait > 0) {
      this.wait--;
      return this.between;
    }
    if (!this.plan) return 0;
    const input = this.planner.steer(view, this.plan.value, this.presses);
    if (!input) {
      this.decide(view, before);
      return 0;
    }
    if (!input.held) {
      this.presses++;
      this.between = input.between ?? 0;
      this.wait = this.skill.inputFrames - 1;
    }
    return input.buttons;
  }

  private decide(view: BoardView, before: BoardView | null): void {
    // Whether the last search had ended decides if it took a random number.
    if (this.thought) this.choose(this.thought.settle());
    const character = { ...this.skill, preference: this.decisions++ < PREFERRED_DECISIONS ? this.preference : null };
    // Begun even if a helper does the work: planners may remember their decisions.
    const search = this.planner.search(view, character, this.observer && this.watch(view, this.observer), before);
    this.thought = new Thought(search, this.observer ? undefined : this.helper?.ask(view, character, before));
    this.plan = null;
    this.between = 0;
    this.thinking = this.unevenly(this.skill.thinkFrames);
    this.presses = 0;
  }

  /** Tells the observer of a new decision. Returns where the search reports its options. */
  private watch(view: BoardView, observer: CpuObserver): ReportOptions<unknown> {
    const { planner } = this;
    const describe = <T extends RatedPlan<unknown>>(option: T) => ({ ...option, plan: planner.describe(option.plan) });
    const decision: CpuDecision = { options: [], chosen: null, mistake: false };
    const best = planner.bestPlacements?.(view, this.skill);
    if (best) {
      const { withoutHold, withHold } = best;
      decision.placements = { withoutHold: withoutHold && describe(withoutHold), withHold: withHold && describe(withHold) };
    }
    this.watched = decision;
    observer(decision);
    return (options) => (decision.options = options.map(describe));
  }

  /**
   * Up to a quarter less or more, as with people. It keeps two CPUs from acting on the same frame. What makes
   * them choose differently is `CpuCharacter.preference`.
   */
  private unevenly(frames: number): number {
    const quarter = Math.floor(frames / 4);
    return frames - quarter + nextInt(this.random, 2 * quarter + 1);
  }

  /** One frame's share of the search. */
  private think(): void {
    if (this.thought) this.choose(this.thought.frame(this.thinking));
  }

  /** Takes one of the plans. Null means that the search goes on. */
  private choose(plans: unknown[] | null): void {
    if (!plans) return;
    this.thought = null;
    if (plans.length === 0) return;
    const others = Math.min(MISTAKE_OPTIONS, plans.length - 1);
    const mistaken = nextInt(this.random, 100) < this.skill.mistakePercent && others > 0;
    const chosen = mistaken ? 1 + nextInt(this.random, others) : 0;
    this.plan = { value: plans[chosen] };
    if (this.watched) Object.assign(this.watched, { chosen, mistake: mistaken });
  }
}

/** One CPU's own planner, since a planner may remember its decisions. It may do so only when `search` is called, not during the search. */
export function newPlanner(board: CpuBoard): CpuPlanner<unknown> {
  return board.gameMode === "fusion" ? (fusionPlanner(board.games) as CpuPlanner<unknown>) : PLANNERS[board.gameMode]();
}

/** `roundSeed` is the match's own seed, so a round's seed and setup decide its CPUs' play too. */
export function createCpu(board: CpuBoard, level: CpuLevel, roundSeed: number, seat: number, observer?: CpuObserver, helper?: ThinkingHelper): CpuPlayer {
  return new CpuPlayer(newPlanner(board), CPU_SKILLS[level], mixSeed(roundSeed, CPU_STREAM, seat), observer, helper);
}
