import { TETRA_HEIGHT, TETRA_VISIBLE_HEIGHT, TETRA_WIDTH } from "../tetra/tetraRules";
import {
  BIT_COUNT, FULL_ROW, heights, holes, measureHeights, measureHoles, removeFullRows, rowChangesIn, scratch, spawnBlocked, withWalls,
} from "./tetraBits";

export const LOST = -1_000_000;

/** The column left open for quads. */
const WELL = TETRA_WIDTH - 1;
const WELL_BIT = 1 << WELL;
/** With the stack and the waiting rows above this height, tidying up matters more than quads. */
export const SAFE_HEIGHT = 10;

/** For levels 1 to 3. El-Tetris weights in twentieths. The attack and well values are this game's own. */
export const WEIGHTS = {
  landing: -45,
  rowChange: -64,
  columnChange: -186,
  hole: -158,
  well: -68,
  line: 68,
  attackUnit: 45,
  /** For a line that doesn't help towards an attack, while the board is safe. */
  wastedLine: -160,
  /** For a block in the well while the board is safe. */
  blockedWell: -170,
};

/**
 * What levels 4 and 5 play for, in points: quads, with a well that is kept open and a clean stack beside it.
 * Under pressure they clear whatever makes room.
 */
export const TACTICS = {
  /** With the stack and the waiting rows up to this height, there is time to wait for a quad. Less while garbage shows. */
  safeHeight: { calm: 14, attacked: 8 },
  /** For clearing 0 to 4 lines, on top of what they send. */
  clear: {
    calm: [0, -400, -400, -300, 300],
    attacked: [0, -180, -170, -140, 300],
    danger: [0, 60, 100, 170, 300],
  },
  attackUnit: 8,
  /** For clearing 0 to 3 lines with a T-spin, in any situation. */
  tSpin: [0, 0, 400, 500],
  /** For a T that clears nothing with a T-spin. */
  wastedT: -120,
  /** For every row that a piece is lowered through before a slide or a turn, because that takes time. */
  slowRow: -2,
  /** For a slot where a T would clear 0 to 2 lines with a T-spin, on top of how the board looks after it. */
  slot: [0, 60, 220],
  /** What a unit loses for every piece that comes first. */
  laterUnit: 2,
  /** For a back-to-back streak that is still going. */
  streak: 18,
  /** What each piece is worth to other plans, in attack units. A perfect clear or a combo has to send more. */
  usualUnits: 4,
  /** How many attack units either has to send beyond that, for the tidy stack it uses up. A combo in a 4-wide needs none. */
  perfectClear: 20,
  combo: 35,
  /** From this length on, a combo goes on for anything. */
  goingCombo: 4,
  /** For each row that only lacks its four blocks in a 4-wide well. */
  fourWideRow: 150,
  /** For the 3 blocks in it that keep a combo going, and against any other number but none. */
  fourWideSeed: 100,
  /** It builds one only while garbage shows and the back-to-back streak is no longer than this. */
  fourWideStreak: 3,
  /** It builds one only up to the first height, waiting rows included, and starts the combo from the second. */
  fourWideHeight: 15,
  fourWideStart: 12,
  /**
   * In this share of rounds it opens with one, before garbage shows. The owner wants it for variety: it wins nothing,
   * and costs quads and T-spins all round long. See docs/reports/spec-58/four-wide-opener.md.
   */
  openerPercent: 25,
  /** How many more clears a back-to-back streak would have counted for. */
  brokenStreak: 5,
  /** With the stack and the waiting rows above this height, it gives up on both. */
  sequenceHeight: 20,
  height: -24,
  /** For each row above half of the board, and again above three quarters. */
  highRow: -38,
  topRow: -112,
  hole: -216,
  /** For each block above a column's highest hole, up to `MAX_COVER`. */
  cover: -15,
  rowChange: -30,
  bump: -16,
  bumpSquared: -7,
  /** For each row that only lacks its block in the well, up to `wellDepth`. */
  wellRow: 60,
  wellDepth: 4,
  /** For a well at a wall, where the stack stays in one piece. */
  wellAtWall: 60,
};
const MAX_COVER = 6;

