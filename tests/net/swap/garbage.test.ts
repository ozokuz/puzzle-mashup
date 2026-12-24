// GDD 4.2 and 9.2: what every computer has to hear about garbage in Swap, and boards that get damaged while it waits.
import { describe, expect, test } from "vitest";
import { createSeatCpu } from "../../../src/core/cpu/cpuPlayer";
import { createMatch } from "../../../src/core/match";
import { MAX_MESSAGE_LENGTH, readHostMessage, writeMessage } from "../../../src/net/protocol";
import { Button } from "../../support/drive";
import { OnlineTable, type Buttons } from "../../support/online";
import { endingFrom, expectAgreement, GOOD, nothing, POOR, quadAt } from "../../support/severalGuests";
import { game, gameSets, swapSetup } from "../../support/swap";
import { crossedAt, levels, swapTable } from "../../support/swapOnline";
import { EMPTY_TETRA, QUAD } from "../../support/versus";

const ALL = gameSets().find((games) => games.length === 4)!;

test("without delay, a round on several computers is the same as one on a single computer", () => {
  const online = swapTable(ALL, 11, { delay: 0, jitter: 0 });
  const { setup } = online;
  const match = createMatch(setup, 11);
  const own = setup.seats.map((seatSetup, seat) => createSeatCpu(seatSetup, 3, 11, seat));
  const cpus = endingFrom(1500, own.map((cpu, seat) => () => cpu.buttons(match.view(seat))));
  let finish: number[][] = [];
  while (match.phase === "playing") {
    for (const event of match.step(cpus.map((held) => held(match.roundFrame)))) if (event.type === "roundOver") finish = event.finish;
  }
  online.finish(endingFrom(1500, online.cpus(...levels(3))));
  expect(online.rounds[0]!.result).toEqual(finish);
  expect(online.boards()[0]).toEqual(setup.seats.map((_, seat) => match.checksum(seat)));
  expectAgreement(online);
});

describe.each([["good", GOOD], ["poor", POOR]] as const)("an attack just before a swap, over %s links", (_name, quality) => {
  const INTERVAL = 200;
  const empty = { ...game("tetra"), start: EMPTY_TETRA.start! };
  const quad = { ...empty, start: QUAD.start! };
  const setup = swapSetup([[empty, game("capsule")], [quad, game("blob")], [empty, game("panel")]], INTERVAL);
  /** Seat 1 attacks at the end of the first turn. The others drop something in the second one, so that garbage can land. */
  const drop: Buttons = (frame) => (frame > INTERVAL + 100 && frame % 40 === 0 ? Button.HardDrop : 0);
  const buttons = [drop, quadAt(INTERVAL - 14), drop];

  function play(damage?: { computer: number; tick: number }) {
    const online = new OnlineTable(setup, 4, quality, [0, 1, 2]);
    let damaged = false;
    const crossed = new Set<number>();
    for (let tick = 0; tick < 380; tick++) {
      online.tick(buttons);
      for (const computer of online.rounds.keys()) if (crossedAt(online, computer).length > 0) crossed.add(computer);
      if (tick !== damage?.tick) continue;
      const to = online.garbage()[0]!.seat;
      const [waiting] = online.rounds[damage.computer]!["seats"][to]!.waiting;
      // As if the original strength had been lost on the way.
      waiting!.left = Math.floor(waiting!.left! / 2);
      damaged = true;
    }
    for (const round of online.rounds) round.paused = true;
    for (let tick = 0; tick < 120; tick++) online.tick([nothing, nothing, nothing]);
    expect(crossed.size, "computers that saw garbage wait through a swap").toBe(3);
    expect(damaged).toBe(damage !== undefined);
    return online;
  }

  test("lands on the next board, alike on all computers", () => {
    const online = play();
    const { seat } = online.garbage()[0]!;
    const landed = online.events[0]!.filter((event) => event.type === "garbageLanded");
    expect(landed.length).toBeGreaterThan(0);
    expect(landed.every((event) => "seat" in event && event.seat === seat)).toBe(true);
    expect(online.desyncs()).toEqual([]);
    for (const [computer, boards] of online.boards().entries()) {
      expect(boards).toEqual(online.boards()[0]);
      expect(online.events[computer]!.filter((event) => event.type === "garbageLanded")).toEqual(landed);
    }
  });

  test.each([0, 1, 2])("is repaired where computer %i has it wrong", (computer) => {
    const online = play({ computer, tick: INTERVAL + 40 });
    expect(online.repaired()).toContain(online.garbage()[0]!.seat);
    for (const boards of online.boards()) expect(boards).toEqual(online.boards()[0]);
    expect(online.boards()[0], "as if nothing had been damaged").toEqual(play().boards()[0]);
  });
});

test("a guest refuses garbage that doesn't fit the boards", () => {
  const seats = [[game("tetra"), game("blob")], [game("tetra"), game("blob"), game("panel")]];
  const online = new OnlineTable(swapSetup(seats, 600), 1, GOOD, [0, 1]);
  const message = (row: unknown[]) => readHostMessage(JSON.stringify({ type: "play", round: 1, clock: 0, heard: 0, garbage: [row] }));
  const accepts = (row: unknown[], table = online) => {
    const read = message(row);
    return read !== null && table.rounds[1]!.receive(read as never);
  };
  const plain = [1, 0, 6, 1, 1];
  expect(accepts([...plain, 0, 2, [6, 1000]])).toBe(true);
  expect(accepts([...plain, 1, 0, [6, 1250, 3, 3]])).toBe(true);
  expect(accepts(plain), "nothing about boards").toBe(false);
  expect(accepts([...plain, 2, 0, [6, 1000]]), "the sender has two boards").toBe(false);
  expect(accepts([0, 1, 6, 1, 1, 0, 2, [6, 1000]]), "the receiver has two boards").toBe(false);
  for (const rest of [[0], [0, 0], [0, 0, []], [0, 0, [6]], [0, 0, [0, 1000]], [0, 0, [6, 0]], [0, 0, [6, 1000, 0]], [0, 0, [6.5, 1000]], [-1, 0, [6, 1000]], [0, 4, [6, 1000]], [0, 0, [6, 1000], 1]]) {
    expect(message([...plain, ...rest]), JSON.stringify(rest)).toBeNull();
  }
  const versus = new OnlineTable({ matchType: "versus", seats: [{ board: game("tetra") }, { board: game("tetra") }] }, 1, GOOD, [0, 1]);
  expect(accepts([...plain, 0, 0, [6, 1000]], versus), "only Swap has several boards").toBe(false);
  expect(accepts(plain, versus)).toBe(true);
});

test("four boards of one player fit into one message, also late in a round", () => {
  const online = swapTable(ALL, 5, GOOD, 600);
  const cpus = online.cpus(...levels(5));
  let longest = 0;
  for (let tick = 0; tick < 4800 && !online.rounds[0]!.winners; tick++) {
    online.tick(cpus);
    if (tick % 200 !== 0) continue;
    for (const [seat, state] of online.rounds[0]!["seats"].entries()) {
      longest = Math.max(longest, writeMessage({ type: "state", round: 1, seat, frame: tick, state, pending: [] }).length);
    }
  }
  expect(online.rounds[0]!.frame).toBeGreaterThan(2400);
  expect(longest).toBeGreaterThan(1000);
  expect(longest).toBeLessThan(MAX_MESSAGE_LENGTH / 4);
});
