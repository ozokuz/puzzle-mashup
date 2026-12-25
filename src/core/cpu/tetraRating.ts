import { TETRA_HEIGHT, TETRA_VISIBLE_HEIGHT, TETRA_WIDTH } from "../tetra/tetraRules";
import {
  BIT_COUNT, FULL_ROW, heights, holes, measureHeights, measureHoles, removeFullRows, rowChangesIn, scratch, spawnBlocked, withWalls,
} from "./tetraBits";
import { boldness, devotion, type CpuPersonality } from "./playstyles";

export const LOST = -1_000_000;

/** The column left open for quads by a CPU that looks at one piece only. */
const WELL = TETRA_WIDTH - 1;
const WELL_BIT = 1 << WELL;
/** With the stack and the waiting rows above this height, tidying up matters more to it than quads. */
export const SAFE_HEIGHT = 10;

/** For such a CPU. El-Tetris weights in twentieths. The attack and well values are this game's own. */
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
 * What CPUs that look ahead play for, in points: quads, with a well that is kept open and a clean stack beside it. Under
 * pressure they clear whatever makes room. These are the numbers in the middle: `styleOf` has what a playstyle changes.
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
  /** For one where an upright T would clear 2 or 3 lines. The block over it costs a hole, which this has to make up for. */
  tripleSlot: [0, 0, 500, 1000],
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
  /** After its opening, it builds one only while garbage shows and the back-to-back streak is no longer than this. */
  fourWideStreak: 3,
  /** It builds one only up to the first height, waiting rows included, and starts the combo from the second. */
  fourWideHeight: 15,
  fourWideStart: 12,
  /** For clearing 1 to 4 lines while it uses a 4-wide up on Classic, which has no combos that would pay for it. */
  cashIn: [0, 500, 650, 800, 1000],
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

/** What a CPU's playstyle and personality make of `TACTICS`. */
export interface TetraStyle {
  /** Whether it sets up T-spins. Never on Classic. */
  spins: boolean;
  /** Whether it opens the round with a 4-wide, and on Modern builds others under attack. */
  fourWide: boolean;
  /** For each row that is ready in one. */
  fourWideRow: number;
  /** Whether it also builds slots for T-spin triples. */
  triples: boolean;
  /** Times what a T-spin slot is worth. */
  slots: number;
  /** For a back-to-back streak that is still going. */
  streak: number;
  safeHeight: { calm: number; attacked: number };
  attackUnit: number;
  clear: { calm: readonly number[]; attacked: readonly number[]; danger: readonly number[] };
  /** Per row of height. */
  height: number;
  /** What a perfect clear or a combo has to send beyond the usual. */
  perfectClear: number;
  combo: number;
}

/** Rows and shares that a bold CPU goes beyond the middle, and a careful one stays below it. */
const BOLD = { rows: 3, attack: 0.4 };
/** How much sooner or later than the middle a CPU leaves its style for a perfect clear or a combo, in attack units. */
const PIVOT_UNITS = 20;
/** An all clearer takes perfect clears that send this much less than usual play, and keeps its stack low for them. */
const ALL_CLEARER = { perfectClear: -30, height: -45, clear: [0, -60, -50, -40, 300] };
/** A DT cannon multiplies what slots are worth, and gets this for a quad instead of the usual. */
const CANNON = { slots: 1.8, quad: 0 };
const STREAK_STYLE = 2;

export function styleOf(character: CpuPersonality, hasBonuses: boolean): TetraStyle {
  const { playstyle } = character;
  const bold = boldness(character);
  const devoted = devotion(character);
  const rows = Math.round(bold * BOLD.rows);
  const pivot = (devoted - 1) * PIVOT_UNITS;
  const style: TetraStyle = {
    spins: hasBonuses && playstyle !== "quadBuilder",
    fourWide: playstyle === "fourWide",
    fourWideRow: TACTICS.fourWideRow * devoted,
    triples: false,
    slots: 1,
    streak: TACTICS.streak,
    safeHeight: { calm: TACTICS.safeHeight.calm + rows, attacked: TACTICS.safeHeight.attacked + rows },
    attackUnit: TACTICS.attackUnit * (1 + bold * BOLD.attack),
    clear: TACTICS.clear,
    height: TACTICS.height,
    perfectClear: TACTICS.perfectClear + pivot,
    combo: TACTICS.combo + pivot,
  };
  if (playstyle === "quadBuilder") style.clear = { ...TACTICS.clear, calm: TACTICS.clear.calm.map((points) => points * devoted) };
  if (playstyle === "backToBacker") style.streak *= STREAK_STYLE * devoted;
  if (playstyle === "allClearer") {
    style.perfectClear = ALL_CLEARER.perfectClear * devoted;
    style.height += (ALL_CLEARER.height - TACTICS.height) * devoted;
    style.clear = { ...TACTICS.clear, calm: ALL_CLEARER.clear };
  }
  if (playstyle === "dtCannon") {
    style.triples = true;
    style.slots = 1 + (CANNON.slots - 1) * devoted;
    const withoutQuads = (points: readonly number[]) => [...points.slice(0, 4), CANNON.quad];
    style.clear = { calm: withoutQuads(TACTICS.clear.calm), attacked: withoutQuads(TACTICS.clear.attacked), danger: TACTICS.clear.danger };
  }
  return style;
}

