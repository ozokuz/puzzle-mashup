// GDD 9.2: each computer plays its own board at once, and both agree on boards, garbage and the winner.
import { describe, expect, test } from "vitest";
import { builtBoards } from "../../src/core/board";
import { createCpu } from "../../src/core/cpu/cpuPlayer";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { DEFAULT_TUNING } from "../../src/core/tuning";
import { Button } from "../support/drive";
import { OnlinePair, type Buttons } from "../support/online";
import { DOUBLE, EMPTY_TETRA, QUAD } from "../support/versus";

const setupOf = (...boards: MatchSetup["seats"][number]["board"][]): MatchSetup => ({
  matchType: "versus", seats: boards.map((board) => ({ board })),
});
const nothing: Buttons = () => 0;
const quadAt = (at: number): Buttons => (frame) => (frame === at ? Button.RotateCw : frame === at + 1 ? Button.HardDrop : 0);
const dropAt = (at: number): Buttons => (frame) => (frame === at ? Button.HardDrop : 0);
const tetra = { gameMode: "tetra", rulePreset: "modern" } as const;
const blob = { gameMode: "blob", rulePreset: "modern" } as const;

test("without delay, an online round is the same as an offline one", () => {
  const setup = setupOf(tetra, blob);
  const match = createMatch(setup, 11);
  const cpus = [tetra, blob].map((board, seat) => createCpu(board, 3, 11, seat));
  while (match.phase === "playing") match.step(cpus.map((cpu, seat) => cpu.buttons(match.view(seat))));

  const online = new OnlinePair(setup, 11, { delay: 0, jitter: 0 });
  online.finish(online.cpus(3, 3));
  const winners = [...match.winners];
  expect(online.rounds.map((round) => round.winners)).toEqual([winners, winners]);
  expect(online.boards()).toEqual([[match.checksum(0), match.checksum(1)], [match.checksum(0), match.checksum(1)]]);
});

/** Rounds between equal Capsule CPUs take 8 minutes otherwise. More garbage crosses the link in less time. */
const HEAVY = { ...DEFAULT_TUNING, multiplierPercent: 300 };

describe("CPUs over a slow and uneven link", () => {
  const boards = builtBoards().filter((board) => board.rulePreset === "modern");
  const pairs = boards.flatMap((a) => boards.flatMap((b) => [1, 2].map((seed) => ({ a, b, seed }))));
  test.each(pairs)("$a.gameMode against $b.gameMode, seed $seed", ({ a, b, seed }) => {
    const online = new OnlinePair({ ...setupOf(a, b), tuning: HEAVY }, seed, { delay: 5, jitter: 6 });
    online.finish(online.cpus(3, 3));
    const [host, guest] = online.rounds;
    expect(host.winners).toEqual(guest.winners);
    expect(online.boards()[0]).toEqual(online.boards()[1]);
    expect([...host.desyncs, ...guest.desyncs]).toEqual([]);
    for (const type of ["garbageSent", "garbageLanded", "garbageCancelled", "toppedOut"] as const) {
      expect(online.count(0, type), `${type}, seed ${seed}`).toBe(online.count(1, type));
    }
    expect(online.count(0, "garbageLanded")).toBeGreaterThan(0);
  });
});

test("the own board never waits for the network, however late the other one is", () => {
  const online = new OnlinePair(setupOf(EMPTY_TETRA, EMPTY_TETRA), 1, { delay: 40, jitter: 0 });
  for (let i = 1; i <= 40; i++) {
    online.tick([nothing, nothing], [1]);
    expect(online.rounds[1].ownFrame).toBe(i);
  }
});

test("garbage for a receiver who has played on arrives later and rewinds nothing", () => {
  const online = new OnlinePair(setupOf(QUAD, EMPTY_TETRA), 1, { delay: 50, jitter: 0 });
  let arrivedAt = -1;
  for (let i = 0; i < 200 && arrivedAt < 0; i++) {
    online.tick([quadAt(3), nothing]);
    if (online.rounds[1].view(1).waitingGarbage > 0) arrivedAt = online.rounds[1].ownFrame - 1;
  }
  // Frame 4's attack reaches the host's judge once the guest's frame 4 has, and then has to travel back.
  expect(arrivedAt).toBeGreaterThan(100);
  expect(online.rounds[1].view(1).waitingGarbage).toBe(24);
  online.drain();
  const taken = online.sent[1].filter((message) => message.type === "inputs").filter((message) => message.garbage[0]! > 0);
  expect(taken.map((message) => message.from)).toEqual([arrivedAt]);
});

test("attacks sent on the same frame cancel out, though the computers play it at different times", () => {
  const play = (guest: Buttons) => {
    const online = new OnlinePair(setupOf(QUAD, QUAD), 1, { delay: 12, jitter: 5 });
    for (let i = 0; i < 150; i++) online.tick([quadAt(10), guest]);
    return online.sent[0].filter((message) => message.type === "garbage").map(({ seat, units }) => ({ seat, units }));
  };
  expect(play(quadAt(10))).toEqual([]);
  expect(play(quadAt(11))).toEqual([{ seat: 1, units: 24 }, { seat: 0, units: 24 }]);
});

