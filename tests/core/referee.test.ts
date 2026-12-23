// GDD 9.2 and #3: each computer runs its own seat, and one referee orders garbage and eliminations.
import { expect, test } from "vitest";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { seedsForSeat } from "../../src/core/random";
import { createReferee, judgeFrame } from "../../src/core/referee";
import { createSeat, seatRules, stepSeat } from "../../src/core/seat";
import { Button } from "../support/drive";
import { EMPTY_TETRA, QUAD } from "../support/versus";

const setup: MatchSetup = { matchType: "versus", seats: [{ board: QUAD }, { board: EMPTY_TETRA }] };

test("seats played apart with a referee and no delay give the same boards as a match", () => {
  const seats = setup.seats.map(({ board }, i) => createSeat(board, seedsForSeat(5, 0, i)));
  const rules = seats.map((_, i) => seatRules(setup, i));
  const referee = createReferee(setup);
  const match = createMatch(setup, 5);
  let landed = 0;
  for (let frame = 0; frame < 400 && match.phase === "playing"; frame++) {
    const buttons = [frame === 0 ? Button.RotateCw : frame === 1 ? Button.HardDrop : 0, frame % 40 === 39 ? Button.HardDrop : 0];
    match.step(buttons);
    const reports = seats.map((seat, i) =>
      stepSeat(seat, rules[i]!, frame, buttons[i]!, (event) => void (event.type === "garbageLanded" && landed++)),
    );
    for (const { seat, units, frame: from, readyFrame } of judgeFrame(referee, setup, frame, reports).deliveries) {
      seats[seat]!.scheduled.push({ units, frame: from, readyFrame: readyFrame! });
    }
  }
  expect(landed).toBeGreaterThan(0);
  expect(match.save().state.round.seats).toEqual(seats);
});

test("garbage for a receiver who is ahead is stamped for a frame they haven't played", () => {
  const judge = (next: number) =>
    judgeFrame(createReferee(setup), setup, 100, [{ attacks: [6], toppedOut: false }, { attacks: [], toppedOut: false }], () => next).deliveries;
  expect(judge(101)).toEqual([{ seat: 1, units: 6, frame: 101, readyFrame: 120 }]);
  expect(judge(110)).toEqual([{ seat: 1, units: 6, frame: 110, readyFrame: 120 }]);
  expect(judge(150)).toEqual([{ seat: 1, units: 6, frame: 150, readyFrame: 150 }]);
});

test("garbage disappears with its receiver, and stays when only its sender is out", () => {
  const judge = (...out: boolean[]) =>
    judgeFrame(createReferee(setup), setup, 0, [{ attacks: [6], toppedOut: out[0]! }, { attacks: [], toppedOut: out[1]! }]);
  expect(judge(true, false)).toMatchObject({ deliveries: [{ seat: 1, units: 6 }], winners: [1] });
  expect(judge(false, true)).toMatchObject({ deliveries: [], winners: [0] });
  expect(judge(true, true).winners).toEqual([0, 1]);
});

test("an attack made of several parts arrives as separate pieces", () => {
  const judge = (answer: number[]) =>
    judgeFrame(createReferee(setup), setup, 0, [{ attacks: [3, 4], toppedOut: false }, { attacks: answer, toppedOut: false }]).deliveries;
  expect(judge([])).toMatchObject([{ units: 3 }, { units: 4 }]);
  expect(judge([5])).toMatchObject([{ units: 2 }]);
});
