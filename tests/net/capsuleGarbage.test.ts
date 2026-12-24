// Capsule's garbage takes turns between pieces and garbage rows (GDD 3.3), alike on both computers.
import { describe, expect, test } from "vitest";
import type { MatchSetup } from "../../src/core/match";
import type { LinkQuality } from "../../src/net/simulatedLink";
import type { OnlineRound } from "../../src/net/onlineRound";
import { OnlinePair } from "../support/online";

const capsule = { gameMode: "capsule", rulePreset: "modern" } as const;
const blob = { gameMode: "blob", rulePreset: "modern" } as const;
const against = (board: typeof capsule | typeof blob): MatchSetup => ({ matchType: "versus", seats: [{ board }, { board: capsule }] });
const LINKS: [string, LinkQuality][] = [
  ["good", { delay: 1, jitter: 1 }],
  ["poor", { delay: 9, jitter: 12, hiccups: { percent: 1, ticks: 30 } }],
];
const PLACES = [["the host", 0], ["the guest", 1]] as const;
/** Garbage rows on every Capsule board. Pieces come 4 at a time at most. */
const rowsLanded = (online: OnlinePair, side: 0 | 1) =>
  online.events[side]!.filter(
    (event) => event.type === "garbageLanded" && online.setup.seats[event.seat]!.board.gameMode === "capsule" && event.units === 8,
  ).length;
/** The guest's Capsule board shows a row as what lands next. */
const isRowDue = (online: OnlinePair) => online.rounds[1]!.view(1).incoming[0]?.units === 8;

describe.each(LINKS)("over a %s link", (_name, quality) => {
  test("Capsule's garbage rows come in alike on both computers", () => {
    for (const [board, seed] of [[blob, 33], [capsule, 32]] as const) {
      const online = new OnlinePair(against(board), seed, quality);
      online.finish(online.cpus(5, 5));
      const [host, guest] = online.rounds as [OnlineRound, OnlineRound];
      expect(online.boards()[0], `seed ${seed}`).toEqual(online.boards()[1]);
      expect(host.winners).toEqual(guest.winners);
      expect([...host.desyncs, ...guest.desyncs]).toEqual([]);
      expect(rowsLanded(online, 0)).toBeGreaterThan(0);
      expect(rowsLanded(online, 1)).toBe(rowsLanded(online, 0));
    }
  });

  test.each(PLACES)("Capsule's garbage keeps its turns after a board is repaired on %s's computer", (_where, side) => {
    const online = new OnlinePair(against(blob), 33, quality);
    const cpus = online.cpus(5, 5);
    // Pieces have landed and more waits, so a row is due.
    while (!isRowDue(online)) {
      if (online.rounds.some((round) => round.winners)) throw new Error(`Seed ${online.seed}: the round ended before a row was due`);
      online.tick(cpus);
    }
    online.corrupt(side, 1);
    const before = rowsLanded(online, side);
    online.finish(cpus);
    expect(online.rounds.flatMap((round) => round.desyncs).length).toBeGreaterThan(0);
    expect(online.repaired()).toContain(1);
    expect(online.boards()[0]).toEqual(online.boards()[1]);
    expect(online.rounds[0]!.winners).toEqual(online.rounds[1]!.winners);
    expect(rowsLanded(online, side)).toBeGreaterThan(before);
  });
});
