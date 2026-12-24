// GDD 4.2: each player's games for Swap, or one selection for everyone, and the interval.
import { describe, expect, test } from "vitest";
import { createMatch } from "../../../src/core/match";
import {
  addSeat, boardsOfSeat, changeSetup, chooseBoard, createLobby, matchSetupOf, readLobbySetup, setReady, type GameChoice, type SwapChoice,
} from "../../../src/core/room/lobby";
import { changeSwapBoard, playLater, SWAP_INTERVALS, swapOptions } from "../../../src/core/room/swapChoice";
import { DEFAULT_TUNING } from "../../../src/core/tuning";

const game = (gameMode: GameChoice["gameMode"], rulePreset: GameChoice["rulePreset"] = "modern"): GameChoice => ({ gameMode, rulePreset });
const boards = (...list: GameChoice[]): SwapChoice => ({ boards: list });
const names = (choice: SwapChoice) => choice.boards.map((board) => board.gameMode);
const swapLobby = () => changeSetup(createLobby(), { matchType: "swap" });

const FIRST = boards(game("panel", "classic"), game("tetra"));
const SECOND = boards(game("blob"), game("capsule", "classic"), game("panel"), game("tetra", "classic"));

test("each player has their own games in their own order, and the round gets them with the interval", () => {
  let lobby = chooseBoard(chooseBoard(swapLobby(), 0, FIRST), 1, SECOND);
  expect(matchSetupOf(lobby).swapFrames, "the default is 30 seconds").toBe(1800);
  lobby = changeSetup(lobby, { swapSeconds: 10 });
  expect(matchSetupOf(lobby)).toEqual({
    matchType: "swap", tuning: DEFAULT_TUNING, swapFrames: 600,
    seats: [FIRST, SECOND].map(({ boards: [board, ...otherBoards] }) => ({ board, otherBoards })),
  });
  expect(createMatch(matchSetupOf(lobby), 1).view(1).swap!.others.map((view) => view.gameMode)).toEqual(["capsule", "panel", "tetra"]);
  expect(boardsOfSeat(lobby, 1)).toEqual(SECOND.boards);
});

test("one selection for everyone counts for CPUs and guests too, and nobody's own is lost", () => {
  let lobby = addSeat(addSeat(chooseBoard(swapLobby(), 1, SECOND), 3), null, 1);
  lobby = chooseBoard(changeSetup(lobby, { selection: "shared" }), "shared", FIRST);
  expect(lobby.seats.map((_, seat) => boardsOfSeat(lobby, seat))).toEqual(Array(4).fill(FIRST.boards));
  expect(boardsOfSeat(changeSetup(lobby, { selection: "perPlayer" }), 1)).toEqual(SECOND.boards);
});

test("the games and the interval survive being saved, and other match types keep their choices", () => {
  const versus = chooseBoard(createLobby(), 0, game("capsule"));
  const { setup } = changeSetup(chooseBoard(changeSetup(versus, { matchType: "swap" }), 0, SECOND), { swapSeconds: 120 });
  expect(readLobbySetup(JSON.parse(JSON.stringify(setup)))).toEqual(setup);
  expect(boardsOfSeat(changeSetup(createLobby(setup), { matchType: "versus" }), 0)).toEqual([game("capsule")]);
});

test("changing games or the interval clears the guests' readiness", () => {
  const ready = setReady(setReady(swapLobby(), 0, true), 1, true);
  for (const lobby of [chooseBoard(ready, 0, FIRST), changeSetup(ready, { swapSeconds: 60 })]) expect(lobby.seats.map((seat) => seat.ready)).toEqual([true, false]);
});

test.each([
  ["one game", [game("tetra")]],
  ["five", [game("tetra"), game("blob"), game("capsule"), game("panel"), game("tetra")]],
  ["one twice", [game("tetra"), game("tetra", "classic")]],
  ["Fusion", [game("tetra"), { gameMode: "fusion", games: ["tetra", "blob"] }]],
  ["no list", "tetra"],
])("%s can't be read as a choice for Swap", (_, list) => {
  const setup = { ...swapLobby().setup, shared: { swap: { boards: list } } };
  expect(readLobbySetup(setup).shared.swap).toEqual(swapLobby().setup.shared.swap);
});

test("only 10 to 120 seconds can be read", () => {
  expect([SWAP_INTERVALS[0], SWAP_INTERVALS.at(-1)]).toEqual([10, 120]);
  for (const swapSeconds of [9, 121, 0, "30", null, 10.5]) expect(readLobbySetup({ ...swapLobby().setup, swapSeconds }).swapSeconds).toBe(30);
});

test("a choice of another match type is refused", () => {
  expect(() => chooseBoard(swapLobby(), 0, game("tetra"))).toThrow(/swap/);
  expect(() => chooseBoard(createLobby(), 0, FIRST)).toThrow(/versus/);
});

describe("picking games one place at a time", () => {
  test("a place offers only games that no other place has, and only later places can be empty", () => {
    expect(swapOptions(SECOND, 0)).toEqual([null, game("blob", "classic"), game("blob")]);
    expect(swapOptions(FIRST, 0)).not.toContain(null);
    expect(new Set(swapOptions(FIRST, 0).map((option) => option?.gameMode))).toEqual(new Set(["blob", "capsule", "panel"]));
  });

  test("going around a place meets every game that is free and comes back", () => {
    for (const place of [0, 1]) {
      const met = [FIRST];
      for (let i = 0; i < swapOptions(FIRST, place).length; i++) met.push(changeSwapBoard(met.at(-1)!, place, 1));
      expect(met.at(-1)).toEqual(FIRST);
      const kinds = (options: unknown[]) => new Set(options.map((option) => JSON.stringify(option)));
      expect(kinds(met.map((choice) => choice.boards[place]))).toEqual(kinds(swapOptions(FIRST, place)));
    }
  });

  test("the empty place after the last game adds one, and a game can be taken out again", () => {
    const three = changeSwapBoard(FIRST, 2, 1);
    expect(names(three)).toHaveLength(3);
    expect(changeSwapBoard(three, 2, -1)).toEqual(FIRST);
    expect(names(changeSwapBoard(SECOND, 1, -1)), "classic is the first preset").toEqual(["blob", "panel", "tetra"]);
  });

  test("any order can be reached by playing games later", () => {
    const seen = new Set<string>([names(SECOND).join()]);
    const open = [SECOND];
    for (let now = open.pop(); now; now = open.pop()) {
      for (const place of [0, 1, 2, 3]) {
        const next = playLater(now, place);
        if (seen.has(names(next).join())) continue;
        seen.add(names(next).join());
        open.push(next);
      }
    }
    expect(seen.size).toBe(24);
    expect(names(playLater(SECOND, 3)), "the last goes to the front").toEqual(["tetra", "blob", "capsule", "panel"]);
  });
});
