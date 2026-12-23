import { Tile } from "../tiles";
import { BLOB_HEIGHT, BLOB_VISIBLE_HEIGHT, BLOB_WIDTH } from "./blobRules";

/**
 * What locked blobs do by themselves: fall, connect and pop. Cells are tiles, bottom row first.
 * Players that plan ahead use these too.
 */
export type BlobCells = number[] | Uint8Array;

export interface BlobGroup {
  tile: number;
  /** Indexes into the cells. */
  cells: number[];
}

const GROUP_SIZE = 4;
const VISIBLE_CELLS = BLOB_WIDTH * BLOB_VISIBLE_HEIGHT;

export function isColoredBlob(tile: number): boolean {
  return tile >= Tile.BlobRed && tile <= Tile.BlobPurple;
}

/** Drops everything to the bottom of its own column. Returns where the tiles that fell are now. */
export function settle(cells: BlobCells): number[] {
  const fallen: number[] = [];
  for (let x = 0; x < BLOB_WIDTH; x++) {
    let to = x;
    for (let from = x; from < cells.length; from += BLOB_WIDTH) {
      const tile = cells[from]!;
      if (tile === Tile.Empty) continue;
      cells[from] = Tile.Empty;
      cells[to] = tile;
      if (from !== to) fallen.push(to);
      to += BLOB_WIDTH;
    }
  }
  return fallen;
}

/** The lowest free row of a settled column. A full column gives the board's height. */
export function columnHeight(cells: BlobCells, x: number): number {
  let y = 0;
  while (y < BLOB_HEIGHT && cells[y * BLOB_WIDTH + x] !== Tile.Empty) y++;
  return y;
}

/** Calls `visit` with each cell beside this one that takes part in matching. The hidden row doesn't. */
function eachNeighbor(at: number, visit: (neighbor: number) => void): void {
  const x = at % BLOB_WIDTH;
  if (x > 0) visit(at - 1);
  if (x < BLOB_WIDTH - 1) visit(at + 1);
  if (at >= BLOB_WIDTH) visit(at - BLOB_WIDTH);
  if (at + BLOB_WIDTH < VISIBLE_CELLS) visit(at + BLOB_WIDTH);
}

/** Working memory for the searches below, reused because planning players run them constantly. */
const seen = new Uint8Array(VISIBLE_CELLS);
const found = new Uint8Array(VISIBLE_CELLS);

/** Collects the connected blobs of one color around this cell into `found`. Returns how many. */
function search(cells: BlobCells, start: number): number {
  const tile = cells[start]!;
  let count = 1;
  found[0] = start;
  seen[start] = 1;
  for (let i = 0; i < count; i++) {
    const at = found[i]!;
    const x = at % BLOB_WIDTH;
    if (x > 0 && cells[at - 1] === tile && !seen[at - 1]) count = add(at - 1, count);
    if (x < BLOB_WIDTH - 1 && cells[at + 1] === tile && !seen[at + 1]) count = add(at + 1, count);
    const below = at - BLOB_WIDTH;
    if (below >= 0 && cells[below] === tile && !seen[below]) count = add(below, count);
    const above = at + BLOB_WIDTH;
    if (above < VISIBLE_CELLS && cells[above] === tile && !seen[above]) count = add(above, count);
  }
  return count;
}

function add(at: number, count: number): number {
  seen[at] = 1;
  found[count] = at;
  return count + 1;
}

/** Whether the blob here is part of a group that pops. */
export function popsAt(cells: BlobCells, at: number): boolean {
  if (at >= VISIBLE_CELLS || !isColoredBlob(cells[at]!)) return false;
  seen.fill(0);
  return search(cells, at) >= GROUP_SIZE;
}

const EVERYWHERE: readonly number[] = Array.from({ length: VISIBLE_CELLS }, (_, at) => at);

/**
 * Every group in the visible rows that is large enough to pop. `among` limits it to groups with one of these
 * cells. On a board that was at rest, the cells where something has just landed are enough.
 */
export function poppingGroups(cells: BlobCells, among = EVERYWHERE): BlobGroup[] {
  const groups: BlobGroup[] = [];
  seen.fill(0);
  for (const start of among) {
    if (start >= VISIBLE_CELLS || seen[start]) continue;
    const tile = cells[start]!;
    if (!isColoredBlob(tile)) continue;
    const count = search(cells, start);
    if (count >= GROUP_SIZE) groups.push({ tile, cells: Array.from(found.subarray(0, count)) });
  }
  return groups;
}

/** Garbage beside these groups, each piece once. */
export function garbageBeside(cells: BlobCells, groups: readonly BlobGroup[]): number[] {
  const beside = new Set<number>();
  for (const group of groups) {
    for (const at of group.cells) {
      eachNeighbor(at, (n) => {
        if (cells[n] === Tile.BlobGarbage) beside.add(n);
      });
    }
  }
  return [...beside];
}

/** Removes the groups and the garbage beside them, then lets the rest fall. Returns how much garbage that was, and where tiles fell to. */
export function pop(cells: BlobCells, groups: readonly BlobGroup[]): { garbage: number; fallen: number[] } {
  const garbage = garbageBeside(cells, groups);
  for (const at of garbage) cells[at] = Tile.Empty;
  for (const group of groups) for (const at of group.cells) cells[at] = Tile.Empty;
  return { garbage: garbage.length, fallen: settle(cells) };
}
