import type { BoardView } from "../../core/boardView";
import { isVirus } from "../../core/capsule/capsuleCells";
import { isLoose } from "../../core/fusion/fusionCells";
import type { BoardGame } from "../../core/gameModes";
import { Tile } from "../../core/tiles";

/** What the music should be like now. */
export interface MusicMood {
  /** From 0, calm, to 1. */
  danger: number;
}

/** How much of the visible board is full when danger begins, and when it can't get worse. */
const CALM_UP_TO = 0.5;
const WORST_FROM = 0.9;

/**
 * Follows the boards that the players at this computer see: `people` are their seats. Whoever is in most
 * danger counts. Without anyone, someone watches, and every board counts. Null without a board.
 */
export function musicMood(views: readonly BoardView[], people: readonly number[]): MusicMood | null {
  const own = people.length > 0 ? people.flatMap((seat) => views[seat] ?? []) : views;
  if (own.length === 0) return null;
  return { danger: Math.max(...own.map(dangerOf)) };
}

/** In Swap only the active board counts, because nothing can end the round on the others until they are back. */
function dangerOf(view: BoardView): number {
  if (!view.alive) return 0;
  const full = (stackHeight(view) + landingRows(view)) / view.visibleHeight;
  return Math.min(1, Math.max(0, (full - CALM_UP_TO) / (WORST_FROM - CALM_UP_TO)));
}

/**
 * Rows up to the first empty one above everything that never falls. Whatever is above that is still
 * falling. Empty rows further down don't matter, because viruses stay above them and hold up others.
 */
function stackHeight({ gameMode, cells, width, height }: BoardView): number {
  const stays = STAYS[gameMode];
  let y = stays ? Math.floor(cells.findLastIndex(stays) / width) + 1 : 0;
  while (y < height && cells.subarray(y * width, (y + 1) * width).some((tile) => tile !== Tile.Empty)) y++;
  return y;
}

/** The tiles that stay where they are with nothing below them. In Fusion that includes Tetra blocks. */
const STAYS: Partial<Record<BoardGame, (tile: number) => boolean>> = {
  capsule: isVirus,
  fusion: (tile) => tile !== Tile.Empty && !isLoose(tile),
};

/** How many rows the garbage about to land will fill. A Tetra row counts as whole, though it has a hole. */
function landingRows({ gameMode, incoming, width }: BoardView): number {
  let rows = 0;
  for (const { onTheWay, shape } of incoming) {
    if (onTheWay) continue;
    // A row of viruses rises under the stack, so it lifts all of it, however few there are.
    if (gameMode === "capsule" && shape.cells.some(({ tile }) => isVirus(tile))) {
      rows += shape.height;
      continue;
    }
    const filled = Array<number>(shape.height).fill(0);
    for (const { y } of shape.cells) filled[y]!++;
    for (const cells of filled) rows += cells >= width - 1 ? 1 : cells / width;
  }
  return rows;
}
