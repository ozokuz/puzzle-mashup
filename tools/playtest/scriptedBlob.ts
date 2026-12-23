import {
  columnHeight, isColoredBlob, pop, poppingGroups, popsAt, type BlobCells,
} from "../../src/core/blob/blobCells";
import { BLOB_HEIGHT, BLOB_SPAWN_X, BLOB_SPAWN_Y, BLOB_VISIBLE_HEIGHT, BLOB_WIDTH } from "../../src/core/blob/blobRules";
import { linkPoints } from "../../src/core/blob/blobScore";
import type { BoardView } from "../../src/core/boardView";
import { Button } from "../../src/core/buttons";
import { createStream, nextInt } from "../../src/core/random";
import type { Player } from "./players";

type Pair = readonly [pivot: number, satellite: number];

interface Placement {
  /** The pivot's column. */
  x: number;
  /** Clockwise quarter turns from the satellite above the pivot. */
  rotation: number;
}

const GIVE_UP_FRAMES = 90;
/** Chains this long are worth setting off. Shorter ones only when the board gets high. */
const GOOD_CHAIN = 3;
/** Placements worth looking at with the next pair too. */
const KEPT = 5;
const LOST = -1e9;
/** With more blobs than this on the board or on the way, clearing matters more than building. */
const ROOMY = 38;

const PLACEMENTS: readonly Placement[] = [0, 1, 2, 3].flatMap((rotation) =>
  Array.from({ length: BLOB_WIDTH }, (_, x) => ({ x, rotation })).filter(
    ({ x }) => !(rotation === 1 && x === BLOB_WIDTH - 1) && !(rotation === 3 && x === 0),
  ),
);

/**
 * A plain Blob player for playtests. It tries each placement of the falling pair and then of the next
 * one, and keeps the board on which one more blob would set off the best chain.
 */
export function scriptedBlob(spec: { mistakes: number; thinkFrames: number }, seed: number): Player {
  const random = createStream(seed);
  let target: Placement | null = null;
  let age = 0;
  let tapping = false;

  return {
    buttons(view) {
      if (!view.alive || view.falling.length === 0) {
        target = null;
        return 0;
      }
      if (!target) {
        target = nextInt(random, 100) < spec.mistakes ? PLACEMENTS[nextInt(random, PLACEMENTS.length)]! : choose(view);
        age = 0;
        tapping = false;
      }
      age++;
      if (age <= spec.thinkFrames) return 0;
      if (tapping) {
        tapping = false;
        return 0;
      }
      const button = age < GIVE_UP_FRAMES ? steer(view, target) : dropButton(view);
      tapping = button !== Button.SoftDrop;
      return button;
    },
  };
}

/** Only Modern shows a ghost, and only Modern has a hard drop. */
const dropButton = (view: BoardView) => (view.ghost.length > 0 ? Button.HardDrop : Button.SoftDrop);

function steer(view: BoardView, target: Placement): number {
  const [pivot, satellite] = view.falling as [BoardView["falling"][number], BoardView["falling"][number]];
  const dx = satellite.x - pivot.x;
  const rotation = dx === 1 ? 1 : dx === -1 ? 3 : satellite.y > pivot.y ? 0 : 2;
  if (rotation !== target.rotation) return target.rotation === 3 ? Button.RotateCcw : Button.RotateCw;
  if (pivot.x !== target.x) return pivot.x < target.x ? Button.Right : Button.Left;
  return dropButton(view);
}

function choose(view: BoardView): Placement {
  const [pivot, satellite] = view.falling;
  const now: Pair = [pivot!.tile, satellite!.tile];
  const next = view.next[0]?.cells;
  const later: Pair | null = next ? [next[0]!.tile, next[1]!.tile] : null;

  const tried = tryAll(view.cells, now, view.waitingGarbage);
  if (tried.length === 0) return PLACEMENTS[0]!;
  tried.sort((a, b) => b.score - a.score);
  if (!later) return tried[0]!.placement;
  let best = tried[0]!.placement;
  let bestScore = -Infinity;
  for (const option of tried.slice(0, KEPT)) {
    const following = tryAll(option.cells, later, 0);
    const score = option.reward + Math.max(LOST, ...following.map((f) => f.score));
    if (score > bestScore) {
      bestScore = score;
      best = option.placement;
    }
  }
  return best;
}

interface Tried {
  placement: Placement;
  cells: Uint8Array;
  /** For what it popped. */
  reward: number;
  /** The reward plus how good the board is afterwards. */
  score: number;
}

