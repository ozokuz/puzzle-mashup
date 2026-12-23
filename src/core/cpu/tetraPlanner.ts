import type { BoardView, PiecePreview, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { UNITS_PER_ROW } from "../garbage";
import { scoreClear } from "../tetra/tetraAttack";
import { TETRA_PIECES } from "../tetra/tetraPieces";
import { TETRA_HEIGHT, TETRA_RULES, TETRA_WIDTH, type TetraRules } from "../tetra/tetraRules";
import { Tile } from "../tiles";
import { beamSearch, type Candidate } from "./beamSearch";
import type { RulePreset } from "../gameModes";
import { hold, newPieceInPlay, tap, type CpuPlanner } from "./planner";
import {
  heights, LOST, measureHeights, place, raise, rate, rateForQuads, SAFE_HEIGHT, scratch, TACTICS, WEIGHTS, type Shape,
} from "./tetraRating";

/** A straight drop. */
interface Placement {
  hold: boolean;
  shape: Shape;
  /** Its leftmost column. */
  column: number;
}

/** A board while planning. */
interface Node {
  /** One bit mask per row, bottom row first. */
  rows: Uint16Array;
  heights: Uint8Array;
  /** The falling piece and those after it, as piece numbers. */
  queue: readonly number[];
  held: number | null;
  mayHold: boolean;
  combo: number;
  backToBack: number;
  /** Garbage rows that haven't landed, as bit masks, soonest first. */
  waiting: readonly number[];
  /** Whether any garbage shows, landed or not. */
  attacked: boolean;
  /** Attack units that count towards cancelling the first of them. */
  cancelled: number;
  /** Earned by the clears so far. */
  gained: number;
  /** Pieces placed so far. */
  placed: number;
}

/** More presses than any placement needs. The piece must be stuck, so drop it. */
const STUCK_PRESSES = 14;

/** The most rows that land at once (GDD 3.3). A host can change it, but nobody can see that on the board. */
const LANDING_ROWS = 8;

/** Levels 4 and 5 look one piece further than in other games, along this many times as many boards. */
const WIDER = 2;
/** Rating a Tetra board is quick, so a frame has time for several. In Classic, one of them stands for all seven pieces. */
const BOARDS_PER_FRAME: Record<RulePreset, number> = { classic: 3, modern: 4 };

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

/** Every straight drop of the falling piece, and of the one that holding brings. */
function* straightDrops(node: Node): Generator<{ plan: Placement; row: number; after: Pick<Node, "queue" | "held"> }> {
  const [current, next] = node.queue;
  if (current === undefined) return;
  const swapped = node.held ?? next;
  const choices = [{ piece: current, held: false }];
  if (node.mayHold && swapped !== undefined && swapped !== current) choices.push({ piece: swapped, held: true });
  for (const { piece, held } of choices) {
    const after = { queue: node.queue.slice(held && node.held === null ? 2 : 1), held: held ? current : node.held };
    for (const shape of SHAPES[piece]!) {
      for (let column = 0; column + shape.width <= TETRA_WIDTH; column++) {
        let row = 0;
        for (let x = 0; x < shape.width; x++) row = Math.max(row, node.heights[column + x]! - shape.bottoms[x]!);
        if (row + shape.height <= TETRA_HEIGHT) yield { plan: { hold: held, shape, column }, row, after };
      }
    }
  }
}

/** For levels 1 to 3: keeps the board tidy. */
function expandTidily(node: Node, rules: TetraRules): Candidate<Placement, Node>[] {
  const found: Candidate<Placement, Node>[] = [];
  const safe = Math.max(...node.heights) + node.waiting.length <= SAFE_HEIGHT;
  for (const { plan, row, after } of straightDrops(node)) {
    const { shape, column } = plan;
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
      plan,
      score: gained + rate(safe),
      open: () => {
        place(node.rows, shape, column, row);
        return { ...node, ...streaks, ...after, ...copyOfScratch(), gained };
      },
    });
  }
  return found;
}

/**
 * One candidate for a board after which no piece shows: how good it is on average, when every piece may come.
 * It keeps a CPU from relying on the piece it needs.
 */
function expectAnyPiece(node: Node, rules: TetraRules): Candidate<Placement, Node>[] {
  let total = 0;
  let plan: Placement | undefined;
  for (let piece = 0; piece < SHAPES.length; piece++) {
    let best = LOST;
    for (const candidate of expandForQuads({ ...node, queue: [piece] }, rules)) {
      plan = candidate.plan;
      best = Math.max(best, candidate.score);
    }
    total += best;
  }
  return plan ? [{ plan, score: total / SHAPES.length, open: () => node }] : [];
}

