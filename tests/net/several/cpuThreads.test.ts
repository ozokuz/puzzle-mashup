// GDD 6.4 and 7: an online host spreads its CPUs' thinking over threads, and nobody can tell from the round.
import { expect, test } from "vitest";
import { builtBoards, fusionBoards } from "../../../src/core/board";
import { CpuThreads } from "../../../src/core/cpu/cpuThreads";
import type { BoardChoice } from "../../../src/core/room/lobby";
import { SlowThread } from "../../support/cpuThreads";
import { RoomTable } from "../../support/online";
import { POOR } from "../../support/severalGuests";
import { shared, start } from "../../support/severalRooms";

/** One CPU per board against two people who do nothing. There is a pause, and somebody comes in late. Returns what everyone saw. */
function playRound(boards: readonly BoardChoice[], matchType: "versus" | "fusion", delays: readonly (() => number)[]) {
  const slow = delays.map((delay) => new SlowThread(delay));
  const threads = slow.length > 0 ? new CpuThreads(slow) : undefined;
  const table = new RoomTable({ matchType, selection: "perPlayer" }, POOR, threads);
  table.join();
  table.wait(60);
  table.host.act({ type: "setCpuCount", count: boards.length, added: { level: 5, boards } });
  table.wait(60);
  start(table);

  const seen: unknown[] = [];
  const play = (ticks: number) => {
    let i = 0;
    table.play(Array(99).fill(() => 0), () => {
      slow.forEach((thread) => thread.nextFrame());
      if (i % 60 === 0) seen.push(structuredClone([table.host, ...table.guests].map((room) => [room.frame, room.views()])));
      return i++ >= ticks;
    });
  };
  play(300);
  const pause = (paused: boolean) => table.host.act({ type: "pause", seat: 0, paused });
  // Long enough for every answer that was on its way.
  pause(true);
  play(120);
  const pausedAt = table.host.frame;
  pause(false);
  play(200);
  expect(table.host.frame).toBeGreaterThan(pausedAt);
  const { guest: late, ended } = table.join({ watches: true });
  play(400);
  // Everybody gets to the same frame.
  pause(true);
  play(200);
  expect(ended).toEqual([]);
  for (const guest of [table.guests[0]!, late]) {
    expect(guest.views()).toEqual(table.host.views());
    expect(shared(guest)).toEqual(shared(table.host));
  }
  return { seen, frame: table.host.frame, threads };
}

const DELAYS: [string, (() => number)[]][] = [
  ["answer at once", [() => 1, () => 1]],
  ["take their time", [() => 9, () => 31, () => 2]],
  ["never answer", [() => Infinity]],
];

test.each([["Versus", "versus", builtBoards()], ["Fusion", "fusion", [fusionBoards()[0]!, fusionBoards().at(-1)!]]] as const)(
  "a round of %s is the same with any threads", (_name, matchType, boards) => {
    const plain = playRound(boards, matchType, []);
    expect(plain.frame).toBeGreaterThan(700);
    for (const [name, delays] of DELAYS) {
      const { seen, threads } = playRound(boards, matchType, delays);
      expect(threads!.counts.asked, name).toBeGreaterThan(boards.length * 5);
      expect(threads!.counts.late > 0, name).toBe(name !== "answer at once");
      expect(seen, name).toEqual(plain.seen);
    }
  }, 120_000);
