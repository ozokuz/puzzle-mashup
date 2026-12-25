import type { BoardView } from "../../core/boardView";
import { isVirus } from "../../core/capsule/capsuleCells";
import { UNITS_PER_ROW } from "../../core/garbage";

/** Garbage that lands together. */
interface WaitingRows {
  /** How many rows it will fill. Pieces that fall one by one count as parts of a row. */
  rows: number;
  /** Otherwise it lands at the next chance. */
  onTheWay: boolean;
}

/** All waiting garbage of a board as rows, the next to land first. */
export function garbageRows({ gameMode, width, incoming, waitingGarbage, waitingFraction }: BoardView): WaitingRows[] {
  const all = incoming.map(({ units, onTheWay, shape }): WaitingRows => {
    const fallsInPieces = gameMode === "blob" || gameMode === "fusion" || (gameMode === "capsule" && !shape.cells.some(({ tile }) => isVirus(tile)));
    return { rows: fallsInPieces ? units / width : shape.height, onTheWay };
  });
  // After a swap it can be less than a unit. How much less can't be seen in a bar anyway.
  if (waitingFraction) return [{ rows: 0, onTheWay: true }];
  // Too little for any shape, such as part of a Tetra row. It can't land before more has come.
  const rest = waitingGarbage - incoming.reduce((sum, { units }) => sum + units, 0);
  return rest > 0 ? [...all, { rows: rest / UNITS_PER_ROW, onTheWay: true }] : all;
}

/** Between attacks, in pixels. Small ones are at least so high, or nobody would see them. */
const GAP = 3;
const LEAST_HEIGHT = 3;

interface GarbageBar {
  /** In pixels, `bottom` from the board's floor up. */
  parts: { bottom: number; height: number; onTheWay: boolean }[];
  /** What didn't fit under the top of the board. */
  moreRows: number;
}

/** The bar beside a board with this many pixels per cell. A row of it is level with a row of the board. */
export function barParts(view: BoardView, cell: number): GarbageBar {
  const top = view.visibleHeight * cell;
  const gap = Math.min(GAP, Math.max(1, Math.round(cell / 6)));
  const bar: GarbageBar = { parts: [], moreRows: 0 };
  let bottom = 0;
  let hidden = 0;
  for (const { rows, onTheWay } of garbageRows(view)) {
    const full = Math.max(rows * cell, LEAST_HEIGHT + gap);
    const height = Math.min(full - gap, top - bottom);
    if (height >= LEAST_HEIGHT) bar.parts.push({ bottom, height, onTheWay });
    hidden += Math.max(0, Math.min(rows, (bottom + full - top) / cell));
    bottom += full;
  }
  // Cells are whole, but parts of rows are not exact.
  bar.moreRows = Math.max(0, Math.ceil(hidden - 0.001));
  return bar;
}
