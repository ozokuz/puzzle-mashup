import { expect, test } from "vitest";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import type { BoardSetup } from "../../src/core/board";
import { decisionsOf } from "../../tools/inspect/decisions";
import { caseMoment, describeMoment, recordingMoment } from "../../tools/inspect/moment";
import { playRound, type PlaytestCase } from "../../tools/playtest/playRound";
import type { Recording } from "../../tools/playtest/recording";
import { blobPanel, cpu, duel } from "../support/inspect";

test("each decision tells what followed until the seat's next one", () => {
  const test = duel(blobPanel, cpu(2), cpu(1));
  const { records, frames, checksum } = decisionsOf(test, 6);
  const played = playRound(test, 6);
  // Level 2 swaps and holds here, and inspecting that changes nothing.
  expect(played.seats[0]!.swaps).toBeGreaterThan(0);
  expect(played.seats[0]!.holds).toBeGreaterThan(0);
  expect(checksum).toBe(played.checksum);
  for (const seat of [1, 2]) {
    const own = records.filter((record) => record.seat === seat);
    own.forEach(({ frame, followed }, i) => {
      expect(followed.untilFrame).toBe(own[i + 1]?.frame ?? frames);
      for (const clear of followed.clears) {
        expect(clear.frame).toBeGreaterThanOrEqual(frame);
        expect(clear.frame).toBeLessThan(followed.untilFrame);
      }
      expect(followed.chainLinks).toBe(Math.max(0, ...followed.clears.map(({ chain }) => chain as number)));
    });
    // The playtest counts the same events over the whole round.
    const counters = played.seats[seat - 1]!;
    expect(own.reduce((sum, { followed }) => sum + followed.garbageSent, 0)).toBe(counters["garbage sent"]);
    expect(Math.max(...own.map(({ followed }) => followed.chainLinks!))).toBe(counters["longest chain"]);
  }
});

test("a decision has its case, seed, seat, game, level and at most the six options a CPU picks from", () => {
  const { records } = decisionsOf(duel(blobPanel, cpu(2), cpu(1)), 6);
  expect(records[0]).toMatchObject({ case: "duel", seed: 6, frame: 0, seat: 1, game: "fusion blob+panel", level: 2 });
  for (const { options, optionCount, chosen } of records) {
    expect(options.length).toBe(Math.min(6, optionCount));
    if (chosen !== null) expect(options[chosen]).toBeDefined();
  }
  const swaps = records.filter(({ options }) => options[0]?.plan.kind === "swap");
  expect(swaps.length).toBeGreaterThan(0);
  for (const { placements } of swaps) expect(placements!.withoutHold!.considered).toBe(true);
});

test("a decision that ends before the CPU has chosen is still there, with nothing chosen", () => {
  // The best level searches for several frames, so these rounds stop meanwhile.
  const unfinished = [1, 2, 3].map((frames) => decisionsOf(duel(blobPanel, cpu(5), cpu(5)), 1, frames).records).flat().filter(({ chosen }) => chosen === null);
  expect(unfinished.length).toBeGreaterThan(0);
  for (const { options, mistake, placements } of unfinished) {
    expect({ options, mistake }).toEqual({ options: [], mistake: false });
    expect(placements!.withoutHold!.score).not.toBeNull();
  }
});

test("garbage from nobody lands as in the playtest", () => {
  const pressed: PlaytestCase = {
    ...duel({ gameMode: "tetra", rulePreset: "modern" }, cpu(1)), pressure: { everyFrames: 300, units: 12, growth: 6 },
  };
  const played = playRound(pressed, 1);
  expect(played.seats[0]!["garbage landed"]).toBeGreaterThan(0);
  expect(decisionsOf(pressed, 1).checksum).toBe(played.checksum);
});

test("a frame after the end of the round gives the last frame instead", () => {
  const test = duel(blobPanel, { kind: "random" }, { kind: "random" });
  const { frames, winners } = playRound(test, 3);
  expect(caseMoment(test, 3, frames)).toEqual({ ended: true, lastFrame: frames - 1, winners: winners.map((seat) => seat + 1) });
  expect(caseMoment(test, 3, frames - 1).ended).toBe(false);
});

test("players without decisions say so", () => {
  const board: BoardSetup = { gameMode: "tetra", rulePreset: "modern" };
  const moment = caseMoment(duel(board, { kind: "random" }, { kind: "scripted", mistakes: 3, thinkFrames: 12 }), 3, 100);
  expect(moment.ended).toBe(false);
  const text = describeMoment(moment as Extract<typeof moment, { ended: false }>);
  expect(text.match(/no decisions: only CPUs have them/g)).toHaveLength(2);
});

test("a simulated link is refused", () => {
  const linked: PlaytestCase = { ...duel(blobPanel, cpu(4), cpu(4)), link: { delay: 1, jitter: 1 } };
  expect(() => decisionsOf(linked, 1)).toThrow(/simulated link/);
  expect(() => caseMoment(linked, 1, 10)).toThrow(/simulated link/);
  const recording = { setup: linked.match, seed: 1, buttons: [], garbage: [], link: linked.link };
  expect(() => recordingMoment(recording, 0)).toThrow(/simulated link/);
});

test("a recording shows its boards, without CPU decisions", () => {
  const test = duel(blobPanel, cpu(2), cpu(1));
  const { problem } = playRound(test, 5, { frameLimit: 1000 });
  const recording = JSON.parse(JSON.stringify(problem!.recording)) as Recording;
  const [recorded, live] = [recordingMoment(recording, 700), caseMoment(test, 5, 700)];
  if (recorded.ended || live.ended) throw new Error("ended early");
  expect(recorded.saved).toEqual(live.saved);
  expect(describeMoment(recorded)).toContain("CPU decisions aren't available: a recording doesn't say which seats were CPUs, or their levels");
  expect(recordingMoment(recording, 1000).ended).toBe(false);
  expect(recordingMoment(recording, 1001)).toEqual({ ended: true, lastFrame: 1000, winners: null });
});

test("a whole match is refused, because its later rounds have seeds and players of their own", () => {
  const match: PlaytestCase = { ...duel(blobPanel, cpu(4), cpu(4)), scoring: DEFAULT_SCORING };
  expect(() => decisionsOf(match, 1)).toThrow(/whole match/);
  expect(() => caseMoment(match, 1, 10)).toThrow(/whole match/);
  const recording = { setup: match.match, seed: 1, buttons: [], garbage: [], test: match };
  expect(() => recordingMoment(recording, 0)).toThrow(/online match/);
});
