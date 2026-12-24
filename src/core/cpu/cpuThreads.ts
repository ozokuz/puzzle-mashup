// Spreads the CPUs' searches over other threads. Threads themselves are the app's business: this file only talks to them.
import type { BoardView } from "../boardView";
import type { MatchSetup } from "../match";
import { createCpu, newPlanner, OPTIONS_IN_REACH, type CpuBoard, type CpuPlayer } from "./cpuPlayer";
import type { CpuLevel, CpuSkill } from "./levels";
import type { CpuPlanner } from "./planner";
import { SHAPES } from "./tetraReach";
import type { Answer, ThinkingHelper } from "./thought";

/** To a thread. It must get these in the order in which they were sent. */
export type ThinkingTask =
  /** A new round. Planners from before are no longer needed. */
  | { type: "round"; round: number }
  | { type: "planner"; planner: number; board: CpuBoard }
  /** Goes to the thread that has the planner. A planner gets all its decisions, because it may remember them. */
  | { type: "search"; planner: number; search: number; view: BoardView; skill: CpuSkill; before: BoardView | null };

export interface ThinkingAnswer {
  round: number;
  search: number;
  steps: number;
  /** Only those that a CPU may take. */
  plans: unknown[];
}

/** A thread that runs a `ThinkingThread`. It may answer at any time, or never. */
export interface ThreadLink {
  post(task: ThinkingTask): void;
  onAnswer: (answer: ThinkingAnswer) => void;
}

/** The thread's side. */
export class ThinkingThread {
  private round = 0;
  private readonly planners = new Map<number, CpuPlanner<unknown>>();

  constructor(private readonly send: (answer: ThinkingAnswer) => void) {}

  receive(task: ThinkingTask): void {
    if (task.type === "round") {
      this.round = task.round;
      this.planners.clear();
    } else if (task.type === "planner") {
      this.planners.set(task.planner, newPlanner(task.board));
    } else {
      const { view, skill, before } = task;
      const search = this.planners.get(task.planner)!.search(view, skill, undefined, before);
      let steps = 1;
      let step = search.next();
      for (; !step.done; step = search.next()) steps++;
      this.send({ round: this.round, search: task.search, steps, plans: step.value.slice(0, OPTIONS_IN_REACH) });
    }
  }
}

/** The side of whoever runs the match. */
export class CpuThreads {
  /** For measuring: searches given to threads, and those whose answer wasn't there when the CPU began to need it. */
  readonly counts = { asked: 0, late: 0 };
  private round = 0;
  private planners = 0;
  /** Searches without an answer, by their number. */
  private readonly open = new Map<number, (answer: Answer) => void>();

  constructor(private readonly threads: readonly ThreadLink[]) {
    for (const thread of threads) thread.onAnswer = (answer) => this.onAnswer(answer);
  }

  /** Call it before making a round's CPUs, and when they are no longer needed. */
  newRound(): void {
    this.round++;
    this.planners = 0;
    this.open.clear();
    for (const thread of this.threads) thread.post({ type: "round", round: this.round });
  }

  /** For one planner of one CPU. The planners take turns over the threads. */
  helper(board: CpuBoard): ThinkingHelper | undefined {
    const planner = this.planners++;
    const thread = this.threads[planner % this.threads.length];
    if (!thread) return undefined;
    thread.post({ type: "planner", planner, board });
    return {
      ask: (view, skill, before) => {
        const search = this.counts.asked++;
        let found: Answer | null = null;
        const onLate = () => this.counts.late++;
        this.open.set(search, ({ plans, steps }) => (found = { plans: board.gameMode === "tetra" ? plans.map(withOwnShape) : plans, steps }));
        thread.post({ type: "search", planner, search, view, skill, before });
        return { answer: () => found, onLate };
      },
    };
  }

  private onAnswer({ round, search, plans, steps }: ThinkingAnswer): void {
    if (round !== this.round) return;
    this.open.get(search)?.({ plans, steps });
    this.open.delete(search);
  }
}

const shapesByText = new Map(SHAPES.flat().map((shape) => [shape.text, shape]));

/** Tetra's planner tells shapes apart by identity, and a plan from another thread is a copy. */
function withOwnShape(plan: unknown): unknown {
  const { shape } = plan as { shape: { text: string } };
  return { ...(plan as object), shape: shapesByText.get(shape.text)! };
}

/** A round's CPUs, by seat, and null for people. `levels` has a CPU's level or null per seat. */
export function createCpus(setup: MatchSetup, levels: readonly (CpuLevel | null)[], roundSeed: number, threads?: CpuThreads): (CpuPlayer | null)[] {
  threads?.newRound();
  return setup.seats.map(({ board }, seat) => {
    const level = levels[seat] ?? null;
    return level === null ? null : createCpu(board, level, roundSeed, seat, undefined, threads?.helper(board));
  });
}
