// GDD 7: a host adds, changes and removes CPUs in bulk.
import { expect, test } from "vitest";
import { builtBoards, fusionBoards } from "../../../src/core/board";
import {
  boardOf, boardsOfSeat, canStart, changeCpus, changeSetup, chooseBoard, cpuLevels, createLobby, DEFAULT_LOBBY_SETUP, matchSetupOf, mostCpus, readLobbySetup, setCpu, setCpuCount, setReady,
} from "../../../src/core/room/lobby";
import { swapChoices } from "../../../src/core/room/swapChoice";

const ready = () => setReady(setReady(createLobby(), 0, true), 1, true);
const levels = (lobby: ReturnType<typeof createLobby>) => cpuLevels(lobby.setup);

test("fills a room with CPUs, up to 99 players", () => {
  const lobby = setCpuCount(ready(), 1000, { level: 4 });
  expect(mostCpus(lobby)).toBe(97);
  expect(lobby.seats).toHaveLength(99);
  expect(levels(lobby)).toEqual([null, null, ...Array(97).fill(4)]);
  expect(lobby.seats[98]!.player.name).toBe("CPU 99 (level 4)");
  // The setup changed, so only the host stays ready (GDD 5.1).
  expect(lobby.seats.map((seat) => seat.ready)).toEqual([true, false, ...Array(97).fill(true)]);
  expect(canStart(setReady(lobby, 1, true))).toBe(true);
  expect(readLobbySetup(JSON.parse(JSON.stringify(lobby.setup)))).toEqual(lobby.setup);
});

test("removes the last CPUs first, wherever people sit", () => {
  // A CPU, a person, then three CPUs.
  const lobby = setCpuCount(setCpu(createLobby(), 0, 5), 4, { level: 2 });
  expect(levels(lobby)).toEqual([5, null, 2, 2, 2]);
  expect(levels(setCpuCount(lobby, 2))).toEqual([5, null, 2]);
  const none = setCpuCount(lobby, 0);
  expect(none.seats.map((seat) => seat.player.name)).toEqual(["Player 1"]);
  expect(setCpuCount(none, -3)).toBe(none);
});

test("adding more leaves the others as they are", () => {
  const lobby = changeCpus(setCpuCount(createLobby(), 2), { level: 1 });
  expect(levels(setCpuCount(lobby, 4, { level: 5 }))).toEqual([null, null, 1, 1, 5, 5]);
});

test("sets every CPU to a level at once, and people stay", () => {
  const lobby = setCpuCount(ready(), 3, { level: 2 });
  const changed = changeCpus(lobby, { level: 5 });
  expect(levels(changed)).toEqual([null, null, 5, 5, 5]);
  expect(changed.seats[2]!.player.name).toBe("CPU 3 (level 5)");
  expect(changeCpus(changed, { level: 5 })).toBe(changed);
});

test("CPUs take turns over the games they are given, in either match type", () => {
  const boards = builtBoards();
  const lobby = setCpuCount(setCpuCount(createLobby(), 5, { boards }), 20, { boards });
  expect(lobby.seats.slice(2).map((_, i) => boardOf(lobby, i + 2))).toEqual(Array.from({ length: 20 }, (_, i) => expect.objectContaining({
    gameMode: boards[i % boards.length]!.gameMode, rulePreset: boards[i % boards.length]!.rulePreset,
  })));
  const fusion = changeCpus(changeSetup(lobby, { matchType: "fusion" }), { boards: fusionBoards() });
  expect(matchSetupOf(fusion).seats.slice(2, 13).map(({ board }) => board)).toEqual(fusionBoards());
  // Changing back finds the Versus games again, and people keep theirs.
  const back = changeSetup(fusion, { matchType: "versus" });
  expect(matchSetupOf(back)).toEqual(matchSetupOf(lobby));
  expect(boardOf(chooseBoard(back, 0, boards[3]!), 2)).toEqual(boardOf(lobby, 2));
  expect(DEFAULT_LOBBY_SETUP.seats).toHaveLength(2);
});

test("in Swap, CPUs take turns over every set of games", () => {
  const sets = swapChoices();
  expect(sets).toHaveLength(11);
  expect(new Set(sets.map(({ boards }) => boards.map(({ gameMode }) => gameMode).join())).size).toBe(11);
  const lobby = setCpuCount(changeSetup(createLobby(), { matchType: "swap" }), 13, { boards: sets });
  expect(lobby.seats.slice(2).map((_, i) => boardsOfSeat(lobby, i + 2))).toEqual([...sets, sets[0], sets[1]].map((set) => set!.boards));
  expect(readLobbySetup(JSON.parse(JSON.stringify(lobby.setup)))).toEqual(lobby.setup);
  const two = changeCpus(lobby, { boards: [sets[0]!] });
  expect(boardsOfSeat(two, 14)).toEqual(sets[0]!.boards);
  // Their games for Versus are still there.
  expect(boardOf(changeSetup(two, { matchType: "versus" }), 14)).toEqual(boardOf(createLobby(), 0));
});