/** Rates `scratch`: tidy, low and without holes is good. `safe` is for a CPU that saves up for quads and has the time. */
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
export function rateForQuads(waitingRows: number, heightWeight: number): number {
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
    TACTICS.wellRow * depth + (atWall ? TACTICS.wellAtWall : 0) + heightWeight * height +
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

/** The cells that a T would fill in a slot, and what the slot is worth. */
interface Slot {
  bonus: number;
  /** From this row up, as bit masks. */
  row: number;
  fill: readonly number[];
}

/** The best slot for a T that points down: three empty cells, an empty one below their middle, and a block over one end. */
function bestFlatSlot(): Slot | null {
  let slot: Slot | null = null;
  for (let y = 1; y < TETRA_VISIBLE_HEIGHT; y++) {
    const middle = scratch[y]!;
    if (middle === 0) break;
    const below = scratch[y - 1]!;
    const above = scratch[y + 1]!;
    const open = ~middle & FULL_ROW;
    const slots = open & (open << 1) & (open >> 1) & ~below & (below << 1) & (below >> 1) & ~above & ((above << 1) | (above >> 1));
    for (let rest = slots; rest !== 0; rest &= rest - 1) {
      const x = 31 - Math.clz32(rest & -rest);
      // It gets in only from above, past the block.
      if (heights[x]! >= y || (heights[x - 1]! > y && heights[x + 1]! > y)) continue;
      const lines = Number((middle | (0b111 << (x - 1))) === FULL_ROW) + Number((below | (1 << x)) === FULL_ROW);
      if (!slot || TACTICS.slot[lines]! > slot.bonus) slot = { bonus: TACTICS.slot[lines]!, row: y - 1, fill: [1 << x, 0b111 << (x - 1)] };
    }
  }
  return slot;
}

/**
 * The best slot for an upright T that clears two or three lines: it kicks down there from beside a block that hangs one
 * row above. The T lies flat for that, with its middle one column further on, so there must be room for it.
 */
function bestTripleSlot(): Slot | null {
  let slot: Slot | null = null;
  for (let y = 0; y + 4 < TETRA_VISIBLE_HEIGHT && scratch[y + 1] !== 0; y++) {
    for (const side of [1, -1]) {
      for (let x = side === 1 ? 0 : 2; x < (side === 1 ? TETRA_WIDTH - 2 : TETRA_WIDTH); x++) {
        const stem = 1 << x;
        const beside = 1 << (x + side);
        const further = 1 << (x + 2 * side);
        const fill = [stem, stem | beside, stem];
        if (!(scratch[y + 4]! & stem) || scratch[y + 3]! & (stem | beside | further) || scratch[y + 4]! & beside) continue;
        if (heights[x + side]! > y + 3 || heights[x + 2 * side]! > y + 3 || fill.some((cells, i) => scratch[y + i]! & cells)) continue;
        const lines = fill.filter((cells, i) => (scratch[y + i]! | cells) === FULL_ROW).length;
        if (lines >= 2 && (!slot || TACTICS.tripleSlot[lines]! > slot.bonus)) slot = { bonus: TACTICS.tripleSlot[lines]!, row: y, fill };
      }
    }
  }
  return slot;
}

/** Rates `scratch` for when a T will come: as if it already filled the best slot. */
export function rateForSpins(waitingRows: number, style: Pick<TetraStyle, "slots" | "triples" | "height">): number {
  const flat = bestFlatSlot();
  const triple = style.triples ? bestTripleSlot() : null;
  const slot = triple && triple.bonus > (flat?.bonus ?? 0) ? triple : flat;
  if (slot) {
    slot.fill.forEach((cells, i) => (scratch[slot.row + i]! |= cells));
    removeFullRows();
    measureHeights(scratch);
  }
  return (slot ? slot.bonus * style.slots : 0) + rateForQuads(waitingRows, style.height);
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
export function rateForFourWide(waitingRows: number, rowWeight: number): number {
  if (spawnBlocked()) return LOST;
  return Math.max(rateWellAt(0, waitingRows, rowWeight), rateWellAt(TETRA_WIDTH - FOUR_WIDE, waitingRows, rowWeight));
}

/** With the four columns from `from` on as the well. */
function rateWellAt(from: number, waitingRows: number, rowWeight: number): number {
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
    rowWeight * ready + (seed === 0 ? 0 : seed === SEED ? TACTICS.fourWideSeed : -TACTICS.fourWideSeed) +
    TACTICS.hole * holeCount + TACTICS.cover * cover + rateBumps(first, last) +
    TACTICS.topRow * Math.max(0, height - TACTICS.fourWideHeight)
  );
}
