import type { MatchEvent } from "../events";
import { createMatch, restoreMatch, type Match, type SavedMatch } from "../match";
import type { RoundRecording } from "./recording";
import { readRuns, type Runs } from "./runs";

/** Frames between two saved states at first: 5 seconds. */
const SPACING = 300;
/** Beyond this many, every second one goes, so a long round takes no more memory than a short one. */
const MOST_SAVED = 60;

/**
 * Plays a recorded round again, from any frame. It keeps saved states along the way, so that going back or ahead
 * takes a few seconds' worth of frames at most, once `explore` has been through the round.
 */
export class ReplayRound {
  /** Look at it, but don't step it. */
  match: Match;
  private readonly runs: Runs[];
  private readonly inputs: { [K in "targeting" | "eliminations" | "late"]: ReadonlyMap<number, RoundRecording[K]> };
  /** By frame. There is always one from before the first. */
  private readonly saved = new Map<number, SavedMatch>();
  /** Runs ahead of play to save states. */
  private scout: Match;

  constructor(
    private readonly recording: RoundRecording,
    private spacing = SPACING,
    private readonly mostSaved = MOST_SAVED,
  ) {
    const { setup, seed, inputs, targeting, eliminations, late } = recording;
    this.match = createMatch(setup, seed);
    this.scout = createMatch(setup, seed);
    this.runs = inputs.map((text) => readRuns(text)!);
    this.inputs = { targeting: byFrame(targeting), eliminations: byFrame(eliminations), late: byFrame(late) };
    this.saved.set(0, this.match.save());
  }

  /** The frame that is played next. */
  get frame(): number {
    return this.match.roundFrame;
  }

  /** In frames. */
  get length(): number {
    return this.recording.frames;
  }

  /** There is nothing left to play. */
  get isOver(): boolean {
    return this.isDone(this.match);
  }

  /** Whether the round is decided on its last frame. If not, the rules have changed since it was recorded. Counts once it is over. */
  get isComplete(): boolean {
    return this.match.phase === "finished" && this.frame === this.length;
  }

  private isDone(match: Match): boolean {
    return match.phase !== "playing" || match.roundFrame >= this.length;
  }

  step(): MatchEvent[] {
    return this.isOver ? [] : this.advance(this.match);
  }

  private advance(match: Match): MatchEvent[] {
    const frame = match.roundFrame;
    const { targeting, eliminations, late } = this.inputs;
    const events = match.step(this.runs.map((runs) => runs.at(frame)), [], targeting.get(frame), eliminations.get(frame), late.get(frame));
    if (match.roundFrame % this.spacing === 0 && !this.saved.has(match.roundFrame)) this.save(match);
    return events;
  }

  private save(match: Match): void {
    this.saved.set(match.roundFrame, match.save());
    if (this.saved.size <= this.mostSaved) return;
    this.spacing *= 2;
    for (const frame of this.saved.keys()) if (frame % this.spacing !== 0) this.saved.delete(frame);
  }

  /**
   * Goes to a frame, or to the end if the round has fewer. It plays at most `most` frames, so that a long way can be
   * made in several calls. Returns whether it is there. Another frame may be asked for before that.
   */
  seek(frame: number, most = Infinity): boolean {
    const target = Math.max(0, Math.min(frame, this.length));
    const nearest = Math.max(...[...this.saved.keys()].filter((own) => own <= target));
    if (this.frame > target || this.frame < nearest) this.match = restoreMatch(this.saved.get(nearest)!);
    for (let i = 0; i < most && this.frame < target && !this.isOver; i++) this.advance(this.match);
    return this.frame >= target || this.isOver;
  }

  /** Saves states ahead of play, for quick jumps. Plays at most `most` frames, and returns whether there is more to do. */
  explore(most: number): boolean {
    const latest = Math.max(...this.saved.keys());
    if (latest > this.scout.roundFrame) this.scout = restoreMatch(this.saved.get(latest)!);
    for (let i = 0; i < most && !this.isDone(this.scout); i++) this.advance(this.scout);
    return !this.isDone(this.scout);
  }
}

function byFrame<T extends { frame: number }>(inputs: readonly T[]): Map<number, T[]> {
  return Map.groupBy(inputs, ({ frame }) => frame);
}
