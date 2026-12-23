import type { GarbageDelivery } from "../../src/core/garbage";
import type { MatchEvent } from "../../src/core/events";
import { createMatch, type Match, type MatchSetup } from "../../src/core/match";

/** Everything needed to play a match again. */
export interface Recording {
  setup: MatchSetup;
  seed: number;
  /** One list of masks per frame. */
  buttons: number[][];
  garbage: GarbageDelivery[];
}

/** Plays a recording again. `eachFrame` runs after every frame and returns the match to go on with. */
export function replay(recording: Recording, eachFrame?: (match: Match, events: MatchEvent[]) => Match): Match {
  let match = createMatch(recording.setup, recording.seed);
  const due = deliveriesByFrame(recording.garbage);
  for (const buttons of recording.buttons) {
    // Garbage is stamped, so when it is handed over doesn't matter as long as it isn't late.
    const events = match.step(buttons, due.get(match.roundFrame));
    if (eachFrame) match = eachFrame(match, events);
  }
  return match;
}

export function deliveriesByFrame(garbage: readonly GarbageDelivery[]): Map<number, GarbageDelivery[]> {
  const byFrame = new Map<number, GarbageDelivery[]>();
  for (const delivery of garbage) {
    const same = byFrame.get(delivery.frame);
    if (same) same.push(delivery);
    else byFrame.set(delivery.frame, [delivery]);
  }
  return byFrame;
}
