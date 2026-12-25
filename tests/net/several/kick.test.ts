// GDD 5.4: the host kicks players who are absent, one at a time.
import { describe, expect, test } from "vitest";
import { DEFAULT_SCORING } from "../../../src/core/room/series";
import { DEFAULT_LOBBY_SETUP } from "../../../src/core/room/lobby";
import { seatsInMatch } from "../../../src/net/room";
import { RoomTable } from "../../support/online";
import { expectAlike, fellOn, lastFinish, midMatch } from "../../support/midMatch";
import { RECORDED_TUNING } from "../../support/oldDefaults";
import { GOOD, POOR } from "../../support/severalGuests";
import { playRound, roundCpus, run, start } from "../../support/severalRooms";

const kick = (table: RoomTable, seat: number) => table.host.act({ type: "kick", seat });
/** Ends the round that is on, with the living falling in this order. The last one wins. */
const endRound = (table: RoomTable, order: number[]) => {
  table.play(roundCpus(table, order), () => table.host.state.phase !== "playing");
  run(table, 100);
};

test.each([["good", GOOD], ["poor", POOR]])("over %s links, both players of a lost computer are kicked one by one, and play resumes", (_name, quality) => {
  const { table, first, play } = midMatch({}, { quality });
  first.cut();
  play(60);
  kick(table, 2);
  play(60);
  // The other one is still missing.
  expect(table.host.state).toMatchObject({ outOfMatch: [2], interruption: { needsHost: false, countdown: null } });
  expect(table.host.views()[2]!.alive).toBe(false);
  kick(table, 1);
  expect(table.host.state).toMatchObject({ outOfMatch: [1, 2], phase: "playing", interruption: { needsHost: false, countdown: 1 } });
  play(200);
  expect(table.host.state.interruption).toBeNull();
  expectAliveAndSame(table);
  const [one, other] = [fellOn(table, 1), fellOn(table, 2)];
  expect(new Set(one).size).toBe(1);
  expect(new Set(other).size).toBe(1);
  expect(one[0]).toBeGreaterThan(other[0]!);

  endRound(table, [3]);
  expectAlike(table);
  expect(lastFinish(table)).toEqual([[0], [3], [1], [2]]);
  expect(table.host.state.series).toMatchObject({ points: [4, 1, 0, 2], outOfMatch: [1, 2], winners: [] });

  // The next round is without them, and they keep their points.
  table.host.act({ type: "nextRound" });
  run(table, 60);
  expect(table.host.state.interruption).toBeNull();
  expect(table.host.views()).toHaveLength(2);
  endRound(table, [0]);
  expectAlike(table);
  expect(table.host.state).toMatchObject({ phase: "matchOver", series: { points: [4, 1, 0, 4], winners: [0, 3] } });
  expect(first.ended).toEqual([]);
});
function expectAliveAndSame(table: RoomTable): void {
  expect(table.guests[1]!.state!.outOfMatch).toEqual(table.host.state.outOfMatch);
  expect(table.guests[1]!.views()[1]).toEqual(table.host.views()[1]);
  expect(table.guests[1]!.views()[2]).toEqual(table.host.views()[2]);
}

test("after 5 seconds the host still resumes", () => {
  const { table, second, play } = midMatch();
  second.cut();
  play(310);
  kick(table, 3);
  play(100);
  expect(table.host.state.interruption).toEqual({ needsHost: true, countdown: null });
  table.host.act({ type: "resume" });
  expect(table.host.state.interruption).toEqual({ needsHost: true, countdown: 5 });
  play(320);
  expect(table.host.state.interruption).toBeNull();
});

test("a kicked player who comes back watches, and one who isn't kicked goes on where they were", () => {
  const { table, first, play } = midMatch();
  first.cut();
  play(30);
  kick(table, 1);
  first.back();
  play(20);
  expectAlike(table);
  expect(first.guest.views().map(({ alive }) => alive)).toEqual([true, false, true, true]);
  expect(table.host.state.interruption).toEqual({ needsHost: false, countdown: 1 });
  play(300);
  // A kicked player doesn't stop the others.
  first.guest.act({ type: "pause", seat: 1, paused: true });
  play(20);
  expect(table.host.state.pausedBy).toBeNull();
  first.guest.act({ type: "pause", seat: 2, paused: true });
  play(20);
  expect(table.host.state.pausedBy).toBe(2);
  first.guest.act({ type: "pause", seat: 2, paused: false });
  playRound(table, [3, 0]);
  run(table, 60);
  expectAlike(table);
  expect(lastFinish(table)[0]).toEqual([2]);
  expect(lastFinish(table).at(-1)).toEqual([1]);
  table.host.act({ type: "nextRound" });
  run(table, 60);
  expect(first.guest.views()).toHaveLength(3);
  // The next match has everyone again who is here.
  playRound(table, [0, 3]);
  run(table, 60);
  expect(table.host.state.phase).toBe("matchOver");
  table.host.act({ type: "startMatch" });
  run(table, 60);
  expect(first.guest.views()).toHaveLength(4);
  expect(table.host.state.outOfMatch).toEqual([]);
  expectAlike(table);
  expect(first.ended).toEqual([]);
});

