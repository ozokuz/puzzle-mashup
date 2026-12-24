// GDD 9.1 and story 42: nobody's own board waits for another computer, and whoever fell behind catches up alone.
import { describe, expect, test } from "vitest";
import type { LinkQuality } from "../../../src/net/simulatedLink";
import { OnlineTable } from "../../support/online";
import { GOOD, nothing, POOR, setupOf } from "../../support/severalGuests";
import { EMPTY_TETRA } from "../../support/versus";

const TERRIBLE: LinkQuality = { delay: 9, jitter: 12, hiccups: { percent: 1, ticks: 90 } };
const table = (computers: number, quality: LinkQuality | readonly LinkQuality[]) =>
  new OnlineTable(setupOf(...Array<typeof EMPTY_TETRA>(computers).fill(EMPTY_TETRA)), 1, quality, Array.from({ length: computers }, (_, i) => i));

/** Runs the computers for which `runs` says so. Returns how many frames each one played on each tick. */
function record(online: OnlineTable, ticks: number, runs: (computer: number, tick: number) => boolean = () => true): number[][] {
  return Array.from({ length: ticks }, (_, tick) => {
    const before = online.rounds.map((round) => round.frame);
    online.tick(before.map(() => nothing), before.flatMap((_, computer) => (runs(computer, tick) ? [computer] : [])));
    return online.rounds.map((round, computer) => round.frame - before[computer]!);
  });
}
const framesOf = (played: number[][], computer: number) => played.map((all) => all[computer]!);
const steady = (played: number[][], computers: readonly number[]) => {
  for (const computer of computers) expect(framesOf(played, computer).every((frames) => frames === 1), `computer ${computer}`).toBe(true);
};
const others = (online: OnlineTable, computer: number) => [...online.rounds.keys()].filter((other) => other !== computer);

describe.each([["two", 2], ["five", 5]])("with %s computers", (_name, computers) => {
  test.each([["a guest", 1], ["the host", 0]])("%s who freezes for 4 seconds catches up alone, without racing", (_who, frozen) => {
    const online = table(computers, GOOD);
    steady(record(online, 120), [...online.rounds.keys()]);
    steady(record(online, 240, (computer) => computer !== frozen), others(online, frozen));
    const after = record(online, 1500);
    steady(after, others(online, frozen));
    const frames = framesOf(after, frozen);
    expect(Math.min(...frames)).toBe(1);
    // At most one frame more in any four ticks.
    for (let i = 0; i + 4 <= frames.length; i++) expect(frames.slice(i, i + 4).reduce((sum, own) => sum + own)).toBeLessThanOrEqual(5);
    const [least, most] = [Math.min(...online.rounds.map((round) => round.frame)), Math.max(...online.rounds.map((round) => round.frame))];
    expect(most - least).toBeLessThanOrEqual(4);
    // And then it keeps to the others' speed.
    expect(record(online, 600).every((all) => all.every((own) => own === 1))).toBe(true);
  });

  test.each([["poor", POOR], ["terrible", TERRIBLE]])("a %s connection costs nobody a frame, and nobody speeds up over it", (_name, bad) => {
    for (const quality of [bad, [bad, GOOD, GOOD, GOOD]]) {
      const online = table(computers, quality);
      const played = record(online, 3600);
      for (const computer of online.rounds.keys()) {
        expect(Math.min(...framesOf(played, computer)), `computer ${computer}`).toBe(1);
        // A guest has to guess how long messages take, and may end up a little early. The host never follows it.
        expect(online.rounds[computer]!.frame - 3600, `computer ${computer}`).toBeLessThanOrEqual(computer === 0 ? 0 : 15);
      }
    }
  });

  test.each([["guest's", 1], ["host's", 0]])("a %s clock that runs 2% slow is evened out by that computer alone", (_whose, slow) => {
    const online = table(computers, POOR);
    const played = record(online, 3600, (computer, tick) => computer !== slow || tick % 50 !== 0);
    for (const other of others(online, slow)) {
      expect(Math.min(...framesOf(played, other))).toBe(1);
      expect(online.rounds[other]!.frame - 3600, `computer ${other}`).toBeLessThanOrEqual(8);
      // The host may stay behind by about as long as a message takes.
      expect(online.rounds[other]!.frame - online.rounds[slow]!.frame).toBeLessThanOrEqual(slow === 0 ? 30 : 12);
    }
  });
});

test("one guest whose clock runs fast doesn't hurry the others", () => {
  const online = table(5, GOOD);
  let extra = 0;
  for (let i = 0; i < 1500; i++) {
    online.tick(Array(5).fill(nothing));
    if (i % 100 === 0) {
      online.rounds[2]!.tick(() => 0);
      extra++;
    }
  }
  expect(online.rounds.map((round) => round.frame)).toEqual([1500, 1500, 1500 + extra, 1500, 1500]);
});

test("a computer that can't keep up holds up nobody until it is 5 seconds behind, and the round goes on", () => {
  const online = table(4, GOOD);
  const played = record(online, 1500, (computer, tick) => computer !== 1 || tick % 2 === 0);
  const from = played.findIndex((all) => [0, 2, 3].some((computer) => all[computer] === 0));
  // At half speed plus a quarter of that it loses 3 frames in 8.
  expect(from).toBeGreaterThan(300 / 0.375 - 60);
  steady(played.slice(0, from), [0, 2, 3]);
  expect(online.rounds[0]!.frame - online.rounds[1]!.frame).toBeLessThanOrEqual(305);
  record(online, 2000);
  expect(online.rounds.map((round) => round.isWaiting)).toEqual([false, false, false, false]);
  expect(online.rounds[0]!.frame - online.rounds[1]!.frame).toBeLessThanOrEqual(4);
  expect(online.desyncs()).toEqual([]);
});
