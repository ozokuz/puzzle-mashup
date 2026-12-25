// #91: a round recorded from its inputs plays again exactly as it was.
import { describe, expect, test } from "vitest";
import { ALL_BUTTONS } from "../../src/core/buttons";
import { createMatch, type Match, type MatchSetup } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";
import { readRecording, RoundRecorder, type RoundRecording } from "../../src/core/replay/recording";
import { ReplayRound } from "../../src/core/replay/replayRound";
import { readRuns, RunWriter } from "../../src/core/replay/runs";
import type { OrderedElimination } from "../../src/core/seat";
import type { TargetingInput } from "../../src/core/targeting";
import { modern, setupOf } from "../support/severalGuests";

describe("button runs", () => {
  test("a held button takes a few letters, however long it is held", () => {
    const runs = new RunWriter();
    for (let i = 0; i < 100_000; i++) runs.add(3);
    for (let i = 0; i < 5; i++) runs.add(ALL_BUTTONS);
    runs.add(0);
    const text = runs.text();
    expect(text.length).toBeLessThan(12);
    const read = readRuns(text)!;
    expect([0, 1, 99_999, 100_000, 100_004, 100_005, 100_006].map((frame) => read.at(frame))).toEqual([3, 3, 3, ALL_BUTTONS, ALL_BUTTONS, 0, 0]);
  });

  test("every mask comes back on its own frame, and a shorter text has only the first frames", () => {
    const random = createStream(5);
    const masks = Array.from({ length: 3000 }, () => (nextInt(random, 3) > 0 ? 9 : nextInt(random, ALL_BUTTONS + 1)));
    const runs = new RunWriter();
    masks.forEach((mask) => runs.add(mask));
    expect(masks.map((_, frame) => readRuns(runs.text())!.at(frame))).toEqual(masks);
    const part = readRuns(runs.text(1234))!;
    expect(part.frames).toBe(1234);
    expect(masks.slice(0, 1234).map((_, frame) => part.at(frame))).toEqual(masks.slice(0, 1234));
  });

  test.each(["!", "1", "z", "zzzzzzzzzzz1", "00", "10 10", "~~", "1é"])("%j isn't a text of runs", (text) => expect(readRuns(text)).toBeNull());
});

/** A round of random buttons and choices, with somebody falling by order. Every frame's checksum is kept. */
function recorded(setup: MatchSetup, seed: number, order?: OrderedElimination): { recording: RoundRecording; checksums: number[]; match: Match } {
  const match = createMatch(setup, seed);
  const recorder = new RoundRecorder(setup, seed);
  const random = createStream(seed);
  const seats = setup.seats.length;
  const held = setup.seats.map(() => 0);
  const checksums = [match.checksum()];
  while (match.phase === "playing") {
    held.forEach((_, seat) => nextInt(random, 8) === 0 && (held[seat] = nextInt(random, ALL_BUTTONS + 1) & nextInt(random, ALL_BUTTONS + 1)));
    const frame = match.roundFrame;
    const targeting: TargetingInput[] = [];
    if (seats > 2 && nextInt(random, 40) === 0) {
      const seat = nextInt(random, seats);
      targeting.push({ seat, frame, choice: (["even", "eliminations", "random", "payback", (seat + 1) % seats] as const)[nextInt(random, 5)]! });
    }
    const orders = order?.frame === frame ? [order] : [];
    held.forEach((mask, seat) => recorder.play(seat, mask));
    targeting.forEach((input) => recorder.target(input));
    orders.forEach((input) => recorder.eliminate(input));
    match.step(held, [], targeting, orders);
    checksums.push(match.checksum());
  }
  return { recording: recorder.finish(match.roundFrame), checksums, match };
}

const swap: MatchSetup = {
  matchType: "swap", swapFrames: 200,
  seats: [["tetra", "blob"], ["panel", "capsule", "tetra"]].map(([board, ...others]) => ({ board: modern(board as "tetra"), otherBoards: others.map((game) => modern(game as "blob")) })),
};
const SETUPS: [string, MatchSetup][] = [
  ["alone", { matchType: "versus", seats: [{ board: modern("tetra"), handling: { arr: 0, das: 65, dcd: 13, sdf: "instant", guardHardDrop: true, cancelDas: true, preferSoftDrop: false } }] }],
  ["two games", setupOf(modern("blob"), modern("panel"))],
  ["four players", setupOf(modern("tetra"), modern("blob"), modern("capsule"), modern("panel"))],
  ["Swap", swap],
  ["Fusion", { matchType: "fusion", seats: [{ board: { gameMode: "fusion", games: ["tetra", "blob"] } }, { board: { gameMode: "fusion", games: ["capsule", "panel"] } }] }],
];

describe.each(SETUPS)("%s", (_, setup) => {
  test("every frame has the same checksum after a trip through JSON", () => {
    for (const seed of [1, 2, 3]) {
      const { recording, checksums, match } = recorded(setup, seed);
      const read = readRecording(JSON.parse(JSON.stringify(recording)));
      expect(read).toEqual(recording);
      const round = new ReplayRound(read!);
      expect(round.length).toBe(checksums.length - 1);
      const again = [round.match.checksum()];
      while (!round.isOver) {
        round.step();
        again.push(round.match.checksum());
      }
      expect(again).toEqual(checksums);
      expect(round.match.winners).toEqual(match.winners);
    }
  });

  test("moving to any frame, back or ahead, gives the board of that frame", () => {
    const { recording, checksums } = recorded(setup, 4);
    const round = new ReplayRound(recording, 40, 6);
    const random = createStream(8);
    for (let i = 0; i < 40; i++) {
      const frame = i === 0 ? recording.frames : nextInt(random, recording.frames + 1);
      let calls = 0;
      while (!round.seek(frame, 50)) expect(++calls).toBeLessThan(5000);
      expect(round.frame).toBe(frame);
      expect(round.match.checksum()).toBe(checksums[frame]);
      if (i % 3 === 0) round.explore(100);
      for (let n = 0; n < 5 && !round.isOver; n++) round.step();
      expect(round.match.checksum()).toBe(checksums[round.frame]);
    }
  });
});

test("somebody who fell by order falls again on that frame", () => {
  const setup = setupOf(modern("tetra"), modern("blob"), modern("tetra"));
  const { recording, checksums, match } = recorded(setup, 2, { seat: 1, frame: 90 });
  expect(match.eliminations[0]).toEqual({ frame: 90, seats: [1] });
  const round = new ReplayRound(recording);
  while (!round.isOver) round.step();
  expect(round.match.checksum()).toBe(checksums.at(-1));
});
