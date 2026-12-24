// GDD 5.1, 5.3, 5.4 and 9.1: a room with several guests, some with more than one player, from the lobby to the results.
import { describe, expect, test } from "vitest";
import { currentRound, DEFAULT_SCORING } from "../../../src/core/room/series";
import { NO_SEAT } from "../../../src/net/room";
import { hostAlone, RoomTable } from "../../support/online";
import { GOOD, modern, POOR } from "../../support/severalGuests";
import { expectSameRoom as expectAgreement, kinds, playRound, run, shared, start, threeComputers } from "../../support/severalRooms";

describe("the lobby", () => {
  test("guests add and take out players at their own computer, and everyone sees it", () => {
    const { table, first, second } = threeComputers();
    expect(kinds(table.host)).toEqual(["local", "remote", "remote", "remote"]);
    expect(kinds(first.guest)).toEqual(["remote", "local", "local", "remote"]);
    expect(kinds(second.guest)).toEqual(["remote", "remote", "remote", "local"]);
    expectAgreement(table);
    second.guest.act({ type: "addSeat", level: null });
    first.guest.act({ type: "removeSeat", seat: 1 });
    table.wait(40);
    expect(kinds(first.guest)).toEqual(["remote", "local", "remote", "remote"]);
    expectAgreement(table);
    // The last one goes by leaving the room.
    first.guest.act({ type: "removeSeat", seat: 1 });
    table.wait(40);
    expect(table.host.state.lobby.seats).toHaveLength(4);
  });

  test("a computer has at most 8 players", () => {
    const { table, first } = threeComputers();
    for (let i = 0; i < 12; i++) first.guest.act({ type: "addSeat", level: null });
    table.wait(40);
    expect(kinds(first.guest).filter((kind) => kind === "local")).toHaveLength(8);
    expectAgreement(table);
  });

  test("the host removes one of a guest's players, and with the last one the guest", () => {
    const { table, first, second } = threeComputers();
    table.host.act({ type: "removeSeat", seat: 1 });
    table.wait(40);
    expect(kinds(first.guest)).toEqual(["remote", "local", "remote"]);
    expect(first.ended).toEqual([]);
    table.host.act({ type: "removeSeat", seat: 1 });
    table.wait(40);
    expect(first.ended).toEqual(["removed"]);
    expect(kinds(second.guest)).toEqual(["remote", "local"]);
    expect(table.host.state.notice).toBeNull();
    // They can come back, and get the free number.
    const again = table.join();
    table.wait(40);
    expect(again.guest.state!.computer).toBe(1);
    expect(kinds(table.host)).toEqual(["local", "remote", "remote"]);
  });

  test("nobody acts for a player at another computer", () => {
    const { table, first, second } = threeComputers();
    const before = table.host.state.lobby;
    const blob = modern("blob");
    for (const seat of [0, 3]) {
      first.guest.act({ type: "ready", seat, ready: true });
      first.guest.act({ type: "choose", seat, board: blob });
      first.guest.act({ type: "removeSeat", seat });
    }
    first.guest.act({ type: "addSeat", level: 3 });
    first.guest.act({ type: "setCpu", seat: 0, level: 3 });
    // Even a guest that is no working game can name only its own players.
    second.raw.send(JSON.stringify({ type: "ready", player: 1, ready: false, setup: 0 }));
    second.raw.send(JSON.stringify({ type: "removePlayer", player: 1 }));
    second.raw.send(JSON.stringify({ type: "choose", player: 7, ...blob }));
    for (const seat of [1, 2, 3]) {
      table.host.act({ type: "ready", seat, ready: true });
      table.host.act({ type: "choose", seat, board: blob });
      table.host.act({ type: "setCpu", seat, level: 3 });
    }
    table.wait(40);
    expect(table.host.state.lobby).toBe(before);
    expect(table.host.state.notice).toBeNull();
  });

  test("a guest who leaves or breaks the protocol goes alone, with all their players", () => {
    const { table, first, second } = threeComputers();
    first.raw.send("{");
    table.wait(40);
    expect(table.host.state).toMatchObject({ phase: "lobby", notice: { what: "broke", players: ["Player 2", "Player 3"] } });
    expect(kinds(second.guest)).toEqual(["remote", "local"]);
    expect(second.ended).toEqual([]);
    second.guest.leave();
    table.wait(40);
    expect(table.host.state).toMatchObject({ notice: { what: "left", players: ["Player 2"] } });
    expect(kinds(table.host)).toEqual(["local"]);
  });
});

