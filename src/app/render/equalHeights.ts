import type { BoardSize } from "./boardLayout";

/** Boards of different games at pixels per cell that make their visible parts equally high, or nearly so. */
export interface EqualBoards {
  /** Pixels per cell. */
  cellOf(board: BoardSize): number;
  /** In pixels: the highest visible part and the lowest one, what hidden rows need above the highest one on the same floor, and the widest board. */
  visible: number;
  least: number;
  hidden: number;
  width: number;
  largestCell: number;
}

/** What is kept of the size at least where that brings the heights closer together. */
const LEAST_PART = 0.75;

/**
 * Every set of equally high boards for some games, from 1 pixel per cell up. Cells are whole pixels, so few heights suit
 * every game exactly: 20, 16 and 12 rows are all 240 pixels high, and in between they differ by a few pixels.
 */
export class EqualHeights {
  private readonly sets: EqualBoards[] = [];
  private readonly closest = new Map<string, EqualBoards>();
  private tried = 0;

  constructor(private readonly kinds: readonly BoardSize[]) {}

  /** The largest set that `fits`, or the smallest of all if none does. A set that is larger in any way must not fit where a smaller one doesn't. */
  largest(fits: (set: EqualBoards) => boolean, leastPart = LEAST_PART): EqualBoards {
    let [low, high] = [0, 1];
    while (fits(this.at(high))) [low, high] = [high, high * 2];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (fits(this.at(middle))) low = middle;
      else high = middle;
    }
    const key = `${low} ${leastPart}`;
    if (!this.closest.has(key)) this.closest.set(key, this.closestUpTo(low, leastPart));
    return this.closest.get(key)!;
  }

  /** The first one down whose heights differ by less than a row of the smallest cells. Where cells are too few pixels for that, the closest. */
  private closestUpTo(index: number, leastPart: number): EqualBoards {
    const from = this.at(index);
    let best = from;
    for (let i = index; i >= 0 && this.at(i).visible >= from.visible * leastPart; i--) {
      const set = this.at(i);
      if (set.visible - set.least < Math.min(...this.kinds.map(set.cellOf))) return set;
      if (set.visible - set.least < best.visible - best.least) best = set;
    }
    return best;
  }

  private at(index: number): EqualBoards {
    while (this.sets.length <= index) {
      this.tried++;
      const cells = this.kinds.map(({ visibleHeight }) => Math.max(1, Math.round(this.tried / visibleHeight)));
      const last = this.sets.at(-1);
      if (last && this.kinds.every((board, i) => last.cellOf(board) === cells[i])) continue;
      const pixels = (size: (board: BoardSize) => number) => this.kinds.map((board, i) => size(board) * cells[i]!);
      const heights = pixels(({ visibleHeight }) => visibleHeight);
      const cellByRows = new Map(this.kinds.map(({ visibleHeight }, i) => [visibleHeight, cells[i]!]));
      this.sets.push({
        cellOf: ({ visibleHeight }) => cellByRows.get(visibleHeight)!,
        visible: Math.max(...heights),
        least: Math.min(...heights),
        hidden: Math.max(...pixels(({ height }) => height)) - Math.max(...heights),
        width: Math.max(...pixels(({ width }) => width)),
        largestCell: Math.max(...cells),
      });
    }
    return this.sets[index]!;
  }
}

const known = new Map<string, EqualHeights>();

/** The same games always share one, because a layout asks thousands of times. */
export function equalHeights(boards: readonly BoardSize[]): EqualHeights {
  const kinds = [...new Map(boards.map((board) => [`${board.width} ${board.height} ${board.visibleHeight}`, board])).entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  const key = kinds.map(([name]) => name).join();
  if (!known.has(key)) known.set(key, new EqualHeights(kinds.map(([, { width, height, visibleHeight }]) => ({ width, height, visibleHeight }))));
  return known.get(key)!;
}
