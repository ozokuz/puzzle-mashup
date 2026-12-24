import { expect, test } from "vitest";
import { musicMood } from "../../src/app/sound/musicMood";
import type { BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { createMatch } from "../../src/core/match";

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