/** For levels 4 and 5: plays for quads, and expects waiting garbage to land. */
function expandForQuads(node: Node, rules: TetraRules): Candidate<Placement, Node>[] {
  const found: Candidate<Placement, Node>[] = [];
  const situation = node.attacked ? "attacked" : "calm";
  const safe = Math.max(...node.heights) + node.waiting.length <= TACTICS.safeHeight[situation];
  const clears = TACTICS.clear[safe ? situation : "danger"];
  for (const { plan, row, after } of straightDrops(node)) {
    const lines = place(node.rows, plan.shape, plan.column, row);
    const streaks = { combo: node.combo, backToBack: node.backToBack };
    let { waiting, cancelled, gained } = node;
    let survives = true;
    if (lines > 0) {
      const { units } = scoreClear(rules, streaks, lines, "none", false);
      gained += clears[lines]! + (TACTICS.attackUnit - TACTICS.laterUnit * node.placed) * units;
      cancelled += units;
      waiting = waiting.slice(Math.floor(cancelled / UNITS_PER_ROW));
      cancelled = waiting.length > 0 ? cancelled % UNITS_PER_ROW : 0;
    } else {
      streaks.combo = 0;
      survives = raise(waiting.slice(0, LANDING_ROWS));
      waiting = waiting.slice(LANDING_ROWS);
    }
    const score = gained + (streaks.backToBack > 0 ? TACTICS.streak : 0) + (survives ? rateForQuads(waiting.length) : LOST);
    found.push({
      plan,
      score,
      open: () => {
        place(node.rows, plan.shape, plan.column, row);
        if (lines === 0) raise(node.waiting.slice(0, LANDING_ROWS));
        return { ...node, ...streaks, ...after, ...copyOfScratch(), waiting, cancelled, gained, placed: node.placed + 1 };
      },
    });
  }
  return found;
}

function copyOfScratch(): Pick<Node, "rows" | "heights"> {
  measureHeights(scratch);
  return { rows: scratch.slice(), heights: heights.slice() };
}

/** A block of garbage rows as bit masks. */
function rowsOf({ height, cells }: PiecePreview): number[] {
  const rows = Array.from({ length: height }, () => 0);
  for (const { x, y } of cells) rows[y]! |= 1 << x;
  return rows;
}

function readBoard(view: BoardView, lookAhead: number): Node {
  scratch.fill(0);
  view.cells.forEach((tile, at) => {
    if (tile !== 0) scratch[Math.floor(at / TETRA_WIDTH)]! |= 1 << at % TETRA_WIDTH;
  });
  const streak = (kind: string) => view.streaks.find((own) => own.kind === kind)?.length ?? 0;
  const held = view.hold?.piece;
  return {
    ...copyOfScratch(),
    queue: [pieceOf(view.falling), ...view.next.slice(0, lookAhead - 1).map(({ cells }) => pieceOf(cells))],
    held: held ? pieceOf(held.cells) : null,
    mayHold: lookAhead > 1 && (view.hold?.available ?? false),
    combo: streak("combo"),
    backToBack: streak("backToBack"),
    waiting: view.incoming.flatMap(({ shape }) => rowsOf(shape)),
    attacked: view.waitingGarbage > 0 || view.cells.includes(Tile.TetraGarbage),
    cancelled: 0,
    gained: 0,
    placed: 0,
  };
}

/** Straight drops only: it never spins or slides under an overhang on purpose. Holding counts as looking ahead. */
export const tetraPlanner: CpuPlanner<Placement> = {
  decides: newPieceInPlay,
  search(view, skill, report) {
    const rules = TETRA_RULES[view.rulePreset!];
    // Beyond the pieces that show, it can only expect any piece, and only once.
    const lookAhead = skill.tactics ? Math.min(skill.lookAhead + 1, view.next.length + 2) : skill.lookAhead;
    const breadth = skill.tactics ? skill.breadth * WIDER : skill.breadth;
    const expand = (node: Node) => {
      if (!skill.tactics) return expandTidily(node, rules);
      return node.queue.length > 0 ? expandForQuads(node, rules) : expectAnyPiece(node, rules);
    };
    return beamSearch(readBoard(view, lookAhead), { lookAhead, breadth }, expand, report, BOARDS_PER_FRAME[view.rulePreset!]);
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
