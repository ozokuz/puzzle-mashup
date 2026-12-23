import type { BoardView } from "../../src/core/boardView";
import { Button } from "../../src/core/buttons";
import { isPanel } from "../../src/core/panel/panelCells";
import { createStream, nextInt } from "../../src/core/random";
import type { Player } from "./players";

interface Spot {
  x: number;
  y: number;
}

/** The left cell of every swap that is possible now. */
function swapsOf({ width, visibleHeight, cells, clearing }: BoardView): Spot[] {
  const busy = new Set(clearing.map(({ x, y }) => y * width + x));
  const isFree = (at: number) => (cells[at] === 0 || isPanel(cells[at]!)) && !busy.has(at);
  const spots: Spot[] = [];
  for (let y = 0; y < visibleHeight; y++) {
    for (let x = 0; x < width - 1; x++) {
      const at = y * width + x;
      if (cells[at] !== cells[at + 1] && isFree(at) && isFree(at + 1)) spots.push({ x, y });
    }
  }
  return spots;
}

/** How close the board is to clearing after a swap: equal neighbors in columns, lines, and flat ground. */
function rate({ width, height, cells: now }: BoardView, { x, y }: Spot): number {
  const cells = now.slice();
  const at = y * width + x;
  [cells[at], cells[at + 1]] = [cells[at + 1]!, cells[at]!];
  for (let i = width; i < cells.length; i++) {
    if (!isPanel(cells[i]!)) continue;
    let to = i;
    while (to >= width && cells[to - width] === 0) to -= width;
    if (to !== i) [cells[to], cells[i]] = [cells[i]!, 0];
  }
  let score = 0;
  for (let i = 0; i < cells.length; i++) {
    const tile = cells[i]!;
    if (!isPanel(tile)) continue;
    const row = Math.floor(i / width);
    score -= row;
    for (const step of i % width < width - 1 ? [1, width] : [width]) {
      if (cells[i + step] !== tile) continue;
      score += step === 1 ? 2 : 3;
      const isLine = (step === width || i % width < width - 2) && row < height - 1 && cells[i + 2 * step] === tile;
      if (isLine) score += 60;
    }
  }
  return score;
}

/** A plain Panel player for playtests. It makes the swap that brings most equal panels together, one at a time. */
export function scriptedPanel(spec: { mistakes: number; thinkFrames: number }, seed: number): Player {
  const random = createStream(seed);
  let target: Spot | null = null;
  let wait = spec.thinkFrames;
  let tapping = false;
  return {
    buttons(view) {
      if (!view.alive || --wait > 0) return 0;
      // Every press is let go for a frame.
      tapping = !tapping;
      if (!tapping) return 0;
      if (!target) {
        const spots = swapsOf(view);
        if (spots.length === 0) return 0;
        // The swap it has just made would undo itself, so it needs something better than now.
        const best = spots.map((spot) => ({ spot, score: rate(view, spot) })).sort((a, b) => b.score - a.score)[0]!;
        target = nextInt(random, 100) < spec.mistakes || nextInt(random, 8) === 0 ? spots[nextInt(random, spots.length)]! : best.spot;
      }
      const { x, y } = view.cursor!;
      // The stack may rise on the way, which only makes the swap a different one.
      if (x !== target.x) return x < target.x ? Button.Right : Button.Left;
      if (y !== target.y) return y < target.y ? Button.Up : Button.SoftDrop;
      target = null;
      wait = spec.thinkFrames;
      return Button.Swap;
    },
  };
}
