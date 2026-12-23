import type { BoardView, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { UNITS_PER_ROW } from "../garbage";
import { scoreClear } from "../tetra/tetraAttack";
import { TETRA_PIECES } from "../tetra/tetraPieces";
import { TETRA_HEIGHT, TETRA_RULES, TETRA_WIDTH, type TetraRules } from "../tetra/tetraRules";
import { beamSearch, type Candidate } from "./beamSearch";
import { hold, newPieceInPlay, tap, type CpuPlanner } from "./planner";

/** A straight drop. */
interface Placement {
  hold: boolean;
  shape: Shape;
  /** Its leftmost column. */
  column: number;
}

/** One orientation of a piece. */
interface Shape {
  rotation: number;
  /** For recognising it on the board. */
  text: string;
  width: number;
  height: number;
  /** Bit masks from its bottom row up, at column 0. */
  rows: number[];
  /** The lowest cell of each of its columns. */
  bottoms: number[];
}

/** A board while planning. */
interface Node {
  /** One bit mask per row, bottom row first. */
  rows: Uint16Array;
  /** The falling piece and those after it, as piece numbers. */
  queue: readonly number[];
  held: number | null;
  mayHold: boolean;
  combo: number;
  backToBack: number;
  /** Earned by the clears so far. */
  gained: number;
}

const FULL_ROW = (1 << TETRA_WIDTH) - 1;
/** Rows 21 and 22, columns 4 to 7: where pieces appear. */
const SPAWN_ROW = TETRA_HEIGHT - 2;
const SPAWN_MASK = 0b1111000;
const LOST = -1_000_000;
/** More presses than any placement needs. The piece must be stuck, so drop it. */
const STUCK_PRESSES = 14;

/** The column left open for quads. */
const WELL = TETRA_WIDTH - 1;
const WELL_BIT = 1 << WELL;
/** With the stack and the waiting rows above this height, tidying up matters more than quads. */
const SAFE_HEIGHT = 10;

/** El-Tetris weights in twentieths. The attack and well values are this game's own. */
const WEIGHTS = {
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

const BIT_COUNT = Uint8Array.from({ length: 1 << (TETRA_WIDTH + 2) }, (_, n) => {
  let count = 0;
  for (let rest = n; rest > 0; rest >>= 1) count += rest & 1;
  return count;
});

const SHAPES: readonly Shape[][] = TETRA_PIECES.map(({ rotations }) => {
  const shapes: Shape[] = [];
  rotations.forEach((cells, rotation) => {
    const text = shapeText(cells.map(([x, y]) => ({ x, y })));
    if (shapes.some((shape) => shape.text === text)) return;
    const left = Math.min(...cells.map(([x]) => x));
    const bottom = Math.min(...cells.map(([, y]) => y));
    const width = Math.max(...cells.map(([x]) => x)) - left + 1;
    const height = Math.max(...cells.map(([, y]) => y)) - bottom + 1;
    const rows = Array.from({ length: height }, () => 0);
    const bottoms = Array.from({ length: width }, () => height);
    for (const [x, y] of cells) {
      rows[y - bottom]! |= 1 << (x - left);
      bottoms[x - left] = Math.min(bottoms[x - left]!, y - bottom);
    }
    shapes.push({ rotation, text, width, height, rows, bottoms });
  });
  return shapes;
});

function shapeText(cells: readonly { x: number; y: number }[]): string {
  const left = Math.min(...cells.map(({ x }) => x));
  const bottom = Math.min(...cells.map(({ y }) => y));
  return cells.map(({ x, y }) => `${x - left},${y - bottom}`).sort().join(" ");
}

const pieceOf = ([cell]: readonly PlacedTile[]) => TETRA_PIECES.findIndex(({ tile }) => tile === cell!.tile);

/** Reused for every board that is rated, because CPUs rate very many. */
const scratch = new Uint16Array(TETRA_HEIGHT);
const heights = new Uint8Array(TETRA_WIDTH);

function measureHeights(rows: Uint16Array): void {
  heights.fill(0);
  let seen = 0;
  for (let y = TETRA_HEIGHT - 1; y >= 0 && seen !== FULL_ROW; y--) {
    const fresh = rows[y]! & ~seen;
    if (fresh === 0) continue;
    for (let x = 0; x < TETRA_WIDTH; x++) if (fresh & (1 << x)) heights[x] = y + 1;
    seen |= fresh;
  }
}

/** Puts the shape into `scratch` and removes full rows. Returns the lines cleared. */
function place(rows: Uint16Array, shape: Shape, column: number, row: number): number {
  let to = 0;
  for (let y = 0; y < TETRA_HEIGHT; y++) {
    const part = y >= row && y < row + shape.height ? shape.rows[y - row]! << column : 0;
    const filled = rows[y]! | part;
    if (filled !== FULL_ROW) scratch[to++] = filled;
  }
  const lines = TETRA_HEIGHT - to;
  while (to < TETRA_HEIGHT) scratch[to++] = 0;
  return lines;
}

/** Rates `scratch`: tidy, low and without holes is good. */
function rate(safe: boolean): number {
  if ((scratch[SPAWN_ROW]! | scratch[SPAWN_ROW + 1]!) & SPAWN_MASK) return LOST;
  let rowChanges = 0;
  let columnChanges = 0;
  let holes = 0;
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
    const walled = ((wellOpen ? row | WELL_BIT : row) << 1) | 1 | (1 << (TETRA_WIDTH + 1));
    rowChanges += BIT_COUNT[(walled ^ (walled >> 1)) & ((1 << (TETRA_WIDTH + 1)) - 1)]!;
    columnChanges += BIT_COUNT[row ^ above]!;
    covered |= row;
    holes += BIT_COUNT[covered & ~row]!;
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
    WEIGHTS.rowChange * rowChanges + WEIGHTS.columnChange * columnChanges + WEIGHTS.hole * holes +
    WEIGHTS.well * wells + WEIGHTS.blockedWell * blocked
  );
}

function expand(node: Node, rules: TetraRules, waitingRows: number): Candidate<Placement, Node>[] {
  const [current, next] = node.queue;
  const found: Candidate<Placement, Node>[] = [];
  if (current === undefined) return found;
  measureHeights(node.rows);
  const safe = Math.max(...heights) + waitingRows <= SAFE_HEIGHT;
  const swapped = node.held ?? next;
  const choices = [{ piece: current, held: false }];
  if (node.mayHold && swapped !== undefined && swapped !== current) choices.push({ piece: swapped, held: true });
  for (const { piece, held } of choices) {
    const queue = node.queue.slice(held && node.held === null ? 2 : 1);
    for (const shape of SHAPES[piece]!) {
      for (let column = 0; column + shape.width <= TETRA_WIDTH; column++) {
        let row = 0;
        for (let x = 0; x < shape.width; x++) row = Math.max(row, heights[column + x]! - shape.bottoms[x]!);
        if (row + shape.height > TETRA_HEIGHT) continue;
        const lines = place(node.rows, shape, column, row);
        const streaks = { combo: node.combo, backToBack: node.backToBack };
        let gained = node.gained + WEIGHTS.landing * (2 * row + shape.height - 1);
        if (lines > 0) {
          const { units } = scoreClear(rules, streaks, lines, "none", false);
          gained += WEIGHTS.line * lines + WEIGHTS.attackUnit * units;
          if (safe && units < UNITS_PER_ROW * 2) gained += WEIGHTS.wastedLine * lines;
        } else {
          streaks.combo = 0;
        }
        found.push({
          plan: { hold: held, shape, column },
          score: gained + rate(safe),
          open: () => {
            place(node.rows, shape, column, row);
            return { ...node, ...streaks, rows: scratch.slice(), queue, held: held ? current : node.held, gained };
          },
        });
      }
    }
  }
  return found;
}

function readBoard(view: BoardView, lookAhead: number): Node {
  const rows = new Uint16Array(TETRA_HEIGHT);
  view.cells.forEach((tile, at) => {
    if (tile !== 0) rows[Math.floor(at / TETRA_WIDTH)]! |= 1 << at % TETRA_WIDTH;
  });
  const streak = (kind: string) => view.streaks.find((own) => own.kind === kind)?.length ?? 0;
  const held = view.hold?.piece;
  return {
    rows,
    queue: [pieceOf(view.falling), ...view.next.slice(0, lookAhead - 1).map(({ cells }) => pieceOf(cells))],
    held: held ? pieceOf(held.cells) : null,
    mayHold: lookAhead > 1 && (view.hold?.available ?? false),
    combo: streak("combo"),
    backToBack: streak("backToBack"),
    gained: 0,
  };
}

/** Straight drops only: it never spins or slides under an overhang on purpose. Holding counts as looking ahead. */
export const tetraPlanner: CpuPlanner<Placement> = {
  decides: newPieceInPlay,
  search(view, skill, report) {
    const rules = TETRA_RULES[view.rulePreset!];
    const waitingRows = Math.floor(view.waitingGarbage / UNITS_PER_ROW);
    return beamSearch(readBoard(view, skill.lookAhead), skill, (node) => expand(node, rules, waitingRows), report);
  },
  steer(view, plan, presses) {
    const drop = view.hold ? tap(Button.HardDrop) : hold(Button.SoftDrop);
    if (presses >= STUCK_PRESSES) return drop;
    // The hold must come first. Afterwards it isn't available, so this is the piece the plan is for.
    if (plan.hold && view.hold?.available) return tap(Button.Hold);
    if (shapeText(view.falling) !== plan.shape.text) {
      return tap(plan.shape.rotation === 3 ? Button.RotateCcw : Button.RotateCw);
    }
    const column = Math.min(...view.falling.map(({ x }) => x));
    if (column !== plan.column) return tap(column < plan.column ? Button.Right : Button.Left);
    return drop;
  },
  describe: ({ hold: first, shape, column }) => ({ kind: "place", first: first ? "hold" : null, x: column, rotation: shape.rotation }),
};
