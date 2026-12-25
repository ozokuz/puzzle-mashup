import type { PlacedTile } from "./boardView";
import { Tile } from "./tiles";

/** A tile where it has come to rest. */
export interface FallenTile extends PlacedTile {
  /** The row it was in before. The board's height or more if it came in from above. */
  from: number;
}

/**
 * What fell between two moments of a board, so that people can be shown it. What disappeared meanwhile must be gone from
 * `before` already. Nothing overtakes anything in its own column, so the order in a column says which tile is which.
 * Tiles in the `placed` cells of `before` count even if they stayed there.
 */
export function fallsBetween(before: readonly number[], after: readonly number[], width: number, placed: readonly PlacedTile[] = []): FallenTile[] {
  const fallen: FallenTile[] = [];
  const height = after.length / width;
  for (let x = 0; x < width; x++) {
    let from = 0;
    for (let y = 0; y < height; y++) {
      const tile = after[y * width + x]!;
      if (tile === Tile.Empty) continue;
      while (from < height && before[from * width + x] === Tile.Empty) from++;
      if (from !== y || placed.some((cell) => cell.x === x && cell.y === y)) fallen.push({ x, y, tile, from });
      from++;
    }
  }
  return fallen;
}

/** Two falls in a row as one. */
export function joinFalls(first: readonly FallenTile[], second: readonly FallenTile[]): FallenTile[] {
  const isAt = (x: number, y: number) => (tile: FallenTile) => tile.x === x && tile.y === y;
  const stayed = first.filter(({ x, y }) => !second.some((later) => later.x === x && (later.from === y || later.y === y)));
  return [...stayed, ...second.map((tile) => ({ ...tile, from: first.find(isAt(tile.x, tile.from))?.from ?? tile.from }))];
}

/** A board without these tiles. */
export function without(cells: readonly number[], gone: readonly PlacedTile[], width: number): number[] {
  const left = [...cells];
  for (const { x, y } of gone) left[y * width + x] = Tile.Empty;
  return left;
}
