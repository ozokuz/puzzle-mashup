// GDD 5.1, 5.2, 9.1 and 9.2: copies of boards that get damaged.
import { describe, expect, test } from "vitest";
import { createMatch } from "../../../src/core/match";
import { Button } from "../../support/drive";
import { OnlineTable, type Buttons } from "../../support/online";
import { endingFrom, GOOD, MIXED, modern, nothing, OWNERS, POOR, setupOf } from "../../support/severalGuests";
import { EMPTY_TETRA } from "../../support/versus";

describe.each([["good", GOOD], ["poor", POOR]] as const)("over %s links", (_name, quality) => {
  test("a damaged copy of any board on any computer is repaired, and the round ends alike for all", () => {
    for (let computer = 0; computer <= 4; computer++) {
      const seat = (computer * 2 + 1) % 5;
      const online = new OnlineTable(MIXED, 30 + computer, quality, OWNERS, 1);
      const cpus = endingFrom(900, online.cpus(3, 3, 3, 3, 3));
      for (let i = 0; i < 400; i++) online.tick(cpus);
      online.corrupt(computer, seat);
      online.finish(cpus);
      expect(online.repaired(), `computer ${computer}, seat ${seat}`).toContain(seat);
      expect(online.desyncs().every((desync) => desync.seat === seat)).toBe(true);
      for (const boards of online.boards()) expect(boards).toEqual(online.boards()[0]);
      for (const round of online.rounds) expect(round.result).toEqual(online.rounds[0]!.result);
    }
  });
});

test("a damaged copy is replaced by what the board should be, also long into a round", () => {
  const setup = setupOf(EMPTY_TETRA, modern("panel"), modern("blob"));
  const script = (seat: number): Buttons => (frame) => (frame % 90 === 40 + seat && frame < 300 ? Button.HardDrop : frame % 37 < 3 ? Button.Left : 0);
  const buttons = [script(0), script(1), script(2)];
  const match = createMatch(setup, 5);
  for (const computer of [0, 1, 2]) {
    const online = new OnlineTable(setup, 5, POOR, [0, 1, 2]);
    const run = (ticks: number) => {
      for (let i = 0; i < ticks; i++) online.tick(buttons);
    };
    run(700);
    for (const seat of [0, 1, 2]) {
      online.corrupt(computer, seat);
      run(260);
    }
    for (const round of online.rounds) round.paused = true;
    run(120);
    expect(online.count(0, "garbageSent"), "nobody attacks, so an offline match tells what is right").toBe(0);
    const at = online.owners.map((_, seat) => online.rounds[0]!.framesPlayed(seat));
    const should = at.map((frame, seat) => {
      const alone = createMatch(setup, 5);
      while (alone.roundFrame < frame) alone.step(buttons.map((held) => held(alone.roundFrame)));
      return alone.checksum(seat);
    });
    for (const boards of online.boards()) expect(boards, `computer ${computer}`).toEqual(should);
  }
  expect(match.phase).toBe("playing");
});

test("a damaged copy that believes its board is out doesn't stop the round", () => {
  for (const computer of [0, 1, 2]) {
    const online = new OnlineTable(setupOf(EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA), 1, POOR, [0, 1, 2]);
    for (let i = 0; i < 100; i++) online.tick([nothing, nothing, nothing]);
    online.rounds[computer === 0 ? 1 : computer]!["seats"][computer]!.toppedOutFrame = 90;
    for (let i = 0; i < 400; i++) online.tick([nothing, nothing, nothing]);
    expect(online.repaired()).toContain(computer);
    for (const round of online.rounds) {
      expect(round.view(computer).alive).toBe(true);
      expect(round.framesPlayed(computer)).toBeGreaterThan(400);
    }
  }
});

test("a guest isn't put out for asking about a board that the host has already begun to repair", () => {
  // Both boards of a guest are damaged, and the host repairs one after the other. Meanwhile the second one falls, so from then on the guest compares it too.
  let crossed = 0;
  for (let start = 210; start < 222; start += 2) {
    const online = new OnlineTable(setupOf(EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA), 1, GOOD, [0, 1, 1, 2]);
    const buttons = [nothing, nothing, (frame: number) => (frame >= start && frame % 2 === 0 ? Button.HardDrop : 0), nothing];
    for (let i = 0; i < 190; i++) online.tick(buttons);
    online.corrupt(1, 1);
    online.corrupt(1, 2);
    // The table throws if the host refuses a message.
    for (let i = 0; i < 300; i++) online.tick(buttons);
    const isAskedFor = online.sent[1]!.some((message) => message.type === "outOfStep" && message.seat === 2);
    if (isAskedFor && online.rounds[0]!.desyncs.some(({ seat }) => seat === 2)) crossed++;
    for (const round of online.rounds) round.paused = true;
    online.drain(buttons);
    for (const boards of online.boards()) expect(boards, `from frame ${start}`).toEqual(online.boards()[0]);
  }
  expect(crossed, "it came to that").toBeGreaterThan(0);
});
