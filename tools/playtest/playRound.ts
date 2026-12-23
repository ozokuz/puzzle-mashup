import type { MatchEvent } from "../../src/core/events";
import type { GarbageDelivery } from "../../src/core/garbage";
import { createMatch, FRAMES_PER_SECOND, type MatchSetup } from "../../src/core/match";
import type { LinkQuality } from "../../src/net/simulatedLink";
import { checkFrame, type FrameCheck } from "./invariants";
import { playOnlineRound } from "./playOnline";
import { createPlayer, type PlayerSpec } from "./players";
import { replay, type Recording } from "./recording";
import { countEvent, type Counters } from "./stats";

/** The spec's limit: a round still going after 30 simulated minutes is reported. */
export const ROUND_LIMIT_FRAMES = 30 * 60 * FRAMES_PER_SECOND;
/** How often a replay is compared with the original, besides the end. */
const CHECKSUM_EVERY = 600;

/** Garbage from nobody, for boards without an opponent. */
export interface Pressure {
  everyFrames: number;
  units: number;
  /** Added to every further delivery, so that rounds end. */
  growth: number;
}

/** One line of a playtest plan. Plain data. */
export interface PlaytestCase {
  name: string;
  match: MatchSetup;
  /** One per seat. */
  players: PlayerSpec[];
  rounds: number;
  /** Rounds use this seed and the ones after it. */
  firstSeed: number;
  pressure?: Pressure;
  /** Plays online: seat 1 is the host's computer, seat 2 the guest's, over this connection. */
  link?: LinkQuality;
}

export type RoundOutcome =
  | "finished"
  /** Still going at the frame limit. */
  | "overLimit"
  /** A crash or a broken rule. */
  | "failed"
  | "replayDiffered";

export interface RoundResult {
  seed: number;
  outcome: RoundOutcome;
  frames: number;
  winners: number[];
  seats: Counters[];
  checksum: number;
  /** Set unless the round finished. */
  problem?: { message: string; recording: Recording };
}

export interface RoundOptions {
  frameLimit?: number;
  check?: FrameCheck;
}

/** Plays one round, checking every frame, then replays it from its inputs and compares. */
export function playRound(test: PlaytestCase, seed: number, options: RoundOptions = {}): RoundResult {
  const { frameLimit = ROUND_LIMIT_FRAMES, check = checkFrame } = options;
  const { match: setup, pressure } = test;
  if (test.players.length !== setup.seats.length) throw new Error(`${test.name}: one player per seat, please`);
  if (test.link) return playOnlineRound(test, test.link, seed, frameLimit, check);
  const recording: Recording = { setup, seed, buttons: [], garbage: [] };
  const seats: Counters[] = setup.seats.map(() => ({}));
  const checksums: number[] = [];
  const result = (outcome: RoundOutcome, frames: number, winners: number[], checksum: number, message?: string) => ({
    seed, outcome, frames, winners, seats, checksum,
    ...(message === undefined ? {} : { problem: { message, recording } }),
  });

  let frame = 0;
  try {
    const match = createMatch(setup, seed);
    const players = test.players.map((spec, i) => createPlayer(spec, setup.seats[i]!.board, seed, i));
    let views = match.views();
    let events: MatchEvent[][] = seats.map(() => []);
    while (match.phase === "playing" && match.roundFrame < frameLimit) {
      frame = match.roundFrame;
      const buttons = players.map((player, i) => player.buttons(views[i]!, events[i]!));
      const garbage = pressure ? pressureAt(pressure, frame, seats.length) : [];
      recording.buttons.push(buttons);
      recording.garbage.push(...garbage);

      events = seats.map(() => []);
      for (const event of match.step(buttons, garbage)) {
        if (!("seat" in event)) continue;
        events[event.seat]!.push(event);
        countEvent(seats[event.seat]!, event);
      }
      const after = match.views();
      after.forEach((view, i) => check(views[i]!, view, events[i]!));
      views = after;
      if (match.roundFrame % CHECKSUM_EVERY === 0) checksums.push(match.checksum());
    }

    const checksum = match.checksum();
    const differs = firstDifference(recording, checksums, checksum);
    const winners = [...match.winners];
    if (differs) return result("replayDiffered", match.roundFrame, winners, checksum, differs);
    if (match.phase === "finished") return result("finished", match.roundFrame, winners, checksum);
    return result("overLimit", match.roundFrame, winners, checksum, `Still going after ${frameLimit} frames`);
  } catch (error) {
    return result("failed", frame, [], 0, `Frame ${frame}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Every seat gets the same amount, staggered so that they don't all land at once. */
function pressureAt({ everyFrames, units, growth }: Pressure, frame: number, seats: number): GarbageDelivery[] {
  const garbage: GarbageDelivery[] = [];
  for (let seat = 0; seat < seats; seat++) {
    const played = frame - Math.floor((seat * everyFrames) / seats);
    if (played <= 0 || played % everyFrames !== 0) continue;
    garbage.push({ seat, units: units + growth * (played / everyFrames - 1), frame });
  }
  return garbage;
}

function firstDifference(recording: Recording, checksums: readonly number[], end: number): string | null {
  let differs: string | null = null;
  const replayed = replay(recording, (match) => {
    const at = match.roundFrame;
    if (!differs && at % CHECKSUM_EVERY === 0 && match.checksum() !== checksums[at / CHECKSUM_EVERY - 1]) {
      differs = `The replay differs by frame ${at}`;
    }
    return match;
  });
  return differs ?? (replayed.checksum() === end ? null : "The replay ends differently");
}
