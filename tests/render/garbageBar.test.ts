// GDD 7: waiting garbage is a bar as high as the rows it will fill, in the order in which it lands.
import { describe, expect, test } from "vitest";
import { barParts, garbageRows } from "../../src/app/render/garbageBar";
import type { BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import type { GameMode } from "../../src/core/gameModes";
import { createMatch } from "../../src/core/match";
import { CALM } from "../support/panel";
import { game, SwapDriver } from "../support/swap";

const FUSION: BoardSetup = { gameMode: "fusion", games: ["tetra", "blob"] };
const single = (gameMode: GameMode): BoardSetup => ({ gameMode, rulePreset: "modern" });

/** The board of a player who has been sent these attacks, in units and frames of travel. */
function sent(board: BoardSetup, ...attacks: [units: number, travel: number][]): BoardView {
  const seats = [{ board }, { board: structuredClone(board) }];
  const match = createMatch({ matchType: board.gameMode === "fusion" ? "fusion" : "versus", seats }, 7);
  match.step([], attacks.map(([units, travel]) => ({ seat: 0, units, frame: 0, readyFrame: travel })));
  return match.view(0);
}
/** Rows, and whether they are still on the way, the next to land first. */
const bar = (view: BoardView) => garbageRows(view).map(({ rows, onTheWay }) => [rows, onTheWay ? "blue" : "orange"]);
const LATER = 1000;

describe("its height is what the garbage will fill on the receiver's board", () => {
  test("two Tetra rows, and four more on the way", () => {
    expect(bar(sent(single("tetra"), [12, 0], [24, LATER]))).toEqual([[2, "orange"], [4, "blue"]]);
  });
  test("what lands first is at the bottom, whatever came first", () => {
    expect(bar(sent(single("tetra"), [24, LATER], [12, 0]))).toEqual([[2, "orange"], [4, "blue"]]);
  });
  test("nine nuisance blobs fill a row and a half", () => {
    expect(bar(sent(single("blob"), [9, 0], [3, LATER]))).toEqual([[1.5, "orange"], [0.5, "blue"]]);
  });
  test("Capsule gets four halves, then a row of viruses that lifts everything, and so on", () => {
    expect(bar(sent(single("capsule"), [16, LATER]))).toEqual([[0.5, "blue"], [1, "blue"], [0.5, "blue"]]);
  });
  test("a block of Panel garbage, and a narrower one on it", () => {
    expect(bar(sent(single("panel"), [15, LATER]))).toEqual([[3, "blue"]]);
  });
  test("twelve tiles fill a row and a half in Fusion", () => {
    expect(bar(sent(FUSION, [12, 0], [4, LATER]))).toEqual([[1.5, "orange"], [0.5, "blue"]]);
  });
  test("nothing waits: no bar", () => {
    for (const board of [...(["tetra", "blob", "capsule", "panel"] as const).map(single), FUSION]) expect(bar(sent(board))).toEqual([]);
  });
});

test("too little for any shape shows as the part of a row that it is, after all that can land", () => {
  expect(bar(sent(single("tetra"), [3, 0]))).toEqual([[0.5, "blue"]]);
  expect(bar(sent(single("panel"), [2, 0]))).toEqual([[1 / 3, "blue"]]);
  expect(bar(sent(single("tetra"), [15, 0]))).toEqual([[2, "orange"], [0.5, "blue"]]);
});

test("right after a swap it is the garbage of the new board", () => {
  const boards = [game("tetra", [], "OOOOOOOO"), game("blob", [], "RGBYRGBYRGBY"), game("capsule", [], "RYBYRYBYRYBY"), game("panel", ["RGBYRG"], CALM)];
  const d = new SwapDriver([boards, boards]);
  // A quad's 24 units are worth 24, 8, 18 and 6 on these boards.
  d.match.step([], [{ seat: 0, from: 1, fromBoard: 0, forBoard: 0, units: 24, frame: d.match.roundFrame, readyFrame: 100_000, attack: { units: 24, growth: 1000 } }]);
  const turns = [0, 1, 2, 3, 4].map((turn) => bar((turn === 0 ? d : d.swapNow(turn).frames(1)).view()));
  expect(turns.map((parts) => parts.reduce((sum, [rows]) => sum + (rows as number), 0))).toEqual([4, 8 / 6, 0.5 + 1 + 0.5 + 2 / 8, 1, 4]);
});

describe("on the screen", () => {
  const parts = (attacks: [number, number][], cell = 40) => barParts(sent(single("tetra"), ...attacks), cell);

  test("each attack is as high as its rows, less a gap over it", () => {
    expect(parts([[12, 0], [24, LATER]])).toEqual({ parts: [{ bottom: 0, height: 77, onTheWay: false }, { bottom: 80, height: 157, onTheWay: true }], moreRows: 0 });
  });
  test("one unit still shows, on the smallest board with a bar too", () => {
    for (const cell of [10, 40]) expect(parts([[1, 0]], cell).parts[0]!.height).toBeGreaterThanOrEqual(3);
  });
  test("a bar that is taller than the board stops at its top, and the rest is a number", () => {
    // 25 rows on a board with 20.
    const { parts: shown, moreRows } = parts([[60, 0], [90, LATER]]);
    expect(moreRows).toBe(5);
    expect(shown.at(-1)!.bottom + shown.at(-1)!.height).toBe(20 * 40);
    // Attacks that would begin above the board only count.
    expect(parts([[120, 0], [6, LATER], [6, LATER]])).toMatchObject({ parts: [{ bottom: 0 }], moreRows: 2 });
  });
  test("a part of a row that is left over counts as one", () => {
    expect(parts([[120, 0], [3, 0]]).moreRows).toBe(1);
  });
});