/** Rates `scratch`: tidy, low and without holes is good. */
export function rate(safe: boolean): number {
  if (spawnBlocked()) return LOST;
  let rowChanges = 0;
  let columnChanges = 0;
  let holeCount = 0;
  let wells = 0;
  let blocked = 0;
  let above = 0;
  let covered = 0;
  let wellDepth = 0;
  for (let y = TETRA_HEIGHT - 1; y >= 0; y--) {
    const row = scratch[y]!;
    if ((row | covered) === 0) continue;
    // Walls are filled. A clean well counts as filled too while it is wanted.
    const wellOpen = safe && !((row | covered) & WELL_BIT);
    const walled = withWalls(wellOpen ? row | WELL_BIT : row);
    rowChanges += rowChangesIn(walled);
    columnChanges += BIT_COUNT[row ^ above]!;
    covered |= row;
    holeCount += BIT_COUNT[covered & ~row]!;
    if (safe && row & WELL_BIT) blocked++;
    // Empty cells with both neighbors filled. A well costs more the deeper it is.
    let pits = ~walled & (walled << 1) & (walled >> 1) & (FULL_ROW << 1);
    while (pits !== 0) {
      const bit = pits & -pits;
      for (let depth = y; depth >= 0 && !(scratch[depth]! & (bit >> 1)); depth--) wells++;
      pits ^= bit;
    }
    above = row;
    if (wellOpen) wellDepth++;
  }
  columnChanges += BIT_COUNT[FULL_ROW & ~above]!;
  // The well has to end somewhere, but that isn't untidy.
  if (wellDepth > 0) columnChanges--;
  return (
    WEIGHTS.rowChange * rowChanges + WEIGHTS.columnChange * columnChanges + WEIGHTS.hole * holeCount +
    WEIGHTS.well * wells + WEIGHTS.blockedWell * blocked
  );
}

/** Rates `scratch` by how well it can clear quads. `waitingRows` will still push it up. Like the two below, it needs `heights` measured. */
export function rateForQuads(waitingRows: number): number {
  if (spawnBlocked()) return LOST;
  // The well is wherever the stack is lowest, so that the hole of a garbage row becomes one too.
  let well = 0;
  let highest = 0;
  for (let x = 0; x < TETRA_WIDTH; x++) {
    if (heights[x]! <= heights[well]!) well = x;
    highest = Math.max(highest, heights[x]!);
  }
  const holeCount = measureHoles(highest);
  /** Every column with a hole so far. */
  let holed = 0;
  let cover = 0;
  let rowChanges = 0;
  for (let y = highest - 1; y >= 0; y--) {
    for (let fresh = holes[y]! & ~holed; fresh !== 0; fresh &= fresh - 1) {
      const x = 31 - Math.clz32(fresh & -fresh);
      cover += Math.min(MAX_COVER, heights[x]! - y - 1);
    }
    holed |= holes[y]!;
    rowChanges += rowChangesIn(withWalls(scratch[y]!));
  }
  let depth = 0;
  while (depth < TACTICS.wellDepth && (scratch[heights[well]! + depth]! | (1 << well)) === FULL_ROW) depth++;
  const atWall = well === 0 || well === TETRA_WIDTH - 1;
  const height = highest + waitingRows;
  return (
    TACTICS.hole * holeCount + TACTICS.cover * cover + TACTICS.rowChange * rowChanges + rateBumps(0, TETRA_WIDTH - 1, well) +
    TACTICS.wellRow * depth + (atWall ? TACTICS.wellAtWall : 0) + TACTICS.height * height +
    TACTICS.highRow * Math.max(0, height - TETRA_VISIBLE_HEIGHT / 2) +
    TACTICS.topRow * Math.max(0, height - (TETRA_VISIBLE_HEIGHT * 3) / 4)
  );
}

