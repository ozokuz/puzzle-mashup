import type { BoardView, PlacedTile } from "../../src/core/boardView";
import { Button } from "../../src/core/buttons";
import { createStream, nextInt } from "../../src/core/random";
import { TETRA_PIECES } from "../../src/core/tetra/tetraPieces";
import type { Player } from "./players";

type Cells = readonly (readonly [number, number])[];

interface Placement {
  hold: boolean;
  rotation: number;
  /** The turned piece's cells from its own bottom left, as text. */
  shape: string;
  /** Leftmost column. */
  column: number;
  score: number;
}

/** After this long without placing the piece, drop it where it is. */
const GIVE_UP_FRAMES = 90;

/**
 * A plain Tetra player for playtests: it tries every straight drop of the falling piece, and of the
 * hold swap, and takes the one that leaves the tidiest board. It never spins or tucks on purpose.
 */
export function scriptedTetra(spec: { mistakes: number; thinkFrames: number }, seed: number): Player {
  const random = createStream(seed);
  let target: Placement | null = null;
  let age = 0;
  let tapping = false;

  return {
    buttons(view, events) {
      if (!view.alive) return 0;
      if (events.some((e) => e.type === "pieceLocked" || e.type === "pieceHeld")) target = null;
      // While rows clear.
      if (view.falling.length === 0) return 0;
      if (!target) {
        const options = placements(view);
        target =
          nextInt(random, 100) < spec.mistakes
            ? options[nextInt(random, options.length)]!
            : options.reduce((best, option) => (option.score > best.score ? option : best));
        age = 0;
        tapping = false;
      }
      age++;
      if (age <= spec.thinkFrames) return 0;
      if (tapping) {
        tapping = false;
        return 0;
      }
      const drop = view.hold ? Button.HardDrop : Button.SoftDrop;
      const column = Math.min(...view.falling.map((c) => c.x));
      let button: number = drop;
      if (age < GIVE_UP_FRAMES) {
        if (target.hold) button = Button.Hold;
        else if (shapeOf(view.falling) !== target.shape) button = target.rotation === 3 ? Button.RotateCcw : Button.RotateCw;
        else if (column !== target.column) button = column < target.column ? Button.Right : Button.Left;
      }
      tapping = button !== Button.SoftDrop;
      return button;
    },
  };
}

function shapeOf(cells: readonly PlacedTile[]): string {
  return shapeText(cells.map(({ x, y }) => [x, y]));
}

function shapeText(cells: Cells): string {
  const left = Math.min(...cells.map(([x]) => x));
  const bottom = Math.min(...cells.map(([, y]) => y));
  return cells
    .map(([x, y]) => `${x - left},${y - bottom}`)
    .sort()
    .join(" ");
}

function placements(view: BoardView): Placement[] {
  const heights = columnHeights(view);
  const found = placementsOf(view, heights, view.falling[0]!.tile, false);
  if (view.hold?.available) {
    const swap = view.hold.piece ?? view.next[0];
    if (swap) found.push(...placementsOf(view, heights, swap.cells[0]!.tile, true));
  }
  return found;
}

function placementsOf(view: BoardView, heights: readonly number[], tile: number, hold: boolean): Placement[] {
  const found: Placement[] = [];
  const seen = new Set<string>();
  TETRA_PIECES.find((p) => p.tile === tile)!.rotations.forEach((cells, rotation) => {
    const shape = shapeText(cells);
    if (seen.has(shape)) return;
    seen.add(shape);
    const left = Math.min(...cells.map(([x]) => x));
    const bottom = Math.min(...cells.map(([, y]) => y));
    const own = cells.map(([x, y]) => [x - left, y - bottom] as const);
    const width = Math.max(...own.map(([x]) => x)) + 1;
    for (let column = 0; column + width <= view.width; column++) {
      found.push({ hold, rotation, shape, column, score: score(view, heights, own, column) });
    }
  });
  return found;
}

function columnHeights({ width, height, cells }: BoardView): number[] {
  return Array.from({ length: width }, (_, x) => {
    let y = height;
    while (y > 0 && cells[(y - 1) * width + x] === 0) y--;
    return y;
  });
}

/**
 * Drops the shape straight down and rates what is left. Weights are the well-known El-Tetris ones.
 * Playtests spend most of their time here, so it is plain loops.
 */
function score(view: BoardView, heights: readonly number[], shape: Cells, column: number): number {
  const { width, height } = view;
  let row = 0;
  let top = 0;
  for (const [x, y] of shape) {
    row = Math.max(row, heights[column + x]! - y);
    top = Math.max(top, y);
  }
  if (row + top >= height) return -Infinity;

  const board = view.cells.slice();
  for (const [x, y] of shape) board[(row + y) * width + column + x] = 1;
  // Clears full lines, and counts where rows change between filled and empty. Walls are filled.
  let kept = 0;
  let rowChanges = 0;
  for (let y = 0; y < height; y++) {
    let blocks = 0;
    let changes = 0;
    let filled = true;
    for (let x = 0; x < width; x++) {
      const next = board[y * width + x] !== 0;
      if (next) blocks++;
      if (next !== filled) changes++;
      filled = next;
    }
    if (blocks === width) continue;
    if (!filled) changes++;
    if (blocks > 0) rowChanges += changes;
    if (kept !== y) board.copyWithin(kept * width, y * width, (y + 1) * width);
    kept++;
  }
  const lines = height - kept;
  board.fill(0, kept * width);

  let columnChanges = 0;
  let holes = 0;
  let wells = 0;
  for (let x = 0; x < width; x++) {
    let covered = false;
    let depth = 0;
    for (let y = height - 1; y >= 0; y--) {
      const at = y * width + x;
      const here = board[at] !== 0;
      if (here !== (y === 0 || board[at - width] !== 0)) columnChanges++;
      if (here) covered = true;
      else if (covered) holes++;
      const inWell = !here && (x === 0 || board[at - 1] !== 0) && (x === width - 1 || board[at + 1] !== 0);
      depth = inWell ? depth + 1 : 0;
      wells += depth;
    }
  }
  const landing = row + top / 2;
  return -4.5 * landing + 3.4 * lines - 3.2 * rowChanges - 9.3 * columnChanges - 7.9 * holes - 3.4 * wells;
}
