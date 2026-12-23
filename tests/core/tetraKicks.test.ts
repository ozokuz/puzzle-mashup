// SRS kicks, from the Tetris Wiki page GDD 13 names. Offsets are x right, y up; states are 0, R, 2, L.
import { expect, test } from "vitest";
import { restoreMatch } from "../../src/core/match";
import { Button, SoloDriver } from "../support/drive";

type Offsets = [number, number][];

const JLSTZ: Record<string, Offsets> = {
  "0R": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  R0: [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  R2: [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "2R": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "2L": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  L2: [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  L0: [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "0L": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const I: Record<string, Offsets> = {
  "0R": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  R0: [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  R2: [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  "2R": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "2L": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  L2: [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  L0: [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "0L": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};
const STATES = "0R2L";
const WIDTH = 10;

/** A piece in the middle of a board where only `open` cells are empty. Uses the save format to get it there. */
function boxedIn(letter: string, state: number, open: string[] | null): SoloDriver {
  const d = new SoloDriver({ rows: [], pieces: letter }, 1, "modern");
  const saved = d.match.save();
  const board = saved.state.round.seats[0]!.board as {
    cells: number[];
    falling: { rotation: number; x: number; y: number };
  };
  Object.assign(board.falling, { rotation: state, x: 3, y: 8 });
  if (open) board.cells = board.cells.map((_, i) => (open.includes(`${i % WIDTH},${Math.floor(i / WIDTH)}`) ? 0 : 8));
  (d as { match: unknown }).match = restoreMatch(saved);
  return d;
}

const shifted = (cells: string[], [dx, dy]: [number, number]) =>
  cells.map((cell) => cell.split(",").map(Number)).map(([x, y]) => `${x! + dx},${y! + dy}`).sort();

test.each(["J", "L", "S", "T", "Z", "I"])("%s uses each SRS kick in order", (letter) => {
  for (const [turn, offsets] of Object.entries(letter === "I" ? I : JLSTZ)) {
    const from = STATES.indexOf(turn[0]!);
    const to = STATES.indexOf(turn[1]!);
    const button = (to - from + 4) % 4 === 1 ? Button.RotateCw : Button.RotateCcw;
    const before = boxedIn(letter, from, null).falling;
    const after = boxedIn(letter, to, null).falling;
    offsets.forEach((offset) => {
      const open = [...before, ...shifted(after, offset)];
      // Room made for this kick can also make room for an earlier one, which then wins.
      const first = offsets.find((o) => shifted(after, o).every((cell) => open.includes(cell)))!;
      const d = boxedIn(letter, from, open).frames(1, button);
      expect(d.falling, `${turn} by ${offset}`).toEqual(shifted(after, first));
    });
    expect(boxedIn(letter, from, before).frames(1, button).falling, `${turn} with no room`).toEqual(before);
  }
});

test("a half turn happens in one press, and kicks off the floor when it has to", () => {
  const open = new SoloDriver({ rows: [], pieces: "T" }, 1, "modern").tap(Button.Rotate180);
  expect(open.falling).toEqual(["3,20", "4,19", "4,20", "5,20"]);
  const floor = new SoloDriver({ rows: [], pieces: "T" }, 1, "modern").lowerTo(0).tap(Button.Rotate180);
  expect(floor.falling).toEqual(["3,1", "4,0", "4,1", "5,1"]);
});

test("a T-spin mini double sends 1 row", () => {
  // The T lies under an overhang no piece could drop past, so it is put there. A kick lifts it into the slot.
  const rows = ["####.#####", "###..#####", "##...#####"];
  const d = new SoloDriver({ rows, pieces: "T" }, 1, "modern");
  const saved = d.match.save();
  const board = saved.state.round.seats[0]!.board as { falling: { x: number; y: number } };
  Object.assign(board.falling, { x: 2, y: -1 });
  (d as { match: unknown }).match = restoreMatch(saved);
  expect(d.falling).toEqual(["2,0", "3,0", "3,1", "4,0"]);
  d.frames(1, Button.RotateCcw).frames(1).frames(1, Button.HardDrop);
  expect(d.of("linesCleared")).toMatchObject([{ lines: 2, spin: "mini" }]);
  expect(d.sent).toBe(6);
});
