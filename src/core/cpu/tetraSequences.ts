// Plans for all the pieces that show: a perfect clear, or a combo. The beam search is too short and too narrow to
// find them, because until the end they look like wasted clears.
import { UNITS_PER_ROW } from "../garbage";
import { scoreClear, type TetraStreaks } from "../tetra/tetraAttack";
import { TETRA_WIDTH, type TetraRules } from "../tetra/tetraRules";
import { everyPlacement, type Hand, type Option, type Placement, type Stack } from "./tetraPlacements";
import { BIT_COUNT, FULL_ROW, heights, measureHeights, place, scratch } from "./tetraBits";
import { SHAPES } from "./tetraReach";

export interface Position extends Hand, Stack, TetraStreaks {
  /** Garbage units that land as soon as a piece clears nothing. */
  waitingUnits: number;
}

export interface Sequence {
  first: Placement;
  /** How many pieces it takes. */
  pieces: number;
  /** What it sends, and what a combo can be expected to send after the pieces that show. */
  units: number;
  /** The back-to-back streak at the end. */
  backToBack: number;
}

/** The best plans so far. They fill in while the search runs, so it can be stopped at any time. */
export interface Sequences {
  perfectClear: Sequence | null;
  combo: Sequence | null;
}

/** A perfect clear empties at most this many rows. */
const HIGHEST_PERFECT_CLEAR = 4;
/** How many boards a frame has time for. */
const BOARDS_PER_FRAME = 90;
/** A combo isn't expected to go on for longer than this after the last piece that shows. */
const LONGEST_CONTINUATION = 4;

/** What follows the first piece of a combo. */
type Continuation = Omit<Sequence, "first">;

interface Step {
  plan: Placement;
  lines: number;
  next: Position;
}

export function* findSequences(start: Position, rules: TetraRules, worth: (sequence: Sequence) => number, found: Sequences): Generator<void, void> {
  const search = new SequenceSearch(rules, worth);
  yield* search.findCombo(start, found);
  yield* search.findPerfectClear(start, found);
}

class SequenceSearch {
  /** Looked at on this frame. */
  private boards = 0;
  /** What a combo sends from a board on. */
  private readonly continuations = new Map<string, Continuation>();
  /** Boards that can't be emptied. */
  private readonly hopeless = new Set<string>();

  constructor(private readonly rules: TetraRules, private readonly worth: (sequence: Sequence) => number) {}

  /** Counts boards before they are looked at, and ends the frame when it has no time for them. */
  private *spend(boards: number): Generator<void, void> {
    this.boards += boards;
    if (this.boards <= BOARDS_PER_FRAME) return;
    this.boards = boards;
    yield;
  }

  /** Finds the pieces that clear without a break and send the most. */
  *findCombo(start: Position, found: Sequences): Generator<void, void> {
    for (const { plan, lines, next } of this.clears(start)) {
      const units = this.score(next, plan, lines);
      const later = yield* this.comboFrom(next);
      const sequence = { ...later, first: plan, units: units + later.units, pieces: 1 + later.pieces };
      if (!found.combo || sequence.units > found.combo.units) found.combo = sequence;
    }
  }

  private *comboFrom(from: Position): Generator<void, Continuation> {
    const key = keyOf(from, from.rows.length);
    const known = this.continuations.get(key);
    if (known) return known;
    const isEnd = from.queue.length === 0;
    yield* this.spend(isEnd ? SHAPES.length : 1);
    let best: Continuation = { units: isEnd ? this.expected(from) : 0, pieces: 0, backToBack: from.backToBack };
    for (const { plan, lines, next } of this.clears(from)) {
      const units = this.score(next, plan, lines);
      const later = yield* this.comboFrom(next);
      const isLonger = units + later.units === best.units && later.pieces >= best.pieces;
      if (units + later.units > best.units || isLonger) best = { ...later, units: units + later.units, pieces: 1 + later.pieces };
    }
    this.continuations.set(key, best);
    return best;
  }

  /** What the combo may still send with pieces that don't show, by how many of them could go on with it. */
  private expected(from: Position): number {
    let fitting = 0;
    for (let piece = 0; piece < SHAPES.length; piece++) {
      if (!placementsThatClear({ ...from, queue: [piece], mayHold: false }).next().done) fitting++;
    }
    const chance = fitting / SHAPES.length;
    let units = 0;
    let likely = chance;
    const streaks = { combo: from.combo, backToBack: 0 };
    for (let i = 0; i < LONGEST_CONTINUATION; i++, likely *= chance) units += likely * scoreClear(this.rules, streaks, 1, "none", false).units;
    return units;
  }

