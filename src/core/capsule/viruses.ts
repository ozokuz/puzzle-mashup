import { nextInt, type RandomStream } from "../random";
import { Tile } from "../tiles";
import { CAPSULE_COLORS, capsuleTile, colorOf, Form, type CapsuleCells } from "./capsuleCells";
import { CAPSULE_HEIGHT, CAPSULE_VISIBLE_HEIGHT, CAPSULE_WIDTH, RAISED_VIRUSES, STARTING_VIRUSES, VIRUS_ROWS } from "./capsuleRules";

const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

function colorAt(cells: number[], x: number, y: number): number {
  if (x < 0 || x >= CAPSULE_WIDTH || y < 0 || y >= CAPSULE_VISIBLE_HEIGHT) return -1;
  const tile = cells[y * CAPSULE_WIDTH + x]!;
  return tile === Tile.Empty ? -1 : colorOf(tile);
}

/** The original's rule: the same color never two cells away in a straight line, so no three ever line up. */
function hasTwin(cells: number[], x: number, y: number, color: number): boolean {
  return DIRECTIONS.some(([dx, dy]) => colorAt(cells, x + dx * 2, y + dy * 2) === color);
}

/** Whether this color here would finish a line. */
function completesLine(cells: number[], x: number, y: number, color: number): boolean {
  const run = (dx: number, dy: number) => {
    let length = 0;
    while (colorAt(cells, x + dx * (length + 1), y + dy * (length + 1)) === color) length++;
    return length;
  };
  return run(1, 0) + run(-1, 0) >= 3 || run(0, 1) + run(0, -1) >= 3;
}

/** 4 viruses of each color in the bottom rows of an empty board. */
export function placeStartingViruses(cells: number[], stream: RandomStream): void {
  const area = CAPSULE_WIDTH * VIRUS_ROWS;
  for (let i = 0; i < STARTING_VIRUSES; i++) {
    const color = i % CAPSULE_COLORS;
    // At most 11 cells are taken and 12 more are ruled out, so one of the 48 always fits.
    for (let at = nextInt(stream, area); ; at = (at + 1) % area) {
      const [x, y] = [at % CAPSULE_WIDTH, Math.floor(at / CAPSULE_WIDTH)];
      if (cells[at] !== Tile.Empty || hasTwin(cells, x, y, color)) continue;
      cells[at] = capsuleTile(color, Form.Virus);
      break;
    }
  }
}

/** Fills the empty bottom row after a raise. Returns the number of viruses. */
export function placeRaisedViruses(cells: number[], stream: RandomStream): number {
  const wanted = RAISED_VIRUSES + nextInt(stream, 2);
  const columns = Array.from({ length: CAPSULE_WIDTH }, (_, x) => x);
  let placed = 0;
  while (placed < wanted && columns.length > 0) {
    const x = columns.splice(nextInt(stream, columns.length), 1)[0]!;
    const first = nextInt(stream, CAPSULE_COLORS);
    const colors = [0, 1, 2].map((i) => (first + i) % CAPSULE_COLORS).filter((color) => !completesLine(cells, x, 0, color));
    const color = colors.find((own) => !hasTwin(cells, x, 0, own)) ?? colors[0];
    if (color === undefined) continue;
    cells[x] = capsuleTile(color, Form.Virus);
    placed++;
  }
  return placed;
}

/** Whether moving the stack up pushes nothing past the top. */
export function canShiftUp(cells: CapsuleCells): boolean {
  for (let at = CAPSULE_WIDTH * (CAPSULE_HEIGHT - 1); at < CAPSULE_WIDTH * CAPSULE_HEIGHT; at++) if (cells[at] !== Tile.Empty) return false;
  return true;
}

/** Moves every row up and leaves the bottom one empty. Only if `canShiftUp`. */
export function shiftUp(cells: CapsuleCells): void {
  cells.copyWithin(CAPSULE_WIDTH, 0, CAPSULE_WIDTH * (CAPSULE_HEIGHT - 1));
  cells.fill(Tile.Empty, 0, CAPSULE_WIDTH);
}
