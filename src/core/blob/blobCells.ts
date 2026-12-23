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

/** Drops everything to the bottom of its own column. */
export function settle(cells: BlobCells): void {
  for (let x = 0; x < BLOB_WIDTH; x++) {
    let to = x;
    for (let from = x; from < cells.length; from += BLOB_WIDTH) {
      const tile = cells[from]!;
      if (tile === Tile.Empty) continue;
      cells[from] = Tile.Empty;
      cells[to] = tile;
      to += BLOB_WIDTH;
    }
  }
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

/** Every group in the visible rows that is large enough to pop. */
export function poppingGroups(cells: BlobCells): BlobGroup[] {
  const groups: BlobGroup[] = [];
  const seen = new Uint8Array(VISIBLE_CELLS);
  for (let start = 0; start < VISIBLE_CELLS; start++) {
    const tile = cells[start]!;
    if (seen[start] || !isColoredBlob(tile)) continue;
    const group = [start];
    seen[start] = 1;
    for (let i = 0; i < group.length; i++) {
      eachNeighbor(group[i]!, (n) => {
        if (seen[n] || cells[n] !== tile) return;
        seen[n] = 1;
        group.push(n);
      });
    }
    if (group.length >= GROUP_SIZE) groups.push({ tile, cells: group });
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

/** Removes the groups and the garbage beside them, then lets the rest fall. Returns the garbage removed. */
export function pop(cells: BlobCells, groups: readonly BlobGroup[]): number {
  const garbage = garbageBeside(cells, groups);
  for (const at of garbage) cells[at] = Tile.Empty;
  for (const group of groups) for (const at of group.cells) cells[at] = Tile.Empty;
  settle(cells);
  return garbage.length;
}