test("a kicked guest who comes back only watches until the match is over", () => {
  const { table, first, second, play } = midMatch();
  first.cut();
  play(30);
  kick(table, 1);
  expect(seatsInMatch({ ...table.host.state, computer: 1 })).toEqual([2]);
  kick(table, 2);
  first.back();
  play(200);
  const own = () => [first, second].map(({ guest }) => seatsInMatch(guest.state!));
  expect(table.host.state.phase).toBe("playing");
  expect(own()).toEqual([[], [3]]);
  playRound(table, [3, 0]);
  run(table, 60);
  table.host.act({ type: "nextRound" });
  run(table, 60);
  expect(table.host.state.phase).toBe("playing");
  expect(own()).toEqual([[], [3]]);
  playRound(table, [3, 0]);
  run(table, 60);
  table.host.act({ type: "startMatch" });
  run(table, 60);
  expect(own()).toEqual([[1, 2], [3]]);
});

test("whoever is kicked later has the better position, whichever computer was lost first", () => {
  for (const [one, other] of [[1, 3], [3, 1]] as const) {
    const { table, first, second, play } = midMatch();
    (one === 3 ? first : second).silence(true);
    play(70);
    (one === 3 ? second : first).cut();
    play(150);
    expect(table.host.state.absent).toEqual([1, 2]);
    kick(table, one);
    kick(table, other);
    kick(table, 2);
    play(10);
    // Nobody is left to play against, so there is no countdown either.
    expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [0] } });
    expect(lastFinish(table)).toEqual([[0], [2], [other], [one]]);
  }
});

describe("a kick that ends something", () => {
  test("the match, with the only opponent", () => {
    const table = new RoomTable({}, GOOD);
    const { ended, cut } = table.join();
    table.wait(40);
    start(table);
    run(table, 200);
    cut();
    run(table, 400);
    kick(table, 1);
    run(table, 10);
    expect(table.host.state).toMatchObject({ phase: "matchOver", interruption: null, series: { winners: [0], roundWins: [1, 0] } });
    expect(ended).toEqual([]);
    // They aren't back, so the lobby has nobody but the host.
    table.host.act({ type: "openLobby" });
    expect(table.host.state).toMatchObject({ absent: [], outOfMatch: [] });
    expect(table.host.state.lobby.seats).toHaveLength(1);
  });

  test("the round, for a winner who is away as well, and then the match", () => {
    const { table, first, second } = midMatch();
    // Everyone but the first guest's two players falls.
    table.play(roundCpus(table, [0, 3]), () => [0, 3].every((seat) => !table.host.views()[seat]!.alive));
    run(table, 30);
    first.cut();
    run(table, 5);
    expect(table.host.state.interruption).not.toBeNull();
    kick(table, 1);
    run(table, 10);
    expect(table.host.state).toMatchObject({ phase: "roundOver", outOfMatch: [1], interruption: null });
    expect(lastFinish(table).slice(0, 2)).toEqual([[2], [1]]);
    expect(second.guest.state).toMatchObject({ phase: "roundOver", outOfMatch: [1] });
    // The winner had played a little further than anyone heard.
    first.back();
    run(table, 60);
    expectAlike(table);
    expect(first.ended).toEqual([]);

    second.cut();
    run(table, 5);
    kick(table, 3);
    expect(table.host.state).toMatchObject({ phase: "roundOver", series: { outOfMatch: [1, 3] } });
    first.cut();
    run(table, 5);
    kick(table, 2);
    expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [0] } });
    // Whoever comes back only now sees the same.
    first.back();
    second.back();
    run(table, 60);
    expectAlike(table);
    expect(first.guest.state!.series!.winners).toEqual([0]);
  });
});

