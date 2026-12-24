import type { BoardView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";
import { OnlineRound } from "../../src/net/onlineRound";
import { readGuestMessage, readHostMessage, writeMessage, type GuestRoundMessage, type HostRoundMessage } from "../../src/net/protocol";
import { createSimulatedLink, type LinkQuality } from "../../src/net/simulatedLink";
import { FusionUse } from "./fusionUse";
import type { FrameCheck } from "./invariants";
import { createPlayer } from "./players";
import type { PlaytestCase, RoundOutcome, RoundResult } from "./playRound";
import type { Recording } from "./recording";
import { countEvent, countSwap, type Counters } from "./stats";

/** After the end, time for everything on its way to arrive. */
const DRAIN_TICKS = 300;

export interface OnlineRecording extends Recording {
  link: LinkQuality;
}

type Side = 0 | 1;
const SIDES: readonly Side[] = [0, 1];

interface Hooks {
  buttons(side: Side, view: BoardView, events: readonly MatchEvent[]): number;
  /** After each frame that a computer has played of its own board. */
  played?(side: Side, before: BoardView, after: BoardView, events: readonly MatchEvent[]): void;
  /** Every event that a computer has seen, of both boards. */
  seen?(side: Side, event: MatchEvent): void;
}

/** One round on two computers: the host's in seat 0 and the guest's in seat 1. */
function run({ setup, seed, link: quality }: Pick<OnlineRecording, "setup" | "seed" | "link">, frameLimit: number, hooks: Hooks): [OnlineRound, OnlineRound] {
  const link = createSimulatedLink(quality, seed);
  const make = (side: Side) =>
    new OnlineRound({
      setup, seed, round: 1, owners: SIDES, computer: side, ...(side === 0 ? { guests: [1] } : {}), send: (message) => link.ends[side].send(writeMessage(message)),
    });
  const rounds: [OnlineRound, OnlineRound] = [make(0), make(1)];
  for (const side of SIDES) {
    link.ends[side].onMessage = (text) => {
      // What a real room reads and refuses.
      const message = (side === 0 ? readGuestMessage(text) : readHostMessage(text)) as HostRoundMessage | GuestRoundMessage | null;
      if (!message || !rounds[side].receive(message, 1 - side)) throw new Error(`Refused: ${text.slice(0, 200)}`);
    };
  }
  const views = SIDES.map((side) => rounds[side].view(side));
  const own: MatchEvent[][] = [[], []];
  const frames = [0, 0];
  /** After a frame. A computer that catches up plays two in one tick. */
  const settle = (side: Side) => {
    const round = rounds[side];
    const events = round.takeEvents();
    for (const event of events) hooks.seen?.(side, event);
    if (round.frame === frames[side]) return;
    frames[side] = round.frame;
    const after = round.view(side);
    own[side] = events.filter((event) => "seat" in event && event.seat === side);
    hooks.played?.(side, views[side]!, after, own[side]!);
    views[side] = after;
  };
  let drained = 0;
  while (drained < DRAIN_TICKS && rounds[0].frame < frameLimit) {
    if (rounds.every((round) => round.winners)) drained++;
    link.tick();
    for (const side of SIDES) {
      rounds[side].tick(() => {
        if (rounds[side].frame !== frames[side]) settle(side);
        return hooks.buttons(side, views[side]!, own[side]!);
      });
      settle(side);
    }
  }
  return rounds;
}

const ending = (rounds: readonly OnlineRound[]) =>
  rounds.map((round) => ({ winners: round.winners, frames: [round.framesPlayed(0), round.framesPlayed(1)], boards: [round.checksum(0), round.checksum(1)] }));

/** Plays an online round over a pretend link. Both computers must agree to the end, and a replay must come out the same. */
export function playOnlineRound(test: PlaytestCase, link: LinkQuality, seed: number, frameLimit: number, check: FrameCheck): RoundResult {
  const recording: OnlineRecording = { setup: test.match, seed, link, buttons: [[], []], garbage: [] };
  const seats: Counters[] = [{}, {}];
  /** By the seat's own computer, because only that one sees every frame of the board. */
  const swaps: Counters[] = [{}, {}];
  const uses = [new FusionUse(), new FusionUse()];
  let finish: number[][] = [];
  const counted: Counters[][] = [[{}, {}], [{}, {}]];
  const result = (outcome: RoundOutcome, frames: number, winners: number[], checksum: number, message?: string): RoundResult => ({
    seed, outcome, frames, winners, finish, seats, checksum, ...(message === undefined ? {} : { problem: { message, recording } }),
  });
  try {
    const players = test.players.map((spec, seat) => createPlayer(spec, test.match.seats[seat]!, seed, seat));
    const rounds = run(recording, frameLimit, {
      buttons(side, view, events) {
        const mask = players[side]!.buttons(view, events);
        recording.buttons[side]!.push(mask);
        return mask;
      },
      played(side, before, after, events) {
        check(before, after, events);
        countSwap(swaps[side]!, before, after, events);
        uses[side]!.count(swaps[side]!, before, after, events);
      },
      seen(side, event) {
        if ("seat" in event) countEvent(counted[side]![event.seat]!, event);
      },
    });
    seats.splice(0, 2, ...counted[0]!);
    const [host, guest] = ending(rounds);
    finish = rounds[0].result.map((group) => [...group]);
    const frames = Math.max(...host!.frames);
    const winners = [...(host!.winners ?? [])];
    const checksum = host!.boards[0]!;
    const desyncs = rounds.flatMap((round) => round.desyncs);
    if (desyncs.length > 0) return result("failed", frames, winners, checksum, `A board fell out of step at frame ${desyncs[0]!.frame}`);
    if (!host!.winners) return result("overLimit", frames, winners, checksum, `Still going after ${frameLimit} frames`);
    if (JSON.stringify(host) !== JSON.stringify(guest)) return result("failed", frames, winners, checksum, "The computers disagree at the end");
    if (JSON.stringify(sorted(counted[0]!)) !== JSON.stringify(sorted(counted[1]!))) {
      return result("failed", frames, winners, checksum, "The computers saw different events");
    }
    seats.forEach((own, side) => Object.assign(own, swaps[side]));
    if (JSON.stringify(ending(replayOnline(recording))) !== JSON.stringify([host, guest])) {
      return result("replayDiffered", frames, winners, checksum, "The replay ends differently");
    }
    return result("finished", frames, winners, checksum);
  } catch (error) {
    const frame = Math.max(...recording.buttons.map((masks) => masks.length));
    return result("failed", frame, [], 0, `Frame ${frame}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const sorted = (counters: Counters[]) => counters.map((all) => Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)));

/** Plays both computers' inputs again over the same link. */
export function replayOnline(recording: OnlineRecording, check?: FrameCheck): [OnlineRound, OnlineRound] {
  const next = [0, 0];
  // A round that broke stops where its inputs do.
  const frames = Math.max(...recording.buttons.map((masks) => masks.length));
  return run(recording, frames + 1, {
    buttons: (side) => recording.buttons[side]![next[side]!++] ?? 0,
    played: (_side, before, after, events) => check?.(before, after, events),
  });
}
