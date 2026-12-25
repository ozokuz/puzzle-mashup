import type { BoardView } from "../../src/core/boardView";
import type { RoundOfMatch } from "../../src/core/cpu/cpuThreads";
import { FRAMES_PER_SECOND, type MatchSetup } from "../../src/core/match";
import type { ScoringChoices } from "../../src/core/room/series";
import type { TargetingChoice } from "../../src/core/targeting";
import type { LinkQuality } from "../../src/net/simulatedLink";
import { CaseRound } from "./caseRound";
import { CrowdRules } from "./crowdRules";
import { checkFrame, type FrameCheck } from "./invariants";
import { playMatch, type PlayedMatch } from "./playMatch";
import { playOnlineRound } from "./playOnline";
import { playRoom, type RoomPlan } from "./playRoom";
import type { PlayerSpec } from "./players";
import { replay, type Recording } from "./recording";
import { FusionUse } from "./fusionUse";
import { countEvent, countSwap, type Counters } from "./stats";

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
  /** What each seat targets from the start. Left out, Even, which is all that CPUs use in play. */
  targeting?: TargetingChoice[];
  /** Everybody also chooses something new at random, about once in this many frames. */
  choosing?: number;
  /** Plays a whole match under this scoring instead of one round. The seed decides those of its rounds. */
  scoring?: ScoringChoices;
  /** With `scoring`: plays it in an online room, with this happening. */
  room?: RoomPlan;
  /** The report compares the finishing positions of the groups in this case. Cases with the same `where` add up. */
  compared?: Compared;
  /** Plays online: seat 1 is the host's computer, seat 2 the guest's, over this connection. */
  link?: LinkQuality;
}

/** What sets the players of a case apart, and what to call the case in the report. */
export interface Compared {
  what: "game" | "targeting";
  where: string;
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
  /** Everyone who played, best first and in groups that share a position. Empty without an end. */
  finish?: number[][];
  seats: Counters[];
  checksum: number;
  /** For a whole match. `frames` are then those of all its rounds, and `winners` and `finish` the match's. */
  match?: PlayedMatch;
  /** Set unless the round finished. */
  problem?: { message: string; recording: Recording };
}

export interface RoundOptions {
  frameLimit?: number;
  check?: FrameCheck;
  /** The match that it is a round of. */
  of?: RoundOfMatch;
}

/** Swap's clock and combo go by the round's frame, also for a player who is out. */
const withoutClock = (view: BoardView): BoardView => (view.swap ? { ...view, swap: { ...view.swap, framesLeft: 0, combo: null } } : view);

/** Plays one round, checking every frame, then replays it from its inputs and compares. */
export function playRound(test: PlaytestCase, seed: number, options: RoundOptions = {}): RoundResult {
  const { frameLimit = ROUND_LIMIT_FRAMES, check = checkFrame } = options;
  const { match: setup } = test;
  if (test.players.length !== setup.seats.length) throw new Error(`${test.name}: one player per seat, please`);
  if (test.room) return playRoom(test, test.room, seed, frameLimit, check);
  if (test.scoring) return playMatch(test, test.scoring, seed, options);
  if (test.link) return playOnlineRound(test, test.link, seed, frameLimit, check);
  const recording: Recording = { setup, seed, buttons: [], garbage: [], targeting: [] };
  const seats: Counters[] = setup.seats.map(() => ({}));
  const uses = setup.seats.map(() => new FusionUse());
  const checksums: number[] = [];
  const result = (outcome: RoundOutcome, frames: number, winners: number[], checksum: number, message?: string) => ({
    seed, outcome, frames, winners, finish, seats, checksum,
    ...(message === undefined ? {} : { problem: { message, recording } }),
  });

  let frame = 0;
  let finish: number[][] = [];
  try {
    const round = new CaseRound(test, seed, options);
    const { match } = round;
    const crowd = new CrowdRules(match);
    while (match.phase === "playing" && match.roundFrame < frameLimit) {
      frame = match.roundFrame;
      const input = round.choose();
      recording.buttons.push(input.buttons);
      recording.garbage.push(...input.garbage);
      recording.targeting!.push(...input.targeting);

      const before = round.views;
      round.play(input);
      round.events.forEach((events, seat) => events.forEach((event) => countEvent(seats[seat]!, event)));
      round.views.forEach((view, i) => {
        if (!before[i]!.alive) return;
        check(before[i]!, view, round.events[i]!);
        countSwap(seats[i]!, before[i]!, view, round.events[i]!);
        uses[i]!.count(seats[i]!, before[i]!, view, round.events[i]!);
      });
      crowd.after({ frame, chosen: input.targeting, pressure: input.garbage, events: round.allEvents, views: round.views, shown: match });
      finish = round.allEvents.find((event) => event.type === "roundOver")?.finish ?? finish;
      if (match.roundFrame % CHECKSUM_EVERY === 0) checksums.push(match.checksum());
    }

    round.views.forEach((view, seat) => {
      if (JSON.stringify(withoutClock(match.view(seat))) !== JSON.stringify(withoutClock(view))) throw new Error(`Seat ${seat} is out, but its board changed`);
    });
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
