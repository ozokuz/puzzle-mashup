import { expect, test } from "vitest";
import { builtBoards } from "../../src/core/board";
import type { GameMode } from "../../src/core/gameModes";
import type { MatchSetup } from "../../src/core/match";
import type { OnlineRound } from "../../src/net/onlineRound";
import { OnlinePair } from "./online";

/** CPUs over a slow and uneven link, with this game as the host against every game. One file per host, which run side by side. */
export function testOnlinePairs(hostGame: GameMode): void {
  const boards = builtBoards().filter((board) => board.rulePreset === "modern");
  const a = boards.find((board) => board.gameMode === hostGame)!;
  for (const b of boards) testOnlinePair(`${hostGame} against ${b.gameMode}`, { matchType: "versus", seats: [{ board: a }, { board: b }] });
}

/** Both computers must agree on everything. */
export function testOnlinePair(name: string, setup: MatchSetup): void {
  const seed = 1; // The playtests play more, on both presets.
  test(name, () => {
    const online = new OnlinePair(setup, seed, { delay: 5, jitter: 6 });
    online.finish(online.cpus(4, 4));
    const [host, guest] = online.rounds as [OnlineRound, OnlineRound];
    expect(host.winners).toEqual(guest.winners);
    expect(online.boards()[0]).toEqual(online.boards()[1]);
    expect([...host.desyncs, ...guest.desyncs]).toEqual([]);
    for (const type of ["garbageSent", "garbageLanded", "garbageCancelled", "toppedOut"] as const) {
      expect(online.count(0, type), `${type}, seed ${seed}`).toBe(online.count(1, type));
    }
    expect(online.count(0, "garbageLanded")).toBeGreaterThan(0);
  });
}
