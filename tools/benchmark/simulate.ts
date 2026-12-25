import type { MatchEvent } from "../../src/core/events";
import type { GarbageDelivery } from "../../src/core/garbage";
import type { TargetingInput } from "../../src/core/targeting";
import { createMatch, type Match } from "../../src/core/match";
import { byFrame, type Recording } from "../playtest/recording";
import { timing, type SimulationResult } from "./results";

/** Replays a recording frame by frame, timing each part. */
export class TimedReplay {
  readonly match: Match;
  /** Those of the latest frame. */
  events: readonly MatchEvent[] = [];
  private readonly garbage: Map<number, GarbageDelivery[]>;
  private readonly targeting: Map<number, TargetingInput[]>;
  private readonly steps: number[] = [];
  private readonly viewings: number[] = [];

  constructor(private readonly recording: Recording) {
    this.match = createMatch(recording.setup, recording.seed);
    this.garbage = byFrame(recording.garbage);
    this.targeting = byFrame(recording.targeting ?? []);
  }

  get finished(): boolean {
    return this.match.roundFrame >= this.recording.buttons.length || this.match.phase !== "playing";
  }

  frame(): ReturnType<Match["views"]> {
    const frame = this.match.roundFrame;
    const start = performance.now();
    this.events = this.match.step(this.recording.buttons[frame]!, this.garbage.get(frame), this.targeting.get(frame));
    const stepped = performance.now();
    // As in the app: only the first seat, the one played here, shows Swap's other boards.
    const views = this.match.views((seat) => seat === 0);
    this.steps.push(stepped - start);
    this.viewings.push(performance.now() - stepped);
    return views;
  }

  result(): SimulationResult {
    return {
      frames: this.steps.length,
      step: timing(this.steps),
      views: timing(this.viewings),
      boardsAlive: this.match.views().filter((view) => view.alive).length,
    };
  }
}

/** As fast as possible. The first pass only warms up the JIT compiler. */
export function simulate(recording: Recording): SimulationResult {
  let result: SimulationResult | undefined;
  for (let pass = 0; pass < 2; pass++) {
    const replay = new TimedReplay(recording);
    while (!replay.finished) replay.frame();
    result = replay.result();
  }
  return result!;
}
