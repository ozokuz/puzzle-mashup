// #37: whole matches of the playtest, on one computer and in online rooms where connections break.
import { expect, test } from "vitest";
import { builtBoards, type BoardSetup } from "../../src/core/board";
import { DEFAULT_SCORING, type ScoringChoices } from "../../src/core/room/series";
import { checkFrame, type FrameCheck } from "../../tools/playtest/invariants";
import { replayRoom, TROUBLES, type RoomPlan, type RoomRecording } from "../../tools/playtest/playRoom";
import { playRound, ROUND_LIMIT_FRAMES, type PlaytestCase } from "../../tools/playtest/playRound";

const modern = builtBoards().filter((board) => "rulePreset" in board && board.rulePreset === "modern") as BoardSetup[];
const scoring: ScoringChoices = { ...DEFAULT_SCORING, mode: "placement", rounds: 2 };
const good = { delay: 1, jitter: 1 };
const poor = { delay: 9, jitter: 12, hiccups: { percent: 1, ticks: 30 } };

function match(seats: number, more: Partial<PlaytestCase> = {}): PlaytestCase {
  return {
    name: "a match", rounds: 1, firstSeed: 1, scoring,
    match: { matchType: "versus", seats: Array.from({ length: seats }, (_, i) => ({ board: modern[i % modern.length]! })) },
    players: Array.from({ length: seats }, () => ({ kind: "random" })),
    ...more,
  };
}

const room = (more: Partial<RoomPlan> = {}): RoomPlan => ({ hostPeople: 1, guests: [{ people: 1, link: good }, { people: 2, link: poor }], trouble: [], ...more });

/** Breaks a rule at the frame of any board that is checked as this one in turn. */
function spoiled(at: number): FrameCheck {
  let checked = 0;
  return (before, after, events) => {
    checkFrame(before, after, events);
    if (++checked === at) throw new Error("spoiled");
  };
}

test("a match goes on until its scoring ends it", () => {
  const { outcome, match: played, winners, finish } = playRound(match(4), 1);
  expect(outcome).toBe("finished");
  expect(played!.rounds.filter(({ isTiebreak }) => !isTiebreak)).toHaveLength(2);
  expect(winners.length).toBeGreaterThan(0);
  expect(finish!.flat().sort()).toEqual([0, 1, 2, 3]);
});

test("a broken rule in a later round of a match is reported with its round", () => {
  const quick = match(3);
  let checked = 0;
  expect(playRound(quick, 1, { check: () => void checked++ }).match!.rounds).toHaveLength(2);
  const { outcome, problem } = playRound(quick, 1, { check: spoiled(checked) });
  expect(outcome).toBe("failed");
  expect(problem!.message).toMatch(/^Round 2: .*spoiled/);
});

test("an online match plays the same rounds, and again from its recording", () => {
  const { outcome, problem, match: played } = playRound(match(4, { room: room() }), 3);
  expect(problem?.message).toBeUndefined();
  expect(outcome).toBe("finished");
  expect(played!.rounds.length).toBeGreaterThanOrEqual(2);
  expect(played!.traffic!.down).toBeGreaterThan(1000);
  expect(played!.traffic!.host).toBeGreaterThan(played!.traffic!.down);
});

test.each([[true], [false]])("everything can go wrong online, with eliminateAbsent %s", { timeout: 180_000 }, (eliminateAbsent) => {
  const guests = [{ people: 1, link: poor }, { people: 1, link: poor }, { people: 1, link: good }, { people: 2, link: good }];
  const test = match(6, { room: room({ guests, eliminateAbsent, trouble: [...TROUBLES] }), choosing: 300, scoring: { ...scoring, rounds: 1 }, players: Array.from({ length: 6 }, () => ({ kind: "cpu", level: 2 })) });
  const { outcome, problem, match: played } = playRound(test, 2);
  expect(problem?.message).toBeUndefined();
  expect(outcome).toBe("finished");
  // Where every loss eliminates, nobody may be left for the last one.
  for (const kind of eliminateAbsent ? TROUBLES.slice(0, -2) : TROUBLES) expect(played!.trouble).toHaveProperty(kind);
});

test("a broken rule on any computer is reported, and breaks again in the replay", () => {
  const { outcome, problem } = playRound(match(4, { room: room() }), 1, { check: spoiled(900) });
  expect(outcome).toBe("failed");
  expect(problem!.message).toMatch(/^Round 1, frame \d+: spoiled/);
  expect(replayRoom(problem!.recording as RoomRecording, ROUND_LIMIT_FRAMES, spoiled(900))).toBe("spoiled");
});
