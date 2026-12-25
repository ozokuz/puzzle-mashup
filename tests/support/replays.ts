import { expect } from "vitest";
import type { MatchEvent } from "../../src/core/events";
import { finishingGroups } from "../../src/core/referee";
import { readRecording, type RoundRecording } from "../../src/core/replay/recording";
import { ReplayRound } from "../../src/core/replay/replayRound";
import type { OnlineRound } from "../../src/net/onlineRound";

/** Plays a recording, as a file would hold it, to its end. */
export function playAgain(recording: RoundRecording): { round: ReplayRound; events: MatchEvent[]; finish: number[][] } {
  const read = readRecording(JSON.parse(JSON.stringify(recording)));
  expect(read).toEqual(recording);
  const round = new ReplayRound(read!);
  const events: MatchEvent[] = [];
  while (!round.isOver) events.push(...round.step());
  expect(round.isComplete).toBe(true);
  return { round, events, finish: finishingGroups(round.match.winners, round.match.eliminations) };
}

/** The recording of a finished online round gives the same round again: who fell when, every attack, and every board that is out. */
export function expectReplay(host: OnlineRound, sent?: readonly MatchEvent[]): void {
  const { round, events, finish } = playAgain(host.recording!);
  expect(finish).toEqual(host.result);
  const { seats } = round.match.save().state.round;
  host["seats"].forEach((own, seat) => {
    expect(seats[seat]!.toppedOutFrame, `seat ${seat}`).toBe(own.toppedOutFrame < round.length ? own.toppedOutFrame : -1);
    // The others may have played on after the end.
    if (own.toppedOutFrame >= 0 && own.toppedOutFrame < round.length) expect(round.match.checksum(seat), `seat ${seat}`).toBe(host.checksum(seat));
  });
  expect([...round.match.choices]).toEqual(host.targeting?.choices ?? [...round.match.choices]);
  const attacks = (all: readonly MatchEvent[]) => all.filter((event) => event.type === "garbageSent");
  if (sent) expect(attacks(events)).toEqual(attacks(sent));
}
