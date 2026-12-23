// GDD 4.1, 5.1, 5.3 and 5.4.
import { expect, test } from "vitest";
import { builtBoards, type BoardSetup } from "../../../src/core/board";
import { createMatch } from "../../../src/core/match";
import {
  boardOf, canStart, changeSetup, chooseBoard, createLobby, matchSetupOf, mayPause, readLobbySetup, setReady,
  type Lobby,
} from "../../../src/core/room/lobby";

const CLASSIC: BoardSetup = { gameMode: "tetra", rulePreset: "classic" };
const MODERN: BoardSetup = { gameMode: "tetra", rulePreset: "modern" };
const HOST = 0;
const GUEST = 1;
const readied = (lobby = createLobby()): Lobby => setReady(setReady(lobby, HOST, true), GUEST, true);
const readiness = (lobby: Lobby) => lobby.seats.map((seat) => seat.ready);

test("a new match is Versus, First-to 3, and anyone can pause", () => {
  const { setup } = createLobby();
  expect(setup.matchType).toBe("versus");
  expect(setup.scoring).toEqual({ mode: "firstTo", wins: 3 });
  expect(setup.hostOnlyPause).toBe(false);
});

test("both seats must be ready to start", () => {
  const lobby = createLobby();
  expect(canStart(lobby)).toBe(false);
  expect(canStart(setReady(lobby, HOST, true))).toBe(false);
  expect(canStart(setReady(lobby, GUEST, true))).toBe(false);
  expect(canStart(readied())).toBe(true);
  expect(canStart(setReady(readied(), HOST, false))).toBe(false);
});

test("changing the setup clears the guest's readiness and leaves the host's", () => {
  const changed: Lobby[] = [
    changeSetup(readied(), { selection: "shared" }),
    changeSetup(readied(), { scoring: { mode: "firstTo", wins: 5 } }),
    changeSetup(readied(), { hostOnlyPause: true }),
    chooseBoard(changeSetup(readied(), { selection: "perPlayer" }), HOST, CLASSIC),
    chooseBoard(changeSetup(readied(), { selection: "perPlayer" }), GUEST, CLASSIC),
  ];
  for (const lobby of changed) expect(readiness(lobby)).toEqual([true, false]);
});

test("a change that changes nothing keeps everyone ready", () => {
  const lobby = readied();
  expect(readiness(changeSetup(lobby, { scoring: { mode: "firstTo", wins: 3 } }))).toEqual([true, true]);
});

test("per-player selection gives each seat its own game and preset", () => {
  let lobby = changeSetup(createLobby(), { selection: "perPlayer" });
  lobby = chooseBoard(chooseBoard(lobby, HOST, CLASSIC), GUEST, MODERN);
  expect(matchSetupOf(lobby)).toEqual({ matchType: "versus", seats: [{ board: CLASSIC }, { board: MODERN }] });
});

test("shared selection gives everyone the host's choice", () => {
  let lobby = changeSetup(createLobby(), { selection: "shared" });
  lobby = chooseBoard(lobby, HOST, CLASSIC);
  expect(matchSetupOf(lobby).seats).toEqual([{ board: CLASSIC }, { board: CLASSIC }]);
  expect(() => chooseBoard(lobby, GUEST, MODERN)).toThrow(/host/);
});

test("trying shared selection doesn't lose the guest's own choice", () => {
  let lobby = chooseBoard(changeSetup(createLobby(), { selection: "perPlayer" }), GUEST, CLASSIC);
  lobby = chooseBoard(changeSetup(lobby, { selection: "shared" }), HOST, MODERN);
  expect(boardOf(changeSetup(lobby, { selection: "perPlayer" }), GUEST)).toEqual(CLASSIC);
});

test("every built game mode and preset can be chosen and played", () => {
  for (const board of builtBoards()) {
    const lobby = chooseBoard(changeSetup(createLobby(), { selection: "perPlayer" }), GUEST, board);
    expect(createMatch(matchSetupOf(lobby), 1).view(GUEST)).toMatchObject(board);
  }
});

test("any player can pause unless the host keeps pausing to themselves", () => {
  const open = createLobby();
  expect([mayPause(open, HOST), mayPause(open, GUEST)]).toEqual([true, true]);
  const restricted = changeSetup(open, { hostOnlyPause: true });
  expect([mayPause(restricted, HOST), mayPause(restricted, GUEST)]).toEqual([true, false]);
});

test("the match setup survives being saved, and nobody is ready afterwards", () => {
  let lobby = changeSetup(readied(), { selection: "perPlayer", scoring: { mode: "firstTo", wins: 5 }, hostOnlyPause: true });
  lobby = chooseBoard(chooseBoard(lobby, HOST, CLASSIC), GUEST, MODERN);
  const loaded = createLobby(readLobbySetup(JSON.parse(JSON.stringify(lobby.setup))));
  expect(loaded.setup).toEqual(lobby.setup);
  expect(readiness(loaded)).toEqual([false, false]);
});

test("a damaged or outdated saved setup falls back to defaults", () => {
  const defaults = createLobby().setup;
  for (const raw of [null, 3, "x", [], { scoring: { mode: "firstTo", wins: 0 } }, { scoring: { mode: "firstTo", wins: 1.5 } }, { boards: 4 }, {
    selection: "nobody", boards: [{ gameMode: "chess", rulePreset: "modern" }, null], hostOnlyPause: "yes",
  }]) {
    expect(readLobbySetup(raw), JSON.stringify(raw)).toEqual(defaults);
  }
  expect(readLobbySetup({ boards: [{ gameMode: "none" }, CLASSIC] }).boards).toEqual([defaults.boards[0], CLASSIC]);
});
