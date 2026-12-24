import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { ALL_BUTTONS, Button } from "../../src/core/buttons";
import type { GarbageDelivery } from "../../src/core/garbage";
import { createMatch, type Match, type MatchSetup } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";
import type { MatchEvent } from "../../src/core/events";
import type { Recording } from "../../tools/playtest/recording";

import { checkFrame } from "../../tools/playtest/invariants";
export { replay, type Recording } from "../../tools/playtest/recording";

const FOLDER = resolve(import.meta.dirname, "../../test-results/recordings");

/**
 * Plays random buttons, held for random times, plus random garbage. With more than two seats, some of it claims
 * to come from one of the others, because random play hardly attacks. Every frame must keep the
 * rules in `checkFrame`, and `check` runs after it.
 * Any failure prints the setup and seed and saves the recording.
 */
export function playRandomly(setup: MatchSetup, seed: number, maxFrames: number, check: (match: Match, events: readonly MatchEvent[]) => void = () => {}) {
  const recording: Recording = { setup, seed, buttons: [], garbage: [] };
  const random = createStream(seed ^ 0x5eed);
  const held = setup.seats.map(() => 0);
  const garbageOdds = Math.max(1, Math.floor(setup.seats.length / 2));
  const match = createMatch(setup, seed);
  try {
    while (match.phase === "playing" && match.roundFrame < maxFrames) {
      held.forEach((_, i) => {
        if (nextInt(random, 6) > 0) return;
        const tilt = nextInt(random, 3) === 0 ? Button.SoftDrop : 0;
        held[i] = (nextInt(random, ALL_BUTTONS + 1) & nextInt(random, ALL_BUTTONS + 1)) | tilt;
      });
      const garbage: GarbageDelivery[] = [];
      if (nextInt(random, 400) < garbageOdds) {
        const seat = nextInt(random, setup.seats.length);
        const delivery = { seat, units: 1 + nextInt(random, 60), frame: match.roundFrame + nextInt(random, 30) };
        const from = setup.seats.length > 2 ? nextInt(random, setup.seats.length) : seat;
        garbage.push(from === seat ? delivery : { ...delivery, from });
      }
      recording.buttons.push([...held]);
      recording.garbage.push(...garbage);
      const before = match.views();
      const events = match.step(held, garbage);
      const own = (seat: number): MatchEvent[] => events.filter((e) => "seat" in e && e.seat === seat);
      match.views().forEach((view, seat) => checkFrame(before[seat]!, view, own(seat)));
      check(match, events);
    }
  } catch (cause) {
    throw reportFailure(recording, cause);
  }
  return { match, recording };
}

export function reportFailure(recording: Recording, cause: unknown): Error {
  mkdirSync(FOLDER, { recursive: true });
  const file = resolve(FOLDER, `seed-${recording.seed}-${process.pid}.json`);
  writeFileSync(file, JSON.stringify(recording));
  const reason = cause instanceof Error ? cause.message : String(cause);
  return new Error(
    `${reason}\nframe ${recording.buttons.length - 1}, seed ${recording.seed}, setup ${JSON.stringify(recording.setup)}\ninputs saved to ${file}`,
    { cause },
  );
}
