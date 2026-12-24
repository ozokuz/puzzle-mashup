// GDD 4.2, 5.4 and 5.5: players who fall by order during a Swap round, and a guest who comes back knowing nothing.
import { expect, test, vi } from "vitest";
import { readHostMessage } from "../../../src/net/protocol";
import { expectAlike, fellOn, lastFinish } from "../../support/midMatch";
import { GOOD, POOR } from "../../support/severalGuests";
import { run } from "../../support/severalRooms";
import { gameSets } from "../../support/swap";
import { endRound } from "../../support/swapAway";
import { expectNoRepairs, expectSameCopies, roundOf, swapMidMatch } from "../../support/swapRooms";

vi.mock("../../../src/core/room/lobby", async (load) => (await import("../../support/swapLobby")).lobbyWithSwap(load as never));

const LINKS = [["good", GOOD], ["poor", POOR]] as const;
const ALL = gameSets().findIndex((games) => games.length === 4);

test.each(LINKS)("over %s links, kicked players fall on the same frame and board everywhere, and the match goes on without them", (_name, quality) => {
  const { table, first, play } = swapMidMatch(ALL, {}, { quality });
  const watcher = table.join({ watches: true });
  play(60);
  first.cut();
  play(60);
  table.host.act({ type: "kick", seat: 2 });
  play(30);
  table.host.act({ type: "kick", seat: 1 });
  play(200);
  expect(table.host.state).toMatchObject({ outOfMatch: [1, 2], phase: "playing", interruption: null });
  // Whoever comes back only watches from here on.
  first.back();
  play(200);
  for (const seat of [1, 2]) {
    expect(fellOn(table, seat)[0]).toBeGreaterThan(0);
    expect(new Set(fellOn(table, seat)).size).toBe(1);
    for (const { guest } of [first, watcher]) expect(guest.views()[seat]).toEqual(table.host.views()[seat]);
  }
  endRound(table, [3]);
  expect(lastFinish(table)).toEqual([[0], [3], [1], [2]]);
  expectAlike(table);
  expectSameCopies(table);

  table.host.act({ type: "nextRound" });
  run(table, 60);
  expect(watcher.guest.views()).toHaveLength(2);
  endRound(table, [0]);
  expect(table.host.state.phase).toBe("matchOver");
  expectAlike(table);
  expectSameCopies(table);
  expectNoRepairs(table);
});

test("a lost computer's players can fall on any frame of a turn, also the one that a swap begins with", () => {
  const frames = new Set<number>();
  for (let ticks = 290; ticks < 310; ticks++) {
    const { table, first, second, play } = swapMidMatch(ALL, { eliminateAbsent: true }, { quality: { delay: 0, jitter: 0 }, ticks });
    first.cut();
    play(100);
    const fell = [...fellOn(table, 1), ...fellOn(table, 2)];
    expect(new Set(fell).size, "together, everywhere").toBe(1);
    frames.add(fell[0]! % 60);
    first.back();
    play(30);
    for (const { guest } of [first, second]) for (const seat of [1, 2]) expect(guest.views()[seat]).toEqual(table.host.views()[seat]);
    expectNoRepairs(table);
  }
  expect(frames).toContain(0);
});

test("a guest who has forgotten everything but their token gets all of their boards back", () => {
  const { table, first, play } = swapMidMatch(ALL, {}, { quality: POOR });
  first.cut();
  play(60);
  Object.assign(first.guest, { state: null, play: null });
  first.back();
  play(60);
  expectAlike(table);
  expectSameCopies(table);
  play(200);
  endRound(table, [3, 1, 2]);
  expectAlike(table);
  expectSameCopies(table);
  expectNoRepairs(table);
  expect(first.ended).toEqual([]);
});

test("a board that arrives with garbage of an impossible kind is refused", () => {
  const { table } = swapMidMatch(0);
  const round = roundOf(table);
  const accepts = (row: unknown[]) => {
    const guest = roundOf(table, 0);
    guest.awaitBoards();
    round["seats"].forEach((state, seat) => {
      const message = readHostMessage(JSON.stringify({ type: "state", round: 1, seat, frame: round.framesPlayed(seat), state, pending: seat === 0 ? [row] : [] }));
      expect(guest.receive(message as never)).toBe(true);
    });
    const clock = round.frame;
    return guest.receive({ type: "play", round: 1, clock, heard: round.framesPlayed(1), garbage: [], inputs: [], eliminate: [], out: [], targets: [], choices: [], checks: [] });
  };
  const at = round.frame + 10;
  expect(accepts([0, 1, 6, at, at])).toBe(false);
  expect(accepts([0, 1, 6, at, at, 0, 2, [6, 1000]]), "two boards each").toBe(false);
  expect(accepts([1, 0, 6, at, at, 0, 1, [6, 1000]]), "for another seat").toBe(false);
  expect(accepts([0, 1, 6, at, at, 0, 1, [6, 1000]])).toBe(true);
});
