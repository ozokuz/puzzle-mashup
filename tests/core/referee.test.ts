// GDD 9.2 and #3: each computer runs its own seat, and one referee orders garbage and eliminations.
import { expect, test } from "vitest";
import { sumOf } from "../../src/core/garbage";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { refereeSeed, seedsForSeat } from "../../src/core/random";
import { createReferee, judgeFrame, type Ruling } from "../../src/core/referee";
import { UNIT } from "../../src/core/attack";
import { createSeat, scheduleGarbage, seatRules, stepSeat, type SeatReport, type SeatState } from "../../src/core/seat";
import { Button } from "../support/drive";
import { FOUR_LINES } from "../support/capsule";
import { RECORDED_TUNING } from "../support/oldDefaults";
import { panelSetup } from "../support/panel";
import { EMPTY_TETRA, QUAD, start, TWO_CHAIN } from "../support/versus";

const setup: MatchSetup = { matchType: "versus", seats: [{ board: QUAD }, { board: EMPTY_TETRA }] };

/** Only the referee knows what went out, so whoever asks the referee writes it down. */
function noteSent(seats: SeatState[], sent: Ruling["sent"]): void {
  for (const { seat, units } of sent) seats[seat]!.tally.sent += units;
}

test("five seats of different games played apart give the same boards, targets and end as a match", () => {
  const five: MatchSetup = { ...setup, tuning: RECORDED_TUNING, seats: [QUAD, TWO_CHAIN, start("capsule", FOUR_LINES, "RBYRBYRR"), panelSetup(["RRRGGG", "BBBYYY"]), EMPTY_TETRA].map((board) => ({ board })) };
  const seats = five.seats.map((own, i) => createSeat(own, seedsForSeat(5, 0, i)));
  const rules = seats.map((_, i) => seatRules(five, i));
  const referee = createReferee(five, refereeSeed(5, 0));
  const match = createMatch(five, 5);
  const senders = new Set<number>();
  let winners: readonly number[] | null = null;
  for (let frame = 0; !winners; frame++) {
    // Capsule turns first, then everyone drops now and again until the boards are full.
    const buttons = seats.map((_, i) => (frame === 0 ? [Button.RotateCw, 0, Button.RotateCcw, 0, 0][i]! : frame % 30 === 2 ? Button.HardDrop : 0));
    match.step(buttons);
    // A seat that is out has no report.
    const reports = seats.map((seat, i) => (seat.toppedOutFrame < 0 ? stepSeat(seat, rules[i]!, frame, buttons[i]!, () => {}) : undefined));
    const ruling = judgeFrame(referee, five, frame, reports);
    for (const delivery of ruling.deliveries) {
      senders.add(delivery.from!);
      scheduleGarbage(seats[delivery.seat]!, delivery);
    }
    noteSent(seats, ruling.sent);
    winners = ruling.winners;
  }
  // The others spend their attacks on what waits for them.
  expect([...senders].sort()).toEqual([2, 3]);
  expect(match.winners).toEqual(winners);
  expect(match.save().state.round).toMatchObject({ seats, referee });
});

/** A report of one attack on a Modern Tetra player, or of none. */
const report = (parts: number[] = [], toppedOut = false): SeatReport => ({
  attacks: parts.length > 0 ? [{ board: 0, amounts: { "tetra modern": parts.map((units) => units * UNIT) }, attack: { units: sumOf(parts), growth: 1000 } }] : [],
  toppedOut, stack: { rows: 0, of: 20 },
});

test("seats played apart with a referee and no delay give the same boards as a match", () => {
  const seats = setup.seats.map((own, i) => createSeat(own, seedsForSeat(5, 0, i)));
  const rules = seats.map((_, i) => seatRules(setup, i));
  const referee = createReferee(setup, 1);
  const match = createMatch(setup, 5);
  let landed = 0;
  for (let frame = 0; frame < 400 && match.phase === "playing"; frame++) {
    const buttons = [frame === 0 ? Button.RotateCw : frame === 1 ? Button.HardDrop : 0, frame % 40 === 39 ? Button.HardDrop : 0];
    match.step(buttons);
    const reports = seats.map((seat, i) =>
      stepSeat(seat, rules[i]!, frame, buttons[i]!, (event) => void (event.type === "garbageLanded" && landed++)),
    );
    const { deliveries, sent } = judgeFrame(referee, setup, frame, reports);
    for (const delivery of deliveries) scheduleGarbage(seats[delivery.seat]!, delivery);
    noteSent(seats, sent);
  }
  expect(landed).toBeGreaterThan(0);
  expect(match.save().state.round.seats).toEqual(seats);
});

test("garbage for a receiver who is ahead is stamped for a frame they haven't played", () => {
  const judge = (next: number) => judgeFrame(createReferee(setup, 1), setup, 100, [report([6]), report()], () => next).deliveries;
  expect(judge(101)).toEqual([{ seat: 1, from: 0, units: 6, frame: 101, readyFrame: 120 }]);
  expect(judge(110)).toEqual([{ seat: 1, from: 0, units: 6, frame: 110, readyFrame: 120 }]);
  expect(judge(150)).toEqual([{ seat: 1, from: 0, units: 6, frame: 150, readyFrame: 150 }]);
});

test("garbage disappears with its receiver, and stays when only its sender is out", () => {
  const judge = (...out: boolean[]) => judgeFrame(createReferee(setup, 1), setup, 0, [report([6], out[0]), report([], out[1])]);
  expect(judge(true, false)).toMatchObject({ deliveries: [{ seat: 1, units: 6 }], winners: [1], eliminated: [0] });
  expect(judge(false, true)).toMatchObject({ deliveries: [], winners: [0], eliminated: [1] });
  expect(judge(true, true)).toMatchObject({ winners: [0, 1], eliminated: [0, 1] });
});

test("an attack made of several parts arrives as separate pieces", () => {
  const judge = (answer: number[]) => judgeFrame(createReferee(setup, 1), setup, 0, [report([3, 4]), report(answer)]).deliveries;
  expect(judge([])).toMatchObject([{ units: 3 }, { units: 4 }]);
  expect(judge([5])).toMatchObject([{ units: 2 }]);
});
