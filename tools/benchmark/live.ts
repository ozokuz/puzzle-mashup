import type { Cpu } from "../../src/core/cpu/cpuPlayer";
import { createCpus, type CpuThreads } from "../../src/core/cpu/cpuThreads";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import type { MatchEvent } from "../../src/core/events";
import { createMatch, type Match } from "../../src/core/match";
import { LINEUPS, type LineupName } from "./lineups";
import { timing, type SimulationResult } from "./results";

/** Every CPU at one level, or all levels in turns. */
export type LiveLevel = CpuLevel | "mixed";
export const LIVE_LEVELS: readonly LiveLevel[] = [...CPU_LEVELS, "mixed"];

export interface LiveRound {
  lineup: LineupName;
  boards: number;
  seed: number;
  frames: number;
  level: LiveLevel;
}

/** Plays rounds of CPUs that send each other garbage, frame by frame, as `simWorker.ts` does, and times each part. */
export class TimedLive {
  match!: Match;
  /** Those of the latest frame. */
  events: readonly MatchEvent[] = [];
  private cpus: (Cpu | null)[] = [];
  /** The boards as they are now. The CPUs see what the screen shows. */
  private views: ReturnType<Match["views"]> = [];
  private rounds = 0;
  private attacks = 0;
  private readonly thinking: number[] = [];
  private readonly steps: number[] = [];
  private readonly viewings: number[] = [];
  private readonly whole: number[] = [];
  private readonly latePerSecond: number[] = [];
  private lateBefore = 0;

  /** Without `threads`, the CPUs think on this thread. */
  constructor(private readonly job: LiveRound, private readonly threads?: CpuThreads) {
    this.nextRound();
  }

  get finished(): boolean {
    return this.steps.length >= this.job.frames;
  }

  /** Once somebody has won, another round begins. */
  private nextRound(): void {
    const { lineup, boards, seed, level } = this.job;
    const setup = LINEUPS[lineup](boards);
    // In groups over the whole lineup, so that every game has every level.
    const kinds = new Set(setup.seats.map((seat) => JSON.stringify(seat))).size;
    const levels = setup.seats.map((_, seat) => (level === "mixed" ? CPU_LEVELS[Math.floor(seat / kinds) % CPU_LEVELS.length]! : level));
    const roundSeed = seed + this.rounds++;
    this.match = createMatch(setup, roundSeed);
    this.cpus = createCpus(setup, levels, roundSeed, this.threads && { threads: this.threads });
    this.views = this.look();
  }

  /** Like the app, which shows Swap's other boards for the people here only. */
  private look(): ReturnType<Match["views"]> {
    return this.match.views((seat) => seat === 0);
  }

  frame(): ReturnType<Match["views"]> {
    if (this.match.phase !== "playing") this.nextRound();
    const { match } = this;
    const start = performance.now();
    const buttons = this.cpus.map((cpu, seat) => cpu!.buttons(this.views[seat]!));
    const thought = performance.now();
    this.events = match.step(buttons);
    const stepped = performance.now();
    this.views = this.look();
    const end = performance.now();
    this.thinking.push(thought - start);
    this.steps.push(stepped - thought);
    this.viewings.push(end - stepped);
    this.whole.push(end - start);
    const second = Math.floor((this.whole.length - 1) / 60);
    this.latePerSecond[second] = (this.threads?.counts.late ?? 0) - this.lateBefore;
    if (this.whole.length % 60 === 0) this.lateBefore = this.threads?.counts.late ?? 0;
    for (const { type } of this.events) if (type === "garbageSent") this.attacks++;
    return this.views;
  }

  result(): SimulationResult {
    const { asked = 0, late = 0 } = this.threads?.counts ?? {};
    return {
      frames: this.steps.length,
      step: timing(this.steps),
      views: timing(this.viewings),
      boardsAlive: this.match.views().filter((view) => view.alive).length,
      live: { thinking: timing(this.thinking), whole: timing(this.whole), rounds: this.rounds, attacks: this.attacks, asked, late, latePerSecond: this.latePerSecond },
    };
  }
}

/** As fast as possible, with all thinking on this thread. The first pass only warms up the JIT compiler. */
export function simulateLive(job: LiveRound): SimulationResult {
  let result: SimulationResult | undefined;
  for (const frames of [Math.min(600, job.frames), job.frames]) {
    const live = new TimedLive({ ...job, frames });
    while (!live.finished) live.frame();
    result = live.result();
  }
  return result!;
}
