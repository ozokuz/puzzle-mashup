import type { BoardView } from "../../core/boardView";

/** Per column, how many rows up the highest block is. */
export function columnTops({ width, cells }: Pick<BoardView, "width" | "cells">): number[] {
  const tops = Array.from({ length: width }, () => 0);
  for (let i = cells.length - 1, open = width; i >= 0 && open > 0; i--) {
    const x = i % width;
    if (cells[i] === 0 || tops[x] !== 0) continue;
    tops[x] = Math.floor(i / width) + 1;
    open--;
  }
  return tops;
}
