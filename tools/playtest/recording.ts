import type { GarbageDelivery } from "../../src/core/garbage";
import type { MatchEvent } from "../../src/core/events";
import type { OrderedElimination } from "../../src/core/seat";
import type { TargetingInput } from "../../src/core/targeting";
import { createMatch, type Match, type MatchSetup } from "../../src/core/match";

/** Everything needed to play a match again. */
export interface Recording {
  setup: MatchSetup;
  seed: number;
  /** One list of masks per frame. */
  buttons: number[][];
  garbage: GarbageDelivery[];
  /** What players chose to target. Recordings from before targeting have none. */
  targeting?: TargetingInput[];
  /** Who fell by order. Left out if nobody did. */
  eliminations?: OrderedElimination[];
}

/** Plays a recording again. `eachFrame` runs after every frame and returns the match to go on with. */
export function replay(recording: Recording, eachFrame?: (match: Match, events: MatchEvent[]) => Match): Match {
  let match = createMatch(recording.setup, recording.seed);
  const due = byFrame(recording.garbage);
  const targeting = byFrame(recording.targeting ?? []);
  const eliminations = byFrame(recording.eliminations ?? []);
  for (const buttons of recording.buttons) {
    // Garbage is stamped, so when it is handed over doesn't matter as long as it isn't late.
    const events = match.step(buttons, due.get(match.roundFrame), targeting.get(match.roundFrame), eliminations.get(match.roundFrame));
    if (eachFrame) match = eachFrame(match, events);
  }
  return match;
}

/** Stamped inputs by the frame they are for. */
export function byFrame<T extends { frame: number }>(inputs: readonly T[]): Map<number, T[]> {
  const frames = new Map<number, T[]>();
  for (const input of inputs) {
    const same = frames.get(input.frame);
    if (same) same.push(input);
    else frames.set(input.frame, [input]);
  }
  return frames;
}