test("a smaller answer on the same frame weakens the attack", () => {
  const online = new OnlinePair(setupOf(QUAD, DOUBLE), 1, { delay: 9, jitter: 0 });
  for (let i = 0; i < 100; i++) online.tick([quadAt(10), dropAt(11)]);
  expect(online.sent[0].filter((message) => message.type === "garbage")).toMatchObject([{ seat: 1, units: 18 }]);
});

test("topping out on the same frame is a true draw on both computers", () => {
  const online = new OnlinePair(setupOf(tetra, tetra), 4, { delay: 8, jitter: 3 });
  online.finish([nothing, nothing]);
  expect(online.rounds.map((round) => round.winners)).toEqual([[0, 1], [0, 1]]);
});

test.each([0, 1] as const)("one frame longer wins, even if the host hears of seat %i's top-out late", (first) => {
  const early: Buttons = (frame) => (frame % 2 === 0 ? Button.HardDrop : 0);
  const late: Buttons = (frame) => (frame % 2 === 1 ? Button.HardDrop : 0);
  const online = new OnlinePair(setupOf(tetra, tetra), 4, { delay: 20, jitter: 10 });
  online.finish(first === 0 ? [early, late] : [late, early]);
  expect(online.rounds.map((round) => round.winners)).toEqual([[1 - first], [1 - first]]);
  expect(online.boards()[0]).toEqual(online.boards()[1]);
});

test("a paused round freezes both boards, and both computers know at which frames", () => {
  const online = new OnlinePair(setupOf(tetra, blob), 3, { delay: 10, jitter: 4 });
  const cpus = online.cpus(3, 3);
  for (let i = 0; i < 300; i++) online.tick(cpus);
  online.rounds[0].paused = true;
  for (let i = 0; i < 10; i++) online.tick(cpus);
  online.rounds[1].paused = true;
  online.drain(cpus);
  const frozen = () => online.rounds.map((round) => [round.framesPlayed(0), round.framesPlayed(1)]);
  const at = frozen();
  expect(at[0]).toEqual(at[1]);
  expect(online.boards()[0]).toEqual(online.boards()[1]);
  online.drain(cpus);
  expect(frozen()).toEqual(at);
  for (const round of online.rounds) round.paused = false;
  online.finish(cpus);
  expect(online.boards()[0]).toEqual(online.boards()[1]);
});

test("a computer that fell behind is caught up with, and one that hears nothing for 5 seconds waits", () => {
  const online = new OnlinePair(setupOf(EMPTY_TETRA, EMPTY_TETRA), 1, { delay: 3, jitter: 0 });
  for (let i = 0; i < 40; i++) online.tick([nothing, nothing], [0]);
  expect(online.rounds[0].ownFrame - online.rounds[1].ownFrame).toBeGreaterThan(20);
  for (let i = 0; i < 700; i++) online.tick([nothing, nothing]);
  expect(Math.abs(online.rounds[0].ownFrame - online.rounds[1].ownFrame)).toBeLessThanOrEqual(4);
  for (let i = 0; i < 2000 && !online.rounds[0].isWaiting; i++) online.tick([nothing, nothing], [0]);
  expect(online.rounds[0].isWaiting).toBe(true);
  expect(online.rounds[0].ownFrame - online.rounds[0].framesPlayed(1)).toBe(300);
});

test("a round refuses inputs for the wrong seat, out of order, or taking garbage that wasn't sent", () => {
  const online = new OnlinePair(setupOf(tetra, tetra), 1, { delay: 1, jitter: 0 });
  const [host, guest] = online.rounds;
  const inputs = { type: "inputs", round: 1, seat: 1, from: 0, buttons: [0], garbage: [0], lead: 0 } as const;
  const receive = (changes: object) => host.receive({ ...inputs, buttons: [0], garbage: [0], ...changes });
  expect(receive({ seat: 0 })).toBe(false);
  expect(receive({ from: 1 })).toBe(false);
  expect(receive({ garbage: [1] })).toBe(false);
  expect(receive({ garbage: [0, 0] })).toBe(false);
  expect(host.receive({ type: "roundOver", round: 1, winners: [1] })).toBe(false);
  expect(host.receive({ type: "garbage", round: 1, seat: 0, units: 6, frame: 1, readyFrame: 1 })).toBe(false);
  expect(receive({})).toBe(true);
  expect(guest.receive({ type: "garbage", round: 1, seat: 5, units: 6, frame: 1, readyFrame: 1 })).toBe(false);
});

test("a board that differs shows in its next checksum", () => {
  const online = new OnlinePair(setupOf(tetra, tetra), 1, { delay: 2, jitter: 0 });
  for (let i = 0; i < 59; i++) online.tick([nothing, nothing]);
  online.drain();
  const [host] = online.rounds;
  const at = host.framesPlayed(1);
  expect(host.receive({ type: "checksum", round: 1, seat: 1, frame: at, value: 12345 })).toBe(true);
  expect(host.desyncs).toEqual([{ seat: 1, frame: at }]);
});
