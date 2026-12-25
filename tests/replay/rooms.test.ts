// #91: every computer in a room gets the same replay of a finished match, whatever happened on the way.
import { expect, test } from "vitest";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import type { PlayedMatch } from "../../src/net/room";
import { midMatch } from "../support/midMatch";
import type { RoomTable } from "../support/online";
import { GOOD, POOR } from "../support/severalGuests";
import { roundCpus, run } from "../support/severalRooms";
import { playAgain } from "../support/replays";

const LINKS = [["good", GOOD], ["poor", POOR]] as const;
const endRound = (table: RoomTable, order: number[]) => {
  table.play(roundCpus(table, order), () => table.host.state.phase !== "playing");
  run(table, 150);
};

/** Every computer has saved one match, all of them the same, and each round of it ends as it did. */
function expectOneReplay(table: RoomTable, computers = [0, ...table.guests.map((_, i) => i + 1)]): PlayedMatch {
  const [match] = table.replays[0]!;
  expect(match!.series.winners.length).toBeGreaterThan(0);
  expect(match!.rounds).toHaveLength(match!.series.rounds.length);
  match!.rounds.forEach((recording, i) => {
    const { finish } = match!.series.rounds[i]!;
    const players = finish.flat().sort((a, b) => a - b);
    expect(playAgain(recording).finish.map((group) => group.map((seat) => players[seat]!).sort((a, b) => a - b))).toEqual(finish);
  });
  for (const computer of computers) {
    expect(table.replays[computer], `computer ${computer}`).toHaveLength(1);
    const { rounds, series, lobby } = table.replays[computer]![0]!;
    expect(rounds).toEqual(match!.rounds);
    expect(series).toEqual(match!.series);
    expect(lobby.setup).toEqual(match!.lobby.setup);
  }
  return match!;
}

test.each(LINKS)("over %s links: a guest comes back mid-round, another takes a while, and spectators come late", (_, quality) => {
  const { table, first, second, play } = midMatch({}, { quality });
  first.cut();
  play(200);
  first.back();
  play(400);
  table.join({ watches: true });
  play(100);
  endRound(table, [3, 1, 2]);
  expect(table.replays.flat()).toEqual([]);
  // Gone between the rounds, so it misses the end of the first one.
  second.cut();
  run(table, 5);
  table.host.act({ type: "nextRound" });
  run(table, 30);
  second.back();
  run(table, 200);
  table.join({ watches: true });
  endRound(table, [0, 1, 2]);
  expect(table.host.state.phase).toBe("matchOver");
  expectOneReplay(table);
});

test("a kicked player, a match without them, and one that has left", () => {
  const { table, first, second, play } = midMatch({ scoring: { ...DEFAULT_SCORING, rounds: 3, tie: "shared" } });
  second.cut();
  play(100);
  table.host.act({ type: "kick", seat: 3 });
  play(120);
  endRound(table, [1, 2]);
  table.host.act({ type: "nextRound" });
  play(200);
  // Only the host's player is left, so the match ends there.
  first.guest.leave();
  run(table, 200);
  expect(table.host.state.phase).toBe("matchOver");
  const { rounds } = expectOneReplay(table, [0]);
  expect(rounds.map((round) => round.setup.seats.length)).toEqual([4, 3]);
  expect(rounds.every((round) => round.eliminations.length > 0)).toBe(true);
});

test("players who are lost fall by order, and a match that ends between two rounds is saved too", () => {
  const { table, first, second, play } = midMatch({ eliminateAbsent: true, scoring: { ...DEFAULT_SCORING, rounds: 3, tie: "shared" } });
  first.cut();
  play(100);
  first.back();
  play(50);
  endRound(table, [3]);
  second.guest.leave();
  run(table, 20);
  first.guest.leave();
  run(table, 20);
  expect(table.host.state.phase).toBe("matchOver");
  const { rounds } = expectOneReplay(table, [0]);
  expect(rounds).toHaveLength(1);
  expect(rounds[0]!.eliminations.map(({ seat }) => seat)).toEqual([1, 2]);
});

test("a guest who loses the connection as a round ends still gets the replay, but not one who comes back only after the rematch began", () => {
  const { table, first, second, play } = midMatch();
  play(300);
  table.play(roundCpus(table, [3, 1, 2]), () => table.host.state.phase !== "playing");
  first.cut();
  run(table, 60);
  first.back();
  run(table, 60);
  table.host.act({ type: "nextRound" });
  run(table, 60);
  table.play(roundCpus(table, [3, 1, 2]), () => table.host.state.phase !== "playing");
  // Before anything about the end can have arrived.
  second.cut();
  second.back();
  table.host.act({ type: "startMatch" });
  run(table, 100);
  expect(table.host.state.phase).toBe("playing");
  expectOneReplay(table, [0, 1]);
  expect(table.replays[2]).toEqual([]);
});
