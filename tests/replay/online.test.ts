// #91: what the host records of an online round plays again on one computer, however late anything arrived.
import { describe, expect, test } from "vitest";
import { createStream, nextInt } from "../../src/core/random";
import { GOOD, MIXED, modern, OWNERS, POOR, setupOf, endingFrom } from "../support/severalGuests";
import { OnlinePair, OnlineTable } from "../support/online";
import { expectReplay } from "../support/replays";
import { gameSets } from "../support/swap";
import { levels, swapTable } from "../support/swapOnline";

const LINKS = [["good", GOOD], ["poor", POOR]] as const;

describe.each(LINKS)("over %s links", (_, quality) => {
  test("two players", () => {
    const online = new OnlinePair(setupOf(modern("tetra"), modern("blob")), 3, quality);
    online.finish(online.cpus(4, 4));
    expectReplay(online.rounds[0]!, online.events[0]);
    expect(online.rounds[1]!.recording).toBeNull();
    if (quality === POOR) expect(online.rounds[0]!.recording!.late.length).toBeGreaterThan(0);
  });

  test("five players who change their targets", () => {
    const online = new OnlineTable(MIXED, 5, quality, OWNERS);
    const buttons = endingFrom(1500, online.cpus(4, 4, 4, 4, 4));
    const random = createStream(3);
    while (!online.rounds[0]!.winners) {
      const seat = nextInt(random, 5);
      const choice = (["even", "eliminations", "random", "payback", (seat + 2) % 5] as const)[nextInt(random, 5)]!;
      if (nextInt(random, 30) === 0) online.rounds[OWNERS[seat]!]!.chooseTarget(seat, choice);
      online.tick(buttons);
    }
    online.finish(buttons);
    expect(online.rounds[0]!.recording!.targeting.length).toBeGreaterThan(20);
    expect(online.count(0, "garbageSent")).toBeGreaterThan(10);
    expectReplay(online.rounds[0]!, online.events[0]);
  });

  test("Swap, with garbage on its way across swaps", () => {
    const online = swapTable(gameSets().at(-1)!, 7, quality);
    const buttons = endingFrom(1000, online.cpus(...levels(4)));
    online.finish(buttons);
    expect(online.count(0, "garbageSent")).toBeGreaterThan(0);
    expectReplay(online.rounds[0]!, online.events[0]);
  });
});
