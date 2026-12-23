import type { BoardSetup, FusionBoardSetup } from "../board";
import type { BoardView } from "../boardView";
import type { GameMode } from "../gameModes";
import { createStream, mixSeed, nextInt, type RandomStream } from "../random";
import { blobPlanner } from "./blobPlanner";
import { capsulePlanner } from "./capsulePlanner";
import { fusionPlanner } from "./fusionPlanner";
import { CPU_SKILLS, type CpuLevel, type CpuSkill } from "./levels";
import type { CpuPlanner } from "./planner";
import { panelPlanner } from "./panelPlanner";
import { tetraPlanner } from "./tetraPlanner";

/** What a CPU needs to know about its board besides the view. In Fusion, that is the chosen games. */
type CpuBoard = Pick<Exclude<BoardSetup, FusionBoardSetup>, "gameMode"> | Pick<FusionBoardSetup, "gameMode" | "games">;

/** Add a game's planner here. */
const PLANNERS: Record<GameMode, CpuPlanner<unknown>> = {
  tetra: tetraPlanner as CpuPlanner<unknown>,
  blob: blobPlanner as CpuPlanner<unknown>,
  capsule: capsulePlanner as CpuPlanner<unknown>,
  panel: panelPlanner as CpuPlanner<unknown>,
};

/** A mistake takes one of this many options after the best one. */
const MISTAKE_OPTIONS = 5;
/** Keeps a CPU's random choices apart from every stream of the match. */
const CPU_STREAM = 0xc90;

/**
 * Plays one seat with the buttons a person has. It is given only its own board's view, once for every
 * frame, and the same views always get the same buttons. Those are ordinary per-frame masks, so
 * whoever runs the CPU can send them like any other player's.
 */
export class CpuPlayer {
  private readonly random: RandomStream;
  private before: BoardView | null = null;
  private search: Generator<void, unknown[]> | null = null;
  private plan: { value: unknown } | null = null;
  /** Frames until the first input of this decision. */
  private thinking = 0;
  /** Frames until the next press. */
  private wait = 0;
  private presses = 0;
  /** Held until the next press. */
  private between = 0;

  constructor(
    private readonly planner: CpuPlanner<unknown>,
    private readonly skill: CpuSkill,
    seed: number,
  ) {
    this.random = createStream(seed);
  }

  /** The buttons to hold on the next frame. `view` is the board as it is before that frame. */
  buttons(view: BoardView): number {
    const { before } = this;
    this.before = view;
    if (!view.alive) return 0;
    if (this.planner.decides(before, view)) this.decide(view);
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
      this.decide(view);
      return 0;
    }
    if (!input.held) {
      this.presses++;
      this.between = input.between ?? 0;
      this.wait = this.skill.inputFrames - 1;
    }
    return input.buttons;
  }

  private decide(view: BoardView): void {
    this.search = this.planner.search(view, this.skill);
    this.plan = null;
    this.between = 0;
    this.thinking = this.unevenly(this.skill.thinkFrames);
    this.presses = 0;
  }

  /**
   * Up to a quarter less or more, as with people. Two CPUs of the same game are dealt the same pieces, so
   * without this the best ones would play alike to the frame and cancel each other's attacks forever.
   */
  private unevenly(frames: number): number {
    const quarter = Math.floor(frames / 4);
    return frames - quarter + nextInt(this.random, 2 * quarter + 1);
  }

  /** One frame's share of the search. */
  private think(): void {
    const step = this.search?.next();
    if (!step?.done) return;
    this.search = null;
    const plans = step.value;
    if (plans.length === 0) return;
    const others = Math.min(MISTAKE_OPTIONS, plans.length - 1);
    const mistaken = nextInt(this.random, 100) < this.skill.mistakePercent && others > 0;
    this.plan = { value: plans[mistaken ? 1 + nextInt(this.random, others) : 0] };
  }
}

/** `roundSeed` is the match's own seed, so a round's seed and setup decide its CPUs' play too. */
export function createCpu(board: CpuBoard, level: CpuLevel, roundSeed: number, seat: number): CpuPlayer {
  const planner = board.gameMode === "fusion" ? (fusionPlanner(board.games) as CpuPlanner<unknown>) : PLANNERS[board.gameMode];
  return new CpuPlayer(planner, CPU_SKILLS[level], mixSeed(roundSeed, CPU_STREAM, seat));
}