/** Points for the steps between neighboring columns from `first` to `last`, as if `skipped` weren't there. */
function rateBumps(first: number, last: number, skipped = -1): number {
  let points = 0;
  let left = -1;
  for (let x = first; x <= last; x++) {
    if (x === skipped) continue;
    if (left >= 0) {
      const step = Math.abs(heights[x]! - heights[left]!);
      points += TACTICS.bump * step + TACTICS.bumpSquared * step * step;
    }
    left = x;
  }
  return points;
}

/** Rates `scratch` for when a T will come: as if it already filled the best slot. */
export function rateForSpins(waitingRows: number): number {
  let bonus = 0;
  let best = -1;
  let center = 0;
  for (let y = 1; y < TETRA_VISIBLE_HEIGHT; y++) {
    const middle = scratch[y]!;
    if (middle === 0) break;
    const below = scratch[y - 1]!;
    const above = scratch[y + 1]!;
    // A T that points down: three empty cells, an empty one below their middle, and a block over one end.
    const open = ~middle & FULL_ROW;
    const slots = open & (open << 1) & (open >> 1) & ~below & (below << 1) & (below >> 1) & ~above & ((above << 1) | (above >> 1));
    for (let rest = slots; rest !== 0; rest &= rest - 1) {
      const x = 31 - Math.clz32(rest & -rest);
      // It gets in only from above, past the block.
      if (heights[x]! >= y || (heights[x - 1]! > y && heights[x + 1]! > y)) continue;
      const lines = Number((middle | (0b111 << (x - 1))) === FULL_ROW) + Number((below | (1 << x)) === FULL_ROW);
      if (best >= 0 && TACTICS.slot[lines]! <= bonus) continue;
      best = y;
      center = x;
      bonus = TACTICS.slot[lines]!;
    }
  }
  if (best >= 0) {
    scratch[best]! |= 0b111 << (center - 1);
    scratch[best - 1]! |= 1 << center;
    removeFullRows();
    measureHeights(scratch);
  }
  return bonus + rateForQuads(waitingRows);
}

const FOUR_WIDE = 4;
/** A combo goes on best with three blocks in the well. */
const SEED = 3;
const FOUR_WIDE_MASK = (1 << FOUR_WIDE) - 1;

/** How many rows only lack their four blocks at one of the walls. */
export function readyForCombo(rows: Uint16Array): number {
  let left = 0;
  let right = 0;
  for (const row of rows) {
    if (row === (FULL_ROW & ~FOUR_WIDE_MASK)) left++;
    if (row === FULL_ROW >> FOUR_WIDE) right++;
  }
  return Math.max(left, right);
}

/** Rates `scratch` by how long a combo it can take in a well of four columns at a wall. */
export function rateForFourWide(waitingRows: number): number {
  if (spawnBlocked()) return LOST;
  return Math.max(rateWellAt(0, waitingRows), rateWellAt(TETRA_WIDTH - FOUR_WIDE, waitingRows));
}

/** With the four columns from `from` on as the well. */
function rateWellAt(from: number, waitingRows: number): number {
  const wellMask = FOUR_WIDE_MASK << from;
  let seed = 0;
  for (let x = from; x < from + FOUR_WIDE; x++) seed += heights[x]!;
  if (seed > 2 * SEED) return LOST;
  const first = from === 0 ? FOUR_WIDE : 0;
  const last = first + TETRA_WIDTH - FOUR_WIDE - 1;
  let highest = 0;
  for (let x = first; x <= last; x++) highest = Math.max(highest, heights[x]!);
  const holeCount = measureHoles(highest);
  let ready = 0;
  let cover = 0;
  for (let y = 0; y < highest; y++) {
    if (holes[y] !== 0) cover++;
    if ((scratch[y]! | wellMask) === FULL_ROW) ready++;
  }
  const height = highest + waitingRows;
  return (
    TACTICS.fourWideRow * ready + (seed === 0 ? 0 : seed === SEED ? TACTICS.fourWideSeed : -TACTICS.fourWideSeed) +
    TACTICS.hole * holeCount + TACTICS.cover * cover + rateBumps(first, last) +
    TACTICS.topRow * Math.max(0, height - TACTICS.fourWideHeight)
  );
}