function tryAll(cells: BlobCells, pair: Pair, waitingGarbage: number): Tried[] {
  const heights = Array.from({ length: BLOB_WIDTH }, (_, x) => columnHeight(cells, x));
  const held = heights.reduce((sum, h) => sum + h, 0);
  const danger = held + waitingGarbage > ROOMY || heights[BLOB_SPAWN_X]! >= 8;
  const found: Tried[] = [];
  for (const placement of PLACEMENTS) {
    const { x, rotation } = placement;
    const other = rotation === 1 ? x + 1 : rotation === 3 ? x - 1 : x;
    if (pair[0] === pair[1] && rotation >= 2) continue; // the same as rotation 0 or 1
    if (!canReach(heights, x) || !canReach(heights, other)) continue;
    const after = Uint8Array.from(cells);
    const [first, second] = rotation === 2 ? [other, x] : [x, other];
    const [low, high] = rotation === 2 ? [pair[1], pair[0]] : pair;
    if (!drop(after, first, low) || !drop(after, second, high)) continue;
    const { links, points } = runChain(after);
    let reward = 0;
    if (danger) reward = points + (held + 2 - filled(after)) * 100;
    else if (links > 0) reward = links >= GOOD_CHAIN ? points : points - 600;
    const lost = after[BLOB_SPAWN_Y * BLOB_WIDTH + BLOB_SPAWN_X] !== 0;
    found.push({ placement, cells: after, reward, score: lost ? LOST : reward + rate(after, danger ? 0.3 : 0.8) });
  }
  return found;
}

/** Whether a pair can move sideways over to this column at the height where it appears. */
function canReach(heights: readonly number[], x: number): boolean {
  for (let at = BLOB_SPAWN_X; ; at += Math.sign(x - at)) {
    if (heights[at]! >= BLOB_VISIBLE_HEIGHT - 1) return false;
    if (at === x) return true;
  }
}

function filled(cells: Uint8Array): number {
  let count = 0;
  for (const tile of cells) if (tile !== 0) count++;
  return count;
}

function drop(cells: Uint8Array, x: number, tile: number): boolean {
  const y = columnHeight(cells, x);
  if (y >= BLOB_HEIGHT) return false;
  cells[y * BLOB_WIDTH + x] = tile;
  return true;
}

function runChain(cells: Uint8Array): { links: number; points: number } {
  let links = 0;
  let points = 0;
  for (let groups = poppingGroups(cells); groups.length > 0; groups = poppingGroups(cells)) {
    points += linkPoints(++links, groups);
    pop(cells, groups);
  }
  return { links, points };
}

/** The best chain one more pair of one color could set off, plus tidiness. */
function rate(cells: Uint8Array, patience: number): number {
  const heights = Array.from({ length: BLOB_WIDTH }, (_, x) => columnHeight(cells, x));
  let neighbors = 0;
  for (let i = 0; i < cells.length; i++) {
    const tile = cells[i]!;
    if (!isColoredBlob(tile)) continue;
    if (i % BLOB_WIDTH < BLOB_WIDTH - 1 && cells[i + 1] === tile) neighbors++;
    if (cells[i + BLOB_WIDTH] === tile) neighbors++;
  }
  let best = 0;
  for (let x = 0; x < BLOB_WIDTH; x++) {
    if (heights[x]! >= BLOB_VISIBLE_HEIGHT - 1) continue;
    for (const color of touching(cells, x, heights[x]!)) {
      const at = heights[x]! * BLOB_WIDTH + x;
      cells[at] = cells[at + BLOB_WIDTH] = color;
      // Nothing else on the board pops by itself, so the first link has to include these two.
      const trial = popsAt(cells, at) ? cells.slice() : null;
      cells[at] = cells[at + BLOB_WIDTH] = 0;
      if (!trial) continue;
      best = Math.max(best, runChain(trial).points);
    }
  }
  const average = heights.reduce((sum, h) => sum + h, 0) / BLOB_WIDTH;
  let uneven = 0;
  for (const height of heights) uneven += Math.abs(height - average);
  const crowded = Math.max(0, average - 7) * 250 + Math.max(0, heights[BLOB_SPAWN_X]! - 8) * 400;
  return best * patience + neighbors * 12 - uneven * 10 - crowded;
}

/** Colors that a blob landing here would touch. Any other color sets off nothing. */
function touching(cells: BlobCells, x: number, y: number): Set<number> {
  const at = y * BLOB_WIDTH + x;
  const beside: number[] = [];
  if (y > 0) beside.push(cells[at - BLOB_WIDTH]!);
  for (const row of [at, at + BLOB_WIDTH]) {
    if (x > 0) beside.push(cells[row - 1]!);
    if (x < BLOB_WIDTH - 1) beside.push(cells[row + 1]!);
  }
  return new Set(beside.filter((tile) => tile !== undefined && isColoredBlob(tile)));
}
