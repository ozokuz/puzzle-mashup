import {
  columnHeight, isColoredBlob, pop, poppingGroups, popsAt, type BlobCells,
} from "../blob/blobCells";
import { BLOB_HEIGHT, BLOB_SPAWN_X, BLOB_SPAWN_Y, BLOB_VISIBLE_HEIGHT, BLOB_WIDTH } from "../blob/blobRules";
import { linkPoints } from "../blob/blobScore";
import type { BoardView, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { beamSearch, type Candidate } from "./beamSearch";
import type { CpuSkill } from "./levels";
import { hold, newPieceInPlay, tap, WAIT, type CpuPlanner } from "./planner";

type Pair = readonly [pivot: number, satellite: number];

interface Placement {
  /** The pivot's column. */
  x: number;
  /** Clockwise quarter turns from the satellite above the pivot. */
  rotation: number;
}

interface Node {
  cells: Uint8Array;
  /** Earned by the pops so far. */
  gained: number;
}

/** How a level judges boards. */
interface Taste {
  /** Values a board by the chain it could set off. Without it, a CPU only gathers colors and pops them. */
  seesChains: boolean;
  /** Garbage that lands unless it is cancelled. */
  waiting: number;
}

const LOST = -1e9;
/** More presses than any placement needs. The pair must be stuck, so drop it. */
const STUCK_PRESSES = 12;
/** With more blobs than this on the board or on the way, clearing matters more than building. */
const ROOMY = 38;
const HIGH_SPAWN_COLUMN = 8;
/** Setting off a chain shorter than this costs `SHORT_CHAIN_COST` points. */
const GOOD_CHAIN = 3;
const SHORT_CHAIN_COST = 600;

const PLACEMENTS: readonly Placement[] = [0, 1, 2, 3].flatMap((rotation) =>
  Array.from({ length: BLOB_WIDTH }, (_, x) => ({ x, rotation })).filter(
    ({ x }) => !(rotation === 1 && x === BLOB_WIDTH - 1) && !(rotation === 3 && x === 0),
  ),
);

const heightsOf = (cells: BlobCells) => Array.from({ length: BLOB_WIDTH }, (_, x) => columnHeight(cells, x));

/** Whether a pair can move over to this column at the height where it appears. */
function canReach(heights: readonly number[], x: number): boolean {
  for (let at = BLOB_SPAWN_X; ; at += Math.sign(x - at)) {
    if (heights[at]! >= BLOB_SPAWN_Y) return false;
    if (at === x) return true;
  }
}

/** Puts both blobs down and sets off what they make. Null if they have no room. */
function place(cells: Uint8Array, [pivot, satellite]: Pair, { x, rotation }: Placement): { after: Uint8Array; links: number; points: number } | null {
  const other = rotation === 1 ? x + 1 : rotation === 3 ? x - 1 : x;
  const after = cells.slice();
  let pops = false;
  const drops = rotation === 2 ? [[other, satellite], [x, pivot]] : [[x, pivot], [other, satellite]];
  for (const [column, tile] of drops) {
    const y = columnHeight(after, column!);
    if (y >= BLOB_HEIGHT) return null;
    after[y * BLOB_WIDTH + column!] = tile!;
    pops ||= popsAt(after, y * BLOB_WIDTH + column!);
  }
  // The board was at rest before, so only these two can set anything off.
  return { after, ...(pops ? runChain(after) : { links: 0, points: 0 }) };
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

function expand(node: Node, pair: Pair | undefined, taste: Taste): Candidate<Placement, Node>[] {
  const found: Candidate<Placement, Node>[] = [];
  if (!pair) return found;
  const heights = heightsOf(node.cells);
  const blobs = heights.reduce((sum, height) => sum + height, 0);
  const danger = blobs + taste.waiting > ROOMY || heights[BLOB_SPAWN_X]! >= HIGH_SPAWN_COLUMN;
  for (const plan of PLACEMENTS) {
    if (pair[0] === pair[1] && plan.rotation >= 2) continue; // the same as rotation 0 or 1
    const other = plan.rotation === 1 ? plan.x + 1 : plan.rotation === 3 ? plan.x - 1 : plan.x;
    if (!canReach(heights, plan.x) || !canReach(heights, other)) continue;
    const placed = place(node.cells, pair, plan);
    if (!placed) continue;
    const { after, links, points } = placed;
    let earned = 0;
    if (danger) earned = points + (blobs + 2 - heightsOf(after).reduce((sum, height) => sum + height, 0)) * 100;
    else if (links > 0) earned = taste.seesChains && links < GOOD_CHAIN ? points - SHORT_CHAIN_COST : points;
    const gained = node.gained + earned;
    const lost = after[BLOB_SPAWN_Y * BLOB_WIDTH + BLOB_SPAWN_X] !== 0;
    found.push({
      plan,
      score: lost ? LOST : gained + rate(after, danger, taste.seesChains),
      open: () => ({ cells: after, gained }),
    });
  }
  return found;
}

/** Points for a tidy board with blobs of one color together, and for the best chain it is ready for. */
function rate(cells: Uint8Array, danger: boolean, seesChains: boolean): number {
  const heights = heightsOf(cells);
  let neighbors = 0;
  for (let at = 0; at < cells.length; at++) {
    const tile = cells[at]!;
    if (!isColoredBlob(tile)) continue;
    if (at % BLOB_WIDTH < BLOB_WIDTH - 1 && cells[at + 1] === tile) neighbors++;
    if (cells[at + BLOB_WIDTH] === tile) neighbors++;
  }
  const total = heights.reduce((sum, height) => sum + height, 0);
  // In sixths of a row, to stay with integers.
  const uneven = heights.reduce((sum, height) => sum + Math.abs(height * BLOB_WIDTH - total), 0);
  const crowded = Math.max(0, total - 42) * 42 + Math.max(0, heights[BLOB_SPAWN_X]! - 8) * 400;
  const chain = seesChains ? Math.floor((bestChain(cells, heights) * (danger ? 3 : 8)) / 10) : 0;
  return chain + neighbors * 12 - Math.floor((uneven * 10) / 6) - crowded;
}

/** Points of the best chain that two more blobs of one color could set off. */
function bestChain(cells: Uint8Array, heights: readonly number[]): number {
  let best = 0;
  for (let x = 0; x < BLOB_WIDTH; x++) {
    if (heights[x]! >= BLOB_VISIBLE_HEIGHT - 1) continue;
    const at = heights[x]! * BLOB_WIDTH + x;
    for (const color of touching(cells, x, at)) {
      cells[at] = cells[at + BLOB_WIDTH] = color;
      // Nothing else on the board pops by itself, so the first link has to include these two.
      const trial = popsAt(cells, at) ? cells.slice() : null;
      cells[at] = cells[at + BLOB_WIDTH] = 0;
      if (trial) best = Math.max(best, runChain(trial).points);
    }
  }
  return best;
}

/** Colors that a blob landing here would touch. Any other color sets off nothing. */
function touching(cells: Uint8Array, x: number, at: number): Set<number> {
  const colors = new Set<number>();
  const add = (tile: number | undefined) => {
    if (tile !== undefined && isColoredBlob(tile)) colors.add(tile);
  };
  if (at >= BLOB_WIDTH) add(cells[at - BLOB_WIDTH]);
  for (const row of [at, at + BLOB_WIDTH]) {
    if (x > 0) add(cells[row - 1]);
    if (x < BLOB_WIDTH - 1) add(cells[row + 1]);
  }
  return colors;
}

const pairOf = ([pivot, satellite]: readonly PlacedTile[]): Pair => [pivot!.tile, satellite!.tile];

function rotationOf([pivot, satellite]: readonly PlacedTile[]): number {
  const dx = satellite!.x - pivot!.x;
  return dx === 1 ? 1 : dx === -1 ? 3 : satellite!.y > pivot!.y ? 0 : 2;
}

/** Builds chains if it looks ahead at all, and pops what it can if it doesn't. */
export const blobPlanner: CpuPlanner<Placement> = {
  decides: newPieceInPlay,
  search(view: BoardView, skill: CpuSkill, report) {
    const pairs = [pairOf(view.falling), ...view.next.map(({ cells }) => pairOf(cells))];
    const root: Node = { cells: view.cells.slice(), gained: 0 };
    // Garbage lands after the first pair that pops nothing, so it only counts at first.
    return beamSearch(
      root, skill,
      (node, depth) => expand(node, pairs[depth], { seesChains: skill.lookAhead > 1, waiting: depth === 0 ? view.waitingGarbage : 0 }),
      report,
    );
  },
  steer(view, plan, presses) {
    if (view.falling.length === 0) return WAIT;
    // Only rules with a hard drop show a ghost.
    const drop = view.ghost.length > 0 ? tap(Button.HardDrop) : hold(Button.SoftDrop);
    if (presses >= STUCK_PRESSES) return drop;
    if (rotationOf(view.falling) !== plan.rotation) return tap(plan.rotation === 3 ? Button.RotateCcw : Button.RotateCw);
    const { x } = view.falling[0]!;
    if (x !== plan.x) return tap(x < plan.x ? Button.Right : Button.Left);
    return drop;
  },
  describe: ({ x, rotation }) => ({ kind: "place", first: null, x, rotation }),
};