test("a host without a seat kicks too, and the last player left wins", () => {
  const table = new RoomTable({ seats: [] }, GOOD);
  const one = table.join();
  table.wait(40);
  table.join();
  table.wait(40);
  start(table);
  run(table, 100);
  one.cut();
  run(table, 30);
  kick(table, 0);
  run(table, 20);
  expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [1] } });
  expectAlike(table);
});

test("someone lost during a countdown can be kicked, and it starts again", () => {
  const { table, first, second, play } = midMatch();
  first.cut();
  play(10);
  first.back();
  play(30);
  expect(table.host.state.interruption!.countdown).toBe(1);
  second.cut();
  play(5);
  kick(table, 3);
  expect(table.host.state.interruption).toEqual({ needsHost: false, countdown: 1 });
  play(200);
  expect(table.host.state.interruption).toBeNull();
  endRound(table, [1, 2]);
  expectAlike(table);
  expect(lastFinish(table)).toEqual([[0], [2], [1], [3]]);
});

test("between rounds, and the next one doesn't wait for them", () => {
  const { table, second } = midMatch();
  endRound(table, [3, 1, 2]);
  second.cut();
  run(table, 10);
  kick(table, 3);
  run(table, 10);
  expect(table.host.state).toMatchObject({ phase: "roundOver", series: { outOfMatch: [3] } });
  expectAlike(table);
  table.host.act({ type: "nextRound" });
  run(table, 30);
  expect(table.host.state).toMatchObject({ phase: "playing", interruption: null });
  second.back();
  run(table, 30);
  expect(second.guest.views()).toHaveLength(3);
  endRound(table, [1, 0]);
  expectAlike(table);
  expect(table.host.state.phase).toBe("matchOver");
});

test("in a tiebreak round, someone who only watches it and then one who plays it", () => {
  const { table, first, second } = midMatch({ scoring: { ...DEFAULT_SCORING, rounds: 2 }, tuning: RECORDED_TUNING });
  endRound(table, [2, 1, 3]);
  table.host.act({ type: "nextRound" });
  run(table, 20);
  endRound(table, [2, 1, 0]);
  // Panel starts to fill first, but takes longer than Blob, so seat 1 is out before seat 2 in both rounds.
  expect(table.host.state).toMatchObject({ phase: "roundOver", series: { points: [6, 0, 2, 6], tied: [0, 3] } });
  table.host.act({ type: "nextRound" });
  run(table, 60);
  first.cut();
  run(table, 10);
  expect(table.host.state.interruption).not.toBeNull();
  kick(table, 1);
  kick(table, 2);
  run(table, 100);
  expect(table.host.state).toMatchObject({ phase: "playing", interruption: null, outOfMatch: [1, 2] });
  second.cut();
  run(table, 10);
  kick(table, 3);
  run(table, 10);
  expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [0], points: [6, 0, 2, 6] } });
  first.back();
  second.back();
  run(table, 60);
  expectAlike(table);
});

describe("only the host", () => {
  test("can kick, and only someone who is absent", () => {
    const { table, first, second, play } = midMatch();
    second.guest.act({ type: "kick", seat: 1 });
    kick(table, 1);
    kick(table, 0);
    kick(table, 9);
    play(20);
    expect(table.host.state.outOfMatch).toEqual([]);
    first.cut();
    play(5);
    second.guest.act({ type: "kick", seat: 1 });
    play(20);
    expect(table.host.state.outOfMatch).toEqual([]);
    second.raw.send(JSON.stringify({ type: "kick", seat: 1 }));
    play(20);
    expect(table.host.state).toMatchObject({ outOfMatch: [3], notice: { what: "broke" } });
  });

  test("can change the option", () => {
    const table = new RoomTable({}, GOOD);
    const { guest, raw } = table.join();
    table.wait(40);
    guest.act({ type: "changeSetup", changes: { eliminateAbsent: true } });
    table.wait(20);
    expect(table.host.state.lobby.setup.eliminateAbsent).toBe(false);
    raw.send(JSON.stringify({ type: "changeSetup", changes: { eliminateAbsent: true } }));
    table.wait(20);
    expect(table.host.state).toMatchObject({ notice: { what: "broke" }, lobby: { setup: { eliminateAbsent: false } } });
    expect(DEFAULT_LOBBY_SETUP.eliminateAbsent).toBe(false);
  });
});
