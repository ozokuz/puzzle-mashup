// Inspecting works for every game, and the round stays the one that the playtest plays.
import { describe, expect, test } from "vitest";
import { builtBoards, describeBoard, fusionBoards, type BoardSetup } from "../../src/core/board";
import { restoreMatch } from "../../src/core/match";
import { decisionsOf } from "../../tools/inspect/decisions";
import { caseMoment, describeMoment } from "../../tools/inspect/moment";
import { playRound } from "../../tools/playtest/playRound";
import { swapping } from "../../tools/playtest/plans";
import { boardsFor } from "../../tools/playtest/swapSets";
import { blobPanel, cpu, duel } from "../support/inspect";

const all: BoardSetup[] = [...builtBoards(), blobPanel, fusionBoards().at(-1)!];

describe.each(all.map((board) => ({ board, name: describeBoard(board) })))("$name", ({ board }) => {
  // Level 3 swaps, holds and looks ahead. Level 2 is quick enough to reach the end of a round.
  test("inspecting a round changes nothing", () => {
    const options = { frameLimit: 8000 };
    for (const level of [2, 3] as const) {
      const test = duel(board, cpu(level), cpu(1));
      const played = playRound(test, 5, options);
      const inspected = decisionsOf(test, 5, options.frameLimit);
      expect(inspected.checksum).toBe(played.checksum);
      expect(inspected.frames).toBe(played.frames);
      expect(inspected.records.length).toBeGreaterThan(20);
    }
  });

  test("one frame shows the boards that the CPUs saw, and the full state", () => {
    const test = duel(board, cpu(3), cpu(1));
    const moment = caseMoment(test, 5, 900);
    if (moment.ended) throw new Error("ended early");
    expect(moment.saved.state.round.frame).toBe(900);
    // The same position, reached without inspecting.
    expect(restoreMatch(moment.saved).checksum()).toBe(playRound(test, 5, { frameLimit: 900 }).checksum);
    const text = describeMoment(moment);
    expect(text).toContain(`seat 1: ${describeBoard(board)}, CPU level 3`);
    expect(text).toContain(`seat 2: ${describeBoard(board)}, CPU level 1`);
    expect(text.match(/^latest decision, frame \d+/gm)).toHaveLength(2);
  });
});

describe("Swap", () => {
  const boards = boardsFor(["tetra", "blob", "panel"], 0);
  const test_ = swapping([boards, boards], 10, "CPU level 3", cpu(3), 1);

  test("inspecting a round changes nothing, and each decision names the game it was for", () => {
    const played = playRound(test_, 5, { frameLimit: 2000 });
    const { checksum, records } = decisionsOf(test_, 5, 2000);
    expect(checksum).toBe(played.checksum);
    const games = boards.map(describeBoard);
    for (const { game, frame, followed } of records) {
      expect(game, `frame ${frame}`).toBe(games[Math.floor(frame / 600) % 3]);
      expect(followed.chainLinks === null).toBe(game.startsWith("tetra"));
    }
    expect(new Set(records.map(({ game }) => game))).toEqual(new Set(games));
  });

  test("a frame shows all boards, the active one first, and when the next swap is", () => {
    const moment = caseMoment(test_, 5, 700);
    if (moment.ended) throw new Error("ended early");
    const text = describeMoment(moment);
    expect(text).toContain(`seat 1: ${boards.map(describeBoard).join(" + ")}, CPU level 3`);
    for (const game of ["tetra", "blob", "panel"]) expect(text).toMatch(new RegExp(`^${game}: `, "m"));
    expect(text).toContain("board 2 of 3, blob modern, is active. Swap in 500 frames");
    expect(text.indexOf("board 3 of 3, panel")).toBeLessThan(text.indexOf("board 1 of 3, tetra"));
  });
});
