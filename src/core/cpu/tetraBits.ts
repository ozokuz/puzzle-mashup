// Tetra boards as one bit mask per row, bottom row first, for CPUs that look at very many of them.
import { TETRA_HEIGHT, TETRA_WIDTH } from "../tetra/tetraRules";

/** One orientation of a piece. */
export interface Shape {
  rotation: number;
  /** For recognising it on the board. */
  text: string;
  isT: boolean;
  width: number;
  height: number;
  /** Bit masks from its bottom row up, at column 0. */
  rows: number[];
  /** The lowest cell of each of its columns. */
  bottoms: number[];
}

export const FULL_ROW = (1 << TETRA_WIDTH) - 1;
/** Rows 21 and 22, columns 4 to 7: where pieces appear. */
const SPAWN_ROW = TETRA_HEIGHT - 2;
const SPAWN_MASK = 0b1111000;

export const BIT_COUNT = Uint8Array.from({ length: 1 << (TETRA_WIDTH + 2) }, (_, n) => {
  let count = 0;
  for (let rest = n; rest > 0; rest >>= 1) count += rest & 1;
  return count;
});

/** The board at hand. Reused for all of them. */
export const scratch = new Uint16Array(TETRA_HEIGHT);
/** Of the board's columns, once measured. */
export const heights = new Uint8Array(TETRA_WIDTH);
/** The empty cells of each row that have a block above them, once measured. */
export const holes = new Uint16Array(TETRA_HEIGHT);

export function measureHeights(rows: Uint16Array): void {
  heights.fill(0);
  let seen = 0;
  for (let y = TETRA_HEIGHT - 1; y >= 0 && seen !== FULL_ROW; y--) {
    const fresh = rows[y]! & ~seen;
    if (fresh === 0) continue;
    for (let x = 0; x < TETRA_WIDTH; x++) if (fresh & (1 << x)) heights[x] = y + 1;
    seen |= fresh;
  }
}

/** Measures `holes` in the rows of `scratch` below `top`, and counts them. Blocks from there up don't cover any. */
export function measureHoles(top: number): number {
  let covered = 0;
  let count = 0;
  for (let y = top - 1; y >= 0; y--) {
    covered |= scratch[y]!;
    const open = covered & ~scratch[y]!;
    holes[y] = open;
    count += BIT_COUNT[open]!;
  }
  return count;
}

/** Puts the shape into `scratch` and removes full rows. Returns the lines cleared. */
export function place(rows: Uint16Array, shape: Shape, column: number, row: number): number {
  scratch.set(rows);
  for (let y = 0; y < shape.height; y++) scratch[row + y]! |= shape.rows[y]! << column;
  return removeFullRows();
}

/** Lets the rows of `scratch` above a full one move down. Returns how many were full. */
export function removeFullRows(): number {
  let to = 0;
  for (let y = 0; y < TETRA_HEIGHT; y++) {
    const row = scratch[y]!;
    if (row !== FULL_ROW) scratch[to++] = row;
  }
  const lines = TETRA_HEIGHT - to;
  while (to < TETRA_HEIGHT) scratch[to++] = 0;
  return lines;
}

/** Lands garbage rows below `scratch`, the first one highest. False means blocks are pushed out at the top. */
export function landRows(rows: readonly number[]): boolean {
  const count = rows.length;
  for (let y = TETRA_HEIGHT - count; y < TETRA_HEIGHT; y++) if (scratch[y] !== 0) return false;
  scratch.copyWithin(count, 0);
  for (let i = 0; i < count; i++) scratch[count - 1 - i] = rows[i]!;
  return true;
}

/** Whether the next piece has no room in `scratch`. */
export function spawnBlocked(): boolean {
  return ((scratch[SPAWN_ROW]! | scratch[SPAWN_ROW + 1]!) & SPAWN_MASK) !== 0;
}

/** The row with a filled cell for each wall, so it is two bits wider. */
export const withWalls = (row: number) => (row << 1) | 1 | (1 << (TETRA_WIDTH + 1));

/** How often filled and empty cells change along a row from `withWalls`. */
export const rowChangesIn = (walled: number) => BIT_COUNT[(walled ^ (walled >> 1)) & ((1 << (TETRA_WIDTH + 1)) - 1)]!;
