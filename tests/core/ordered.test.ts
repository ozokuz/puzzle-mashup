// GDD 5.3 and 5.4: players who are eliminated by order, because they were kicked, lost or left.
import { describe, expect, test } from "vitest";
import { createMatch, restoreMatch, type MatchSetup } from "../../src/core/match";
import { finishingGroups } from "../../src/core/referee";
import { Button } from "../support/drive";
import { playRandomly, replay } from "../support/randomPlay";
import { panelSetup } from "../support/panel";
import { EMPTY_TETRA, QUAD, start } from "../support/versus";

const setup = (...boards: MatchSetup["seats"][number]["board"][]): MatchSetup => ({ matchType: "versus", seats: boards.map((board) => ({ board })) });
const FOUR = setup(QUAD, EMPTY_TETRA, start("capsule", [], "RBYR"), panelSetup(["RRRGGG", "BBBYYY"]));

test("a player falls on the stamped frame without playing it, and everyone sees it", () => {
  const match = createMatch(FOUR, 1);
  for (let i = 0; i < 10; i++) match.step([]);
  const board = match.save().state.round.seats[1]!.board;
  const events = match.step([], [], [], [{ seat: 1, frame: 10 }]);
  expect(events).toContainEqual({ type: "toppedOut", seat: 1 });
  expect(match.save().state.round.seats[1]).toMatchObject({ board, toppedOutFrame: 10 });
  expect(match.view(1).alive).toBe(false);
  expect(match.eliminations).toEqual([{ frame: 10, seats: [1] }]);
  expect(match.targets[1]).toBe(-1);
  for (const seat of [0, 2, 3]) expect(match.targets[seat]).not.toBe(1);
  expect(match.phase).toBe("playing");
});

test("together they share a position, and one after the other they don't", () => {
  const match = createMatch(FOUR, 1);
  match.step([], [], [], [{ seat: 0, frame: 0 }, { seat: 2, frame: 0 }]);
  match.step([], [], [], [{ seat: 3, frame: 1 }]);
  expect(match.phase).toBe("finished");
  expect(finishingGroups(match.winners, match.eliminations)).toEqual([[1], [3], [0, 2]]);
});

test("if the last ones fall together, they share the win", () => {
  const match = createMatch(setup(EMPTY_TETRA, EMPTY_TETRA), 1);
  match.step([], [], [], [{ seat: 0, frame: 0 }, { seat: 1, frame: 0 }]);
  expect(match.winners).toEqual([0, 1]);
});

test("garbage they had sent still lands", () => {
  const match = createMatch(setup(QUAD, EMPTY_TETRA, EMPTY_TETRA), 1);
  match.step([Button.RotateCw]);
  const sent = match.step([Button.HardDrop]).flatMap((event) => (event.type === "garbageSent" ? [event] : []));
  expect(sent).toHaveLength(1);
  const events = match.step([], [], [], [{ seat: 0, frame: 2 }]);
  for (let i = 0; i < 100; i++) events.push(...match.step([0, Button.HardDrop, Button.HardDrop].map((button) => (i % 2 ? button : 0))));
  expect(events).toContainEqual(expect.objectContaining({ type: "garbageLanded", seat: sent[0]!.to }));
});

test("someone who is out already stays where they are, and a wrong frame or seat is refused", () => {
  const match = createMatch(FOUR, 1);
  match.step([], [], [], [{ seat: 0, frame: 0 }]);
  expect(match.step([], [], [], [{ seat: 0, frame: 1 }])).not.toContainEqual({ type: "toppedOut", seat: 0 });
  expect(match.eliminations).toEqual([{ frame: 0, seats: [0] }]);
  expect(() => match.step([], [], [], [{ seat: 1, frame: 1 }])).toThrow(/frame/);
  expect(() => match.step([], [], [], [{ seat: 7, frame: 2 }])).toThrow(/seat/);
});

describe("replays", () => {
  test("have ordered eliminations, also after a save", () => {
    const { recording } = playRandomly(FOUR, 5, 400);
    recording.eliminations = [{ seat: 2, frame: 90 }, { seat: 1, frame: 200 }];
    const played = replay(recording);
    expect(played.eliminations.slice(0, 2)).toEqual([{ frame: 90, seats: [2] }, { frame: 200, seats: [1] }]);
    expect(replay(recording, (match) => (match.roundFrame % 50 === 0 ? restoreMatch(match.save()) : match)).checksum()).toBe(played.checksum());
    expect(replay({ ...recording, eliminations: [] }).checksum()).not.toBe(played.checksum());
  });
});
