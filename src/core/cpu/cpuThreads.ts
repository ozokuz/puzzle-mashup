// Spreads the CPUs' searches over other threads. Threads themselves are the app's business: this file only talks to them.
import type { BoardView } from "../boardView";
import { builtBoards, fusionBoards, type BoardSetup } from "../board";
import { createMatch, type MatchSetup } from "../match";
import { createCpu, createSeatCpu, newPlanner, OPTIONS_IN_REACH, type Cpu, type CpuBoard } from "./cpuPlayer";
import type { CpuLevel } from "./levels";
import type { CpuCharacter, CpuPlanner } from "./planner";
import { SHAPES } from "./tetraReach";
import type { Answer, ThinkingHelper } from "./thought";

/** To a thread. It must get these in the order in which they were sent. */
export type ThinkingTask =
  /** Plays a little on its own, so that its code is compiled before it counts. Answered with "ready". */
  | { type: "warmUp" }
  /** A new round. Planners from before are no longer needed. */
  | { type: "round"; round: number }
  | { type: "planner"; planner: number; board: CpuBoard }
  /** Goes to the thread that has the planner. A planner gets all its decisions, because it may remember them. */
  | { type: "search"; planner: number; search: number; view: BoardView; character: CpuCharacter; before: BoardView | null };

export type ThinkingMessage = { type: "ready" } | ThinkingAnswer;

export interface ThinkingAnswer {
  type: "answer";
  round: number;
  search: number;
  steps: number;
  /** Only those that a CPU may take. */
  plans: unknown[];
}

/** A thread that runs a `ThinkingThread`. It may answer at any time, or never. */
export interface ThreadLink {
  post(task: ThinkingTask): void;
  onMessage: (message: ThinkingMessage) => void;
}

/** Frames that each board is played for a warm-up. */
const WARM_UP_FRAMES = 240;

/** The thread's side. */
export class ThinkingThread {
  private round = 0;
  private readonly planners = new Map<number, CpuPlanner<unknown>>();

  constructor(private readonly send: (message: ThinkingMessage) => void) {}

  receive(task: ThinkingTask): void {
    if (task.type === "warmUp") {
      warmUp();
      this.send({ type: "ready" });
    } else if (task.type === "round") {
      this.round = task.round;
      this.planners.clear();
    } else if (task.type === "planner") {
      this.planners.set(task.planner, newPlanner(task.board));
    } else {
      const { view, character, before } = task;
      const search = this.planners.get(task.planner)!.search(view, character, undefined, before);
      let steps = 1;
      let step = search.next();
      for (; !step.done; step = search.next()) steps++;
      this.send({ type: "answer", round: this.round, search: task.search, steps, plans: step.value.slice(0, OPTIONS_IN_REACH) });
    }
  }
}

function warmUp(): void {
  // Of Fusion, the combination of all four games has all of its code.
  for (const board of [...builtBoards(), fusionBoards().at(-1)!]) {
    const setup = seatedAlone(board);
    for (const level of [3, 5] as const) {
      const match = createMatch(setup, level);
      const cpu = createCpu(board, level, level, 0);
      for (let frame = 0; frame < WARM_UP_FRAMES; frame++) match.step([cpu.buttons(match.view(0))]);
    }
  }
}

const seatedAlone = (board: BoardSetup): MatchSetup => ({ matchType: board.gameMode === "fusion" ? "fusion" : "versus", seats: [{ board }] });

/** The side of whoever runs the match. */
export class CpuThreads {
  /** For measuring: searches given to threads, and those whose answer wasn't there when the CPU began to need it. */
  readonly counts = { asked: 0, late: 0 };
  /** Once every thread has warmed up. A round can start before that, but then its first searches may well be late. */
  readonly ready: Promise<void>;
  private round = 0;
  private planners = 0;
  /** Searches without an answer, by their number. */
  private readonly open = new Map<number, (answer: Answer) => void>();

  constructor(private readonly threads: readonly ThreadLink[]) {
    let waiting = threads.length;
    this.ready = new Promise((resolve) => {
      if (waiting === 0) resolve();
      for (const thread of threads) {
        thread.onMessage = (message) => {
          if (message.type === "answer") this.onAnswer(message);
          else if (--waiting === 0) resolve();
        };
        thread.post({ type: "warmUp" });
      }
    });
  }

  /** Call it before making a round's CPUs, and when they are no longer needed. */
  newRound(): void {
    this.round++;
    this.planners = 0;
    this.open.clear();
    for (const thread of this.threads) thread.post({ type: "round", round: this.round });
  }

  /** For one planner of one CPU. The planners take turns over the threads, and each turn starts one thread later: seats often repeat the same games. */
  helper(board: CpuBoard): ThinkingHelper | undefined {
    const planner = this.planners++;
    const count = this.threads.length;
    const thread = this.threads[(planner + Math.floor(planner / count)) % count];
    if (!thread) return undefined;
    thread.post({ type: "planner", planner, board });
    return {
      ask: (view, character, before) => {
        const search = this.counts.asked++;
        let found: Answer | null = null;
        const onLate = () => this.counts.late++;
        this.open.set(search, ({ plans, steps }) => (found = { plans: board.gameMode === "tetra" ? plans.map(withOwnShape) : plans, steps }));
        thread.post({ type: "search", planner, search, view, character, before });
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
export function createCpus(setup: MatchSetup, levels: readonly (CpuLevel | null)[], roundSeed: number, threads?: CpuThreads): (Cpu | null)[] {
  threads?.newRound();
  return setup.seats.map((own, seat) => {
    const level = levels[seat] ?? null;
    return level === null ? null : createSeatCpu(own, level, roundSeed, seat, undefined, (board) => threads?.helper(board));
  });
}
