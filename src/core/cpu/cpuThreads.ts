// Spreads the CPUs' searches over other threads. Threads themselves are the app's business: this file only talks to them.
import type { BoardView } from "../boardView";
import { builtBoards, fusionBoards, type BoardSetup } from "../board";
import { createMatch, type MatchSetup } from "../match";
import { createCpu, createSeatCpu, newPlanner, OPTIONS_IN_REACH, type Cpu } from "./cpuPlayer";
import type { GameMode } from "../gameModes";
import type { CpuLevel } from "./levels";
import type { CpuCharacter, CpuPlanner } from "./planner";
import type { CpuBoard } from "./playstyles";
import { SHAPES } from "./tetraReach";
import type { Answer, ThinkingHelper } from "./thought";

/** To a thread. It must get these in the order in which they were sent. */
export type ThinkingTask =
  /** Plays a little on its own, so that its code is compiled before it counts. Answered with "ready". */
  | { type: "warmUp" }
  /** A new round. Planners from before are no longer needed. */
  | { type: "round"; round: number }
  | { type: "planner"; planner: number; board: CpuBoard }
  /**
   * Goes to the thread that has the planner. A planner gets all its decisions, because it may remember them. `due` is
   * the round frame on which the CPU wants to act.
   */
  | { type: "search"; planner: number; search: number; due: number; view: BoardView; character: CpuCharacter; before: BoardView | null }
  /** Nobody needs this search's answer any more. */
  | { type: "forget"; search: number };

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

/** The thread's side. It does the search first that is due first: on a swap, 99 CPUs ask on the same frame. */
export class ThinkingThread {
  private round = 0;
  private readonly planners = new Map<number, CpuPlanner<unknown>>();
  private readonly waiting = new Map<number, { due: number; steps: Generator<void, unknown[]> }>();

  constructor(
    private readonly send: (message: ThinkingMessage) => void,
    /** Runs this once the messages that are there already have been received. Without it, every search runs at once. */
    private readonly soon: (run: () => void) => void = (run) => run(),
  ) {}

  receive(task: ThinkingTask): void {
    if (task.type === "warmUp") {
      warmUp();
      this.send({ type: "ready" });
    } else if (task.type === "round") {
      this.round = task.round;
      this.planners.clear();
      this.waiting.clear();
    } else if (task.type === "planner") {
      this.planners.set(task.planner, newPlanner(task.board));
    } else if (task.type === "forget") {
      this.waiting.delete(task.search);
    } else {
      const { view, character, before, due } = task;
      // Begun in the order of the planner's decisions, even if another one runs first or this one never does.
      this.waiting.set(task.search, { due, steps: this.planners.get(task.planner)!.search(view, character, undefined, before) });
      this.soon(() => this.runNext());
    }
  }

  private runNext(): void {
    let next: number | null = null;
    for (const [search, { due }] of this.waiting) if (next === null || due < this.waiting.get(next)!.due) next = search;
    if (next === null) return;
    const search = this.waiting.get(next)!.steps;
    this.waiting.delete(next);
    let steps = 1;
    let step = search.next();
    for (; !step.done; step = search.next()) steps++;
    this.send({ type: "answer", round: this.round, search: next, steps, plans: step.value.slice(0, OPTIONS_IN_REACH) });
  }
}

function warmUp(): void {
  // Of Fusion, the combination of all four games has all of its code.
  for (const board of [...builtBoards(), fusionBoards().at(-1)!]) {
    const setup = seatedAlone(board);
    for (const level of [4, 6] as const) {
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
  /** What each thread has to do when the seats' first boards are played, their second ones, and so on. */
  private loads: number[][] = [];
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
    this.loads = [];
    this.open.clear();
    for (const thread of this.threads) thread.post({ type: "round", round: this.round });
  }

  /**
   * For one planner of one CPU, which plays its seat's board number `turn`. `frame` is the round frame. In Swap all seats
   * begin their boards of the same turn at once, so each turn is shared out evenly by itself.
   */
  helper(board: CpuBoard, turn: number, frame: () => number): ThinkingHelper | undefined {
    if (this.threads.length === 0) return undefined;
    const planner = this.planners++;
    const loads = (this.loads[turn] ??= this.threads.map(() => 0));
    const least = loads.indexOf(Math.min(...loads));
    loads[least]! += effortOf(board);
    const thread = this.threads[least]!;
    thread.post({ type: "planner", planner, board });
    return {
      ask: (view, character, before, framesLeft) => {
        const search = this.counts.asked++;
        let found: Answer | null = null;
        const onLate = () => this.counts.late++;
        const forget = () => {
          this.open.delete(search);
          thread.post({ type: "forget", search });
        };
        this.open.set(search, ({ plans, steps }) => (found = { plans: board.gameMode === "tetra" ? plans.map(withOwnShape) : plans, steps }));
        thread.post({ type: "search", planner, search, due: frame() + framesLeft, view: withoutOthers(view), character, before: before && withoutOthers(before) });
        return { answer: () => found, onLate, forget };
      },
    };
  }

  private onAnswer({ round, search, plans, steps }: ThinkingAnswer): void {
    if (round !== this.round) return;
    this.open.get(search)?.({ plans, steps });
    this.open.delete(search);
  }
}

/** Swap's other boards are most of a view, and a planner has no use for them. */
function withoutOthers(view: BoardView): BoardView {
  return view.swap ? { ...view, swap: { ...view.swap, others: [] } } : view;
}

/** About how long the first search on such a board takes, compared with the others. It only decides who thinks where. */
function effortOf(board: CpuBoard): number {
  return board.gameMode === "fusion" ? board.games.reduce((sum, game) => sum + EFFORT[game], 0) : EFFORT[board.gameMode];
}
const EFFORT: Record<GameMode, number> = { tetra: 5, blob: 5, capsule: 2.5, panel: 1 };

const shapesByText = new Map(SHAPES.flat().map((shape) => [shape.text, shape]));

/** Tetra's planner tells shapes apart by identity, and a plan from another thread is a copy. */
function withOwnShape(plan: unknown): unknown {
  const { shape } = plan as { shape: { text: string } };
  return { ...(plan as object), shape: shapesByText.get(shape.text)! };
}

/** The match that a round belongs to: its seed, and for each of the round's seats the one in the lobby. */
export interface RoundOfMatch {
  matchSeed: number;
  players: readonly number[];
}

/**
 * A round's CPUs, by seat, and null for people. `levels` has a CPU's level or null per seat. With `match`, every CPU keeps
 * its playstyle and personality from round to round. Without it, the round stands alone.
 */
export function createCpus(
  setup: MatchSetup, levels: readonly (CpuLevel | null)[], roundSeed: number, { threads, match }: { threads?: CpuThreads; match?: RoundOfMatch } = {},
): (Cpu | null)[] {
  threads?.newRound();
  return setup.seats.map((own, seat) => {
    const level = levels[seat] ?? null;
    if (level === null) return null;
    const identity = { matchSeed: match?.matchSeed ?? roundSeed, seat: match?.players[seat] ?? seat };
    if (!threads) return createSeatCpu(own, level, roundSeed, seat, { identity });
    let frame = 0;
    const cpu = createSeatCpu(own, level, roundSeed, seat, { identity, helperFor: (board, turn) => threads.helper(board, turn, () => frame) });
    return {
      buttons(view) {
        frame++;
        return cpu.buttons(view);
      },
    };
  });
}
