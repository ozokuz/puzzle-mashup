// GDD 5.1, 5.2, 9.1 and 9.2: one round on several computers, some with more than one player and one that only watches.
import { describe, expect, test } from "vitest";
import { createCpu } from "../../../src/core/cpu/cpuPlayer";
import { createMatch } from "../../../src/core/match";
import type { TargetingChoice } from "../../../src/core/targeting";
import { OnlineTable } from "../../support/online";
import { endingFrom, expectAgreement, GOOD, MIXED, OWNERS, POOR } from "../../support/severalGuests";

test("without delay, a round on several computers is the same as one on a single computer", () => {
  const match = createMatch(MIXED, 11);
  const own = MIXED.seats.map(({ board }, seat) => createCpu(board, 3, 11, seat));
  const cpus = endingFrom(1500, own.map((cpu, seat) => () => cpu.buttons(match.view(seat))));
  let finish: number[][] = [];
  while (match.phase === "playing") {
    for (const event of match.step(cpus.map((held) => held(match.roundFrame)))) if (event.type === "roundOver") finish = event.finish;
  }
  const online = new OnlineTable(MIXED, 11, { delay: 0, jitter: 0 }, OWNERS, 1);
  online.finish(endingFrom(1500, online.cpus(3, 3, 3, 3, 3)));
  expect(online.rounds[0]!.result).toEqual(finish);
  expect(online.boards()[0]).toEqual(MIXED.seats.map((_, seat) => match.checksum(seat)));
  expectAgreement(online);
});

describe.each([["good", GOOD], ["poor", POOR], ["mixed", [GOOD, POOR]]] as const)("over %s links", (_name, quality) => {
  test.each([21, 22])("everyone agrees on boards, garbage, targets and positions, seed %i", (seed) => {
    const online = new OnlineTable(MIXED, seed, quality, OWNERS, 1);
    online.finish(endingFrom(2000, online.cpus(4, 4, 4, 4, 4)));
    expect(online.desyncs()).toEqual([]);
    expect(online.repaired()).toEqual([]);
    expect(online.count(0, "garbageLanded")).toBeGreaterThan(0);
    expectAgreement(online);
  });
});

test("random choices everywhere change nothing about how well the computers agree", () => {
  const strategies: TargetingChoice[] = ["even", "eliminations", "random", "payback", 0, 1, 2];
  const online = new OnlineTable(MIXED, 40, [GOOD, POOR], OWNERS, 1);
  const cpus = endingFrom(2000, online.cpus(4, 4, 4, 4, 4));
  for (let i = 0; !online.rounds.every((round) => round.winners); i++) {
    if (i % 50 === 0) OWNERS.forEach((owner, seat) => online.rounds[owner]!.chooseTarget(seat, strategies[(i / 50 + seat) % strategies.length]!));
    online.tick(cpus);
  }
  online.drain(cpus);
  expectAgreement(online);
});
