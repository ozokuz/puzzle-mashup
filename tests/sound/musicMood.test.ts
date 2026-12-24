import { describe, expect, test } from "vitest";
import { musicMood, tracksOf } from "../../src/app/sound/musicMood";
import type { BoardSetup, GameBoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { capsuleTile, Form } from "../../src/core/capsule/capsuleCells";
import { GARBAGE_ROW_UNITS } from "../../src/core/capsule/capsuleRules";
import { createMatch } from "../../src/core/match";
import { game, SwapDriver } from "../support/swap";

/** What a player sees at the start of a round, with garbage that is ready or still on the way. */
function view(board: BoardSetup, garbage: { units: number; onTheWay: boolean } | null = null): BoardView {
  const match = createMatch({ matchType: board.gameMode === "fusion" ? "fusion" : "versus", seats: [{ board }] }, 1);
  match.step([0], garbage ? [{ seat: 0, units: garbage.units, frame: 0, readyFrame: garbage.onTheWay ? 99 : 0 }] : []);
  return match.view(0);
}

/** A Tetra board filled up to a height, with one hole per row. */
const tetra = (rows: number): BoardSetup =>
  ({ gameMode: "tetra", rulePreset: "modern", start: { rows: Array<string>(rows).fill("####.#####"), pieces: "TOSZ" } });
const blob = (rows: number): BoardSetup =>
  ({ gameMode: "blob", rulePreset: "modern", start: { rows: Array.from({ length: rows }, (_, i) => (i % 2 ? "RGBYPR" : "GBYPRG")), pieces: "RGBY" } });

test("a low stack is calm, a stack near the top is all danger, and it grows in between", () => {
  const danger = (rows: number) => musicMood([view(tetra(rows))], [0])!.danger;
  expect(danger(0)).toBe(0);
  expect(danger(8)).toBe(0);
  expect(danger(13)).toBeGreaterThan(0);
  expect(danger(15)).toBeGreaterThan(danger(13));
  expect(danger(15)).toBeLessThan(1);
  expect(danger(19)).toBe(1);
});

test("every game starts a round calmly", () => {
  for (const gameMode of ["tetra", "blob", "capsule", "panel"] as const) {
    for (const rulePreset of ["classic", "modern"] as const) {
      expect(musicMood([view({ gameMode, rulePreset })], [0])).toEqual({ track: gameMode, danger: 0 });
    }
  }
  expect(musicMood([view({ gameMode: "fusion", games: ["tetra", "blob", "capsule", "panel"] })], [0])!.danger).toBe(0);
});

test("garbage about to land counts like the rows it will add, and garbage on the way doesn't yet", () => {
  const danger = (units: number, onTheWay: boolean) => musicMood([view(tetra(10), { units, onTheWay })], [0])!.danger;
  expect(danger(5 * 6, true)).toBe(musicMood([view(tetra(10))], [0])!.danger);
  // Six units are a Tetra row.
  expect(danger(5 * 6, false)).toBeCloseTo(musicMood([view(tetra(15))], [0])!.danger);
});

test("tiles still in the air above the stack are no danger", () => {
  const falling = view(tetra(3));
  falling.cells.fill(1, 18 * falling.width, 19 * falling.width);
  expect(musicMood([falling], [0])!.danger).toBe(0);
});

/** A board of either game that knows viruses. Rows are written top first; capital letters are viruses. */
const capsule = (rows: string[]): BoardSetup => ({ gameMode: "capsule", rulePreset: "modern", start: { rows, pieces: "RYBY" } });
const fusion = (rows: string[]): BoardSetup => ({ gameMode: "fusion", games: ["tetra", "capsule"], start: { rows, pieces: "O O O" } });

test("a virus row that rises under a Capsule board counts as a whole row, however few viruses it has", () => {
  const viruses = (height: number) => capsule(Array.from({ length: height }, (_, i) => (i % 2 ? "R......." : "B.......")));
  const danger = (height: number, rows = 0) =>
    musicMood([view(viruses(height), rows > 0 ? { units: rows * GARBAGE_ROW_UNITS, onTheWay: false } : null)], [0])!.danger;
  expect(danger(12)).toBeGreaterThan(danger(10));
  expect(danger(10, 2)).toBeCloseTo(danger(12));
});

describe.each([
  { name: "Capsule", board: capsule, half: "r" },
  { name: "Fusion", board: fusion, half: "u" },
])("$name's viruses never fall, so an empty row below them changes nothing", ({ board, half }) => {
  /** Viruses in every row up to a height, except in one row. */
  const viruses = (height: number, emptyRow?: number) =>
    Array.from({ length: height }, (_, i) => (height - i === emptyRow ? "........" : i % 2 ? "R......." : "B......."));
  const danger = (rows: string[]) => musicMood([view(board(rows))], [0])!.danger;

  test("viruses above an empty row are as dangerous as without it", () => {
    // 14 of the 16 rows.
    expect(danger(viruses(14))).toBeCloseTo(0.9375);
    expect(danger(viruses(14, 7))).toBeCloseTo(0.9375);
  });

  test("halves that rest on such a virus count too", () => {
    const loaded = [...Array<string>(2).fill(`${half}.......`), ...viruses(12, 7)];
    expect(danger(loaded)).toBeCloseTo(0.9375);
  });

  test("halves in the air above it don't", () => {
    const falling = view(board(viruses(10, 7)));
    const calm = musicMood([falling], [0])!.danger;
    falling.cells[13 * falling.width] = capsuleTile(0, Form.Single);
    expect(musicMood([falling], [0])!.danger).toBe(calm);
  });
});

test("Tetra blocks in Fusion stay where they are too when what held them up is gone", () => {
  const rows = Array.from({ length: 14 }, (_, i) => (i === 7 ? "........" : "OO......"));
  expect(musicMood([view(fusion(rows))], [0])!.danger).toBeCloseTo(0.9375);
});

test("the first local player's game picks the track, and whoever is in most danger the intensity", () => {
  const views = [view(blob(11)), view(tetra(2)), view(blob(9))];
  const alone = musicMood([view(blob(9))], [0])!.danger;
  expect(alone).toBeGreaterThan(0);
  // Seat 0 belongs to someone at another computer.
  expect(musicMood(views, [1, 2])).toEqual({ track: "tetra", danger: alone });
  expect(musicMood(views, [2, 1])).toEqual({ track: "blob", danger: alone });
});

test("a player who has topped out is in no danger any more, but the first one's track goes on", () => {
  const views = [{ ...view(tetra(19)), alive: false }, view(blob(2))];
  expect(musicMood(views, [0, 1])).toEqual({ track: "tetra", danger: 0 });
});

test("whoever only watches hears the first board's track, and the danger of all", () => {
  expect(musicMood([view(blob(2)), view(tetra(19))], [])).toEqual({ track: "blob", danger: 1 });
});

test("in Fusion the first chosen game picks the track", () => {
  expect(musicMood([view({ gameMode: "fusion", games: ["blob", "panel"] })], [0])!.track).toBe("blob");
  expect(musicMood([view({ gameMode: "fusion", games: ["capsule", "panel"] })], [0])!.track).toBe("capsule");
});

test("without a board there is nothing to follow", () => {
  expect(musicMood([], [0])).toBeNull();
});

/** A Swap round of one seat on a turn, from 0. */
const swapView = (boards: readonly GameBoardSetup[], turn = 0): BoardView => new SwapDriver([boards]).swapNow(turn).frames(1).view();

test("in Swap the first local player's active game picks the track, back and forth", () => {
  const own = [game("tetra"), game("blob")];
  const other = [game("panel"), game("capsule"), game("tetra")];
  const tracks = [0, 1, 2].map((turn) => musicMood([swapView(other, turn), swapView(own, turn)], [1, 0])!.track);
  expect(tracks).toEqual(["tetra", "blob", "tetra"]);
});

test("in Swap only the active board counts for danger", () => {
  const boards = [game("tetra", Array<string>(19).fill("####.#####")), game("blob")];
  expect(musicMood([swapView(boards, 0)], [0])!.danger).toBe(1);
  expect(musicMood([swapView(boards, 1)], [0])).toEqual({ track: "blob", danger: 0 });
});

test("the tracks a round will need are those of every game that people here play, the soonest first", () => {
  const first = swapView([game("blob"), game("panel"), game("tetra")], 1);
  const second = swapView([game("capsule"), game("blob")], 1);
  expect(tracksOf([second, first], [1, 0])).toEqual(["panel", "tetra", "blob", "capsule"]);
  expect(tracksOf([second, first], [1])).toEqual(["panel", "tetra", "blob"]);
  expect(tracksOf([view(tetra(2)), view(blob(2))], [1])).toEqual(["blob"]);
  // Whoever only watches hears the first board.
  expect(tracksOf([second, first], [])).toEqual(["blob", "capsule"]);
  expect(tracksOf([], [])).toEqual([]);
});