describe("a match", () => {
  test.each([["good", GOOD], ["poor", POOR], ["mixed", [GOOD, POOR]]] as const)("of Placement ends alike everywhere over %s connections", (_name, quality) => {
    const { table, first, second } = threeComputers({ scoring: { ...DEFAULT_SCORING, rounds: 2 } }, quality);
    first.guest.act({ type: "choose", seat: 1, board: modern("blob") });
    first.guest.act({ type: "choose", seat: 2, board: modern("panel") });
    second.guest.act({ type: "choose", seat: 3, board: modern("capsule") });
    table.host.act({ type: "addSeat", level: 2 });
    table.wait(60);
    start(table);
    playRound(table, [3, 1, 4, 0]);
    expectAgreement(table);
    expect(table.host.state.phase).toBe("roundOver");
    table.host.act({ type: "nextRound" });
    playRound(table, [3, 1, 4, 0]);
    expectAgreement(table);
    const { phase, series } = table.host.state;
    expect(phase).toBe("matchOver");
    expect(series!.winners).toEqual([2]);
    expect(series!.points[2]).toBe(10);
    // The last frames of a board may come after the result.
    run(table, 200);
    for (const guest of table.guests) expect(guest.views()).toEqual(table.host.views());
    expect([...first.ended, ...second.ended]).toEqual([]);
  });

  test("the others watch a tiebreak round on their own computers, and can pause it", () => {
    const { table, first, second } = threeComputers({ scoring: { ...DEFAULT_SCORING, rounds: 2 } });
    first.guest.act({ type: "removeSeat", seat: 2 });
    table.wait(40);
    start(table);
    playRound(table, [2, 1]);
    table.host.act({ type: "nextRound" });
    playRound(table, [2, 0]);
    table.host.act({ type: "nextRound" });
    run(table, 60);
    expect(currentRound(second.guest.state!.series!).players).toEqual([0, 1]);
    expect(second.guest.views()).toHaveLength(2);
    second.guest.act({ type: "pause", seat: 2, paused: true });
    run(table, 60);
    expect([table.host, ...table.guests].map((room) => room.state!.pausedBy)).toEqual([2, 2, 2]);
    second.guest.act({ type: "pause", seat: 2, paused: false });
    playRound(table, [0]);
    expectAgreement(table);
    expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [1] } });
  });

  test("nobody new comes in while it is on, and it goes on when a guest leaves", () => {
    const { table, first, second } = threeComputers();
    start(table);
    run(table, 50);
    const late = table.join();
    run(table, 20);
    expect(late.ended).toEqual(["playing"]);
    table.guests.pop();
    second.guest.leave();
    run(table, 20);
    expect(table.host.state).toMatchObject({ phase: "playing", interruption: null, kicked: [3], notice: { what: "left", players: ["Player 4"] } });
    expect(shared(first.guest)).toEqual(shared(table.host));
    first.guest.leave();
    table.guests.length = 0;
    run(table, 20);
    expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [0] } });
    table.host.act({ type: "openLobby" });
    expect(kinds(table.host)).toEqual(["local"]);
    expect(table.join().ended).toEqual([]);
  });

  test("any player anywhere can pause and resume, and everyone learns who did", () => {
    const { table, first, second } = threeComputers();
    start(table);
    run(table, 50);
    first.guest.act({ type: "pause", seat: 2, paused: true });
    run(table, 40);
    for (const room of [table.host, ...table.guests]) expect(room.state!.pausedBy).toBe(2);
    const frames = [table.host, ...table.guests].map((room) => room.frame);
    run(table, 60);
    expect([table.host, ...table.guests].map((room) => room.frame)).toEqual(frames);
    second.guest.act({ type: "pause", seat: 3, paused: false });
    run(table, 60);
    for (const [i, room] of [table.host, ...table.guests].entries()) {
      expect(room.state!.pausedBy).toBeNull();
      expect(room.frame).toBeGreaterThan(frames[i]!);
    }
  });

  test("a host without a seat runs it, and can keep pausing to themselves", () => {
    const { table, first, second } = threeComputers({ seats: [], hostOnlyPause: true });
    expect(kinds(table.host)).toEqual(["remote", "remote", "remote"]);
    start(table);
    run(table, 50);
    first.guest.act({ type: "pause", seat: 0, paused: true });
    run(table, 20);
    expect(table.host.state.pausedBy).toBeNull();
    table.host.act({ type: "pause", seat: NO_SEAT, paused: true });
    run(table, 20);
    expect(second.guest.state!.pausedBy).toBe(NO_SEAT);
    table.host.act({ type: "pause", seat: NO_SEAT, paused: false });
    playRound(table, [1, 0]);
    expectAgreement(table);
    expect(table.host.state.series!.rounds.at(-1)!.finish).toEqual([[2], [0], [1]]);
  });
});

test("the setup of a full lobby fits into a message", () => {
  const table = new RoomTable(hostAlone());
  for (let i = 0; i < 97; i++) table.host.act({ type: "addSeat", level: 5 });
  const { ended } = table.join();
  expect(ended).toEqual([]);
  expectAgreement(table);
});