  /** Every placement that clears a line. */
  private clears(from: Position): Step[] {
    const steps: Step[] = [];
    for (const { plan, after } of placementsThatClear(from)) {
      const lines = place(from.rows, plan.shape, plan.column, plan.row);
      steps.push({ plan, lines, next: this.positionAfter(from, after) });
    }
    return steps;
  }

  /** Finds the pieces that empty the board and are worth the most. */
  *findPerfectClear(start: Position, found: Sequences): Generator<void, void> {
    const highest = Math.max(...start.heights);
    let blocks = 0;
    for (const row of start.rows) for (let rest = row; rest !== 0; rest &= rest - 1) blocks++;
    const available = start.queue.length + (start.held === null ? 0 : 1);
    for (let height = Math.max(1, highest); height <= HIGHEST_PERFECT_CLEAR; height++) {
      const gaps = height * TETRA_WIDTH - blocks;
      if (gaps === 0 || gaps % 4 !== 0 || gaps / 4 > available) continue;
      this.hopeless.clear();
      yield* this.empty(start, height, null, found);
    }
  }

  /** Fills the lowest rows without a gap, in every way. `before` is what led here. Returns whether there was one. */
  private *empty(from: Position, height: number, before: Sequence | null, found: Sequences): Generator<void, boolean> {
    const key = keyOf(from, height);
    if (this.hopeless.has(key)) return false;
    yield* this.spend(1);
    const steps: Step[] = [];
    for (const { plan, after } of everyPlacement(from)) {
      const { shape, column, row } = plan;
      if (row + shape.height > height) continue;
      const lines = place(from.rows, shape, column, row);
      // Waiting garbage would land and spoil it.
      if (lines === 0 && from.waitingUnits > 0) continue;
      if (lines < height && !canBeFilled(height - lines)) continue;
      steps.push({ plan, lines, next: this.positionAfter(from, after) });
    }
    steps.sort((a, b) => a.plan.row - b.plan.row);
    let isPossible = false;
    for (const { plan, lines, next } of steps) {
      const isEmpty = lines === height;
      const units = (before?.units ?? 0) + this.score(next, plan, lines, isEmpty);
      const sequence: Sequence = { first: before?.first ?? plan, pieces: 1 + (before?.pieces ?? 0), units, backToBack: next.backToBack };
      if (isEmpty) {
        if (!found.perfectClear || this.worth(sequence) > this.worth(found.perfectClear)) found.perfectClear = sequence;
        isPossible = true;
      } else if (yield* this.empty(next, height - lines, sequence, found)) isPossible = true;
    }
    if (!isPossible) this.hopeless.add(key);
    return isPossible;
  }

  /** Reads `scratch`. */
  private positionAfter(from: Position, after: Pick<Hand, "queue" | "held">): Position {
    measureHeights(scratch);
    return { ...from, ...after, mayHold: true, rows: scratch.slice(), heights: heights.slice() };
  }

  private score(next: Position, { spin }: Placement, lines: number, isEmpty = false): number {
    if (lines === 0) {
      next.combo = 0;
      return 0;
    }
    const { units } = scoreClear(this.rules, next, lines, spin, isEmpty);
    next.waitingUnits = Math.max(0, next.waitingUnits - units);
    return units;
  }
}

function* placementsThatClear(from: Position): Generator<Option> {
  // No piece fills a row that lacks more than four blocks.
  if (!from.rows.some((row) => BIT_COUNT[row]! >= TETRA_WIDTH - 4)) return;
  for (const option of everyPlacement(from)) {
    const { shape, column, row } = option.plan;
    if (shape.rows.some((part, y) => (from.rows[row + y]! | (part << column)) === FULL_ROW)) yield option;
  }
}

/** Whether the gaps in the lowest rows of `scratch` fit whole pieces. Full columns split them for good. */
function canBeFilled(height: number): boolean {
  let gaps = 0;
  for (let x = 0; x < TETRA_WIDTH; x++) {
    let open = 0;
    for (let y = 0; y < height; y++) if (!(scratch[y]! & (1 << x))) open++;
    if (open === 0 && gaps % 4 !== 0) return false;
    gaps += open;
  }
  return gaps % 4 === 0;
}

function keyOf({ rows, queue, held, backToBack }: Position, height: number): string {
  let key = `${queue.length} ${held} ${backToBack}`;
  for (let y = 0; y < height && rows[y] !== 0; y++) key += ` ${rows[y]}`;
  return key;
}
