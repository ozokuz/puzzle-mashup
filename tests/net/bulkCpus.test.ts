// GDD 5.1 and 7: the host of an online room adds, changes and removes CPUs in bulk, and nobody else can.
import { expect, test } from "vitest";
import { boardOf, boardsOfSeat, cpuLevels } from "../../src/core/room/lobby";
import type { RoomAction } from "../../src/net/room";
import { RoomTable } from "../support/online";
import { modern } from "../support/severalGuests";
import { expectSameRoom, kinds } from "../support/severalRooms";

function room(setup = {}) {
  const table = new RoomTable({ selection: "perPlayer", ...setup });
  const { guest } = table.join();
  table.wait(10);
  const act = (action: RoomAction) => {
    table.host.act(action);
    table.wait(10);
  };
  const levels = () => cpuLevels(table.host.state.lobby.setup);
  return { table, guest, act, levels };
}

test("the host fills the room, changes all CPUs, and takes some out", () => {
  const { table, act, levels } = room();
  table.ready();
  act({ type: "setCpuCount", count: 500, added: { level: 4, boards: [modern("blob"), modern("panel")] } });
  expect(levels()).toEqual([null, null, ...Array(97).fill(4)]);
  expect([2, 3, 4].map((seat) => boardOf(table.host.state.lobby, seat).gameMode)).toEqual(["blob", "panel", "blob"]);
  // The setup changed, so the guest must agree again.
  expect(table.host.state.lobby.seats.map((seat) => seat.ready)).toEqual([true, false, ...Array(97).fill(true)]);
  expectSameRoom(table);
  act({ type: "changeCpus", changes: { level: 1 } });
  act({ type: "setCpuCount", count: 3, added: {} });
  expect(levels()).toEqual([null, null, 1, 1, 1]);
  expectSameRoom(table);
  expect(kinds(table.guests[0]!)).toEqual(["remote", "local", "cpu", "cpu", "cpu"]);
});

test("a guest can't", () => {
  const { table, guest, act, levels } = room();
  act({ type: "setCpuCount", count: 2, added: { level: 2 } });
  guest.act({ type: "setCpuCount", count: 9, added: { level: 5 } });
  guest.act({ type: "changeCpus", changes: { level: 5 } });
  table.wait(20);
  expect(levels()).toEqual([null, null, 2, 2]);
  expectSameRoom(table);
});

test("games of the other match type change nothing", () => {
  const { table, act } = room({ matchType: "fusion" });
  act({ type: "setCpuCount", count: 2, added: { level: 2 } });
  const { lobby } = table.host.state;
  act({ type: "changeCpus", changes: { level: 5, boards: [modern("blob")] } });
  act({ type: "setCpuCount", count: 5, added: { boards: [modern("blob")] } });
  expect(table.host.state.lobby).toBe(lobby);
});

test("in Swap the host gives them sets of games, and a game alone changes nothing", () => {
  const { table, act } = room({ matchType: "swap" });
  act({ type: "setCpuCount", count: 3, added: { level: 2, boards: [{ boards: [modern("panel"), modern("tetra")] }] } });
  expect([2, 3, 4].map((seat) => boardsOfSeat(table.host.state.lobby, seat).map(({ gameMode }) => gameMode))).toEqual(Array(3).fill(["panel", "tetra"]));
  expectSameRoom(table);
  const { lobby } = table.host.state;
  act({ type: "changeCpus", changes: { boards: [modern("blob")] } });
  expect(table.host.state.lobby).toBe(lobby);
});
