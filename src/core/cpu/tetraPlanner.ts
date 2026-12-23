import type { BoardView, PiecePreview, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { UNITS_PER_ROW } from "../garbage";
import { scoreClear } from "../tetra/tetraAttack";
import { TETRA_PIECES } from "../tetra/tetraPieces";
import { TETRA_HEIGHT, TETRA_RULES, TETRA_VISIBLE_HEIGHT, TETRA_WIDTH, type TetraRules } from "../tetra/tetraRules";
import { Tile } from "../tiles";
import { beamSearch, type Candidate } from "./beamSearch";
import type { RulePreset } from "../gameModes";
import { hold, newPieceInPlay, tap, type CpuPlanner } from "./planner";
import {
  heights, LOST, measureHeights, place, raise, rate, rateForQuads, rateForSpins, SAFE_HEIGHT, scratch, TACTICS, WEIGHTS,
} from "./tetraRating";
import { nextPress, restsBelow, SHAPES, shapeText, T_PIECE, type Rest, type Route } from "./tetraReach";

interface Placement extends Rest {
  hold: boolean;
  /** Whether a straight drop leads there. Otherwise the piece has to slide or turn on its way down. */
  straight: boolean;
  /** The way to a place that isn't straight, once the CPU is on it. */
  route: Route | null;
}

/** A way to place a piece, and which pieces are left then. */
interface Option {
  plan: Placement;
  after: Pick<Node, "queue" | "held">;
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
  /** The pieces that show after those in the queue. */
  later: readonly number[];
}

/** More presses than any placement needs. The piece must be stuck, so drop it. */
const STUCK_PRESSES = 14;

/** The most rows that land at once (GDD 3.3). A host can change it, but nobody can see that on the board. */
const LANDING_ROWS = 8;

/** Levels 4 and 5 look one piece further than in other games, along this many times as many boards. */
const WIDER = 2;
/** Rating a Tetra board is quick, so a frame has time for several. In Classic, one of them stands for all seven pieces. */
const BOARDS_PER_FRAME: Record<RulePreset, number> = { classic: 3, modern: 4 };

const pieceOf = ([cell]: readonly PlacedTile[]) => TETRA_PIECES.findIndex(({ tile }) => tile === cell!.tile);

/** The falling piece and the one that holding brings. */
function choicesOf(node: Node): { piece: number; hold: boolean; after: Option["after"] }[] {
  const [current, next] = node.queue;
  if (current === undefined) return [];
  const choices = [{ piece: current, hold: false, after: { queue: node.queue.slice(1), held: node.held } }];
  const swapped = node.held ?? next;
  if (node.mayHold && swapped !== undefined && swapped !== current) {
    choices.push({ piece: swapped, hold: true, after: { queue: node.queue.slice(node.held === null ? 2 : 1), held: current } });
  }
  return choices;
}

/** Every straight drop of those pieces. */
function* straightDrops(node: Node): Generator<Option> {
  for (const { piece, hold: held, after } of choicesOf(node)) {
    for (const shape of SHAPES[piece]!) {
      for (let column = 0; column + shape.width <= TETRA_WIDTH; column++) {
        let row = 0;
        for (let x = 0; x < shape.width; x++) row = Math.max(row, node.heights[column + x]! - shape.bottoms[x]!);
        if (row + shape.height > TETRA_HEIGHT) continue;
        yield { plan: { hold: held, shape, column, row, spin: "none", straight: true, route: null }, after };
      }
    }
  }
}

/** Every place that takes a slide or a turn on the way down. Only a T can use one on a board without overhangs. */
function* slidesAndSpins(node: Node): Generator<Option> {
  const highest = Math.max(...node.heights);
  const hasOverhang = node.rows.some((row, y) => y > 0 && (row & ~node.rows[y - 1]!) !== 0);
  for (const { piece, hold: held, after } of choicesOf(node)) {
    if (!hasOverhang && piece !== T_PIECE) continue;
    for (const rest of restsBelow(node.rows, highest, piece)) yield { plan: { ...rest, hold: held, straight: false, route: null }, after };
  }
}

function* everyPlacement(node: Node): Generator<Option> {
  yield* straightDrops(node);
  yield* slidesAndSpins(node);
}

/** For levels 1 to 3: keeps the board tidy. */
function expandTidily(node: Node, rules: TetraRules): Candidate<Placement, Node>[] {
  const found: Candidate<Placement, Node>[] = [];
  const safe = Math.max(...node.heights) + node.waiting.length <= SAFE_HEIGHT;
  for (const { plan, after } of straightDrops(node)) {
    const { shape, column, row } = plan;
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
    for (const candidate of expandWithTactics({ ...node, queue: [piece] }, rules)) {
      plan = candidate.plan;
      best = Math.max(best, candidate.score);
    }
    total += best;
  }
  return plan ? [{ plan, score: total / SHAPES.length, open: () => node }] : [];
}

/** For levels 4 and 5: plays for quads and, where they count, spins. It expects waiting garbage to land. */
function expandWithTactics(node: Node, rules: TetraRules): Candidate<Placement, Node>[] {
  const found: Candidate<Placement, Node>[] = [];
  const situation = node.attacked ? "attacked" : "calm";
  const safe = Math.max(...node.heights) + node.waiting.length <= TACTICS.safeHeight[situation];
  const clears = TACTICS.clear[safe ? situation : "danger"];
  const spins = rules.bonuses !== null;
  const comesT = node.later.includes(T_PIECE);
  for (const { plan, after } of spins ? everyPlacement(node) : straightDrops(node)) {
    const { shape, column, row, spin, straight } = plan;
    const lines = place(node.rows, shape, column, row);
    const streaks = { combo: node.combo, backToBack: node.backToBack };
    let { waiting, cancelled, gained } = node;
    let survives = true;
    if (lines > 0) {
      const { units } = scoreClear(rules, streaks, lines, spin, false);
      gained += (spin === "tSpin" ? TACTICS.tSpin : clears)[lines]! + (TACTICS.attackUnit - TACTICS.laterUnit * node.placed) * units;
      cancelled += units;
      waiting = waiting.slice(Math.floor(cancelled / UNITS_PER_ROW));
      cancelled = waiting.length > 0 ? cancelled % UNITS_PER_ROW : 0;
    } else {
      streaks.combo = 0;
      survives = raise(waiting.slice(0, LANDING_ROWS));
      waiting = waiting.slice(LANDING_ROWS);
    }
    if (!straight) gained += TACTICS.slowRow * Math.max(0, TETRA_VISIBLE_HEIGHT - row);
    if (spins && shape.isT && (lines === 0 || spin !== "tSpin")) gained += TACTICS.wastedT;
    const readyForT = spins && (comesT || after.held === T_PIECE || after.queue.includes(T_PIECE));
    const rating = !survives ? LOST : readyForT ? rateForSpins(waiting.length) : rateForQuads(waiting.length);
    const score = gained + (streaks.backToBack > 0 ? TACTICS.streak : 0) + rating;
    found.push({
      plan,
      score,
      open: () => {
        place(node.rows, shape, column, row);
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

/** The filled cells as bit masks, bottom row first. */
function readRows(view: BoardView, rows: Uint16Array): Uint16Array {
  rows.fill(0);
  view.cells.forEach((tile, at) => {
    if (tile !== 0) rows[Math.floor(at / TETRA_WIDTH)]! |= 1 << at % TETRA_WIDTH;
  });
  return rows;
}

function readBoard(view: BoardView, lookAhead: number): Node {
  readRows(view, scratch);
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
    later: view.next.slice(lookAhead - 1).map(({ cells }) => pieceOf(cells)),
  };
}

/** Levels 1 to 3, and Classic, use straight drops only. Holding counts as looking ahead. */
export const tetraPlanner: CpuPlanner<Placement> = {
  decides: newPieceInPlay,
  search(view, skill, report) {
    const rules = TETRA_RULES[view.rulePreset!];
    // Beyond the pieces that show, it can only expect any piece, and only once.
    const lookAhead = skill.tactics ? Math.min(skill.lookAhead + 1, view.next.length + 2) : skill.lookAhead;
    const breadth = skill.tactics ? skill.breadth * WIDER : skill.breadth;
    const expand = (node: Node) => {
      if (!skill.tactics) return expandTidily(node, rules);
      return node.queue.length > 0 ? expandWithTactics(node, rules) : expectAnyPiece(node, rules);
    };
    return beamSearch(readBoard(view, lookAhead), { lookAhead, breadth }, expand, report, BOARDS_PER_FRAME[view.rulePreset!]);
  },
  steer(view, plan, presses) {
    const drop = view.hold ? tap(Button.HardDrop) : hold(Button.SoftDrop);
    if (presses >= STUCK_PRESSES) return drop;
    // The hold must come first. Afterwards it isn't available, so this is the piece the plan is for.
    if (plan.hold && view.hold?.available) return tap(Button.Hold);
    if (!plan.straight) {
      const button = nextPress(plan, readRows(view, scratch), pieceOf(view.falling), view.falling);
      if (button === null) return null;
      return button === Button.SoftDrop ? hold(button) : tap(button);
    }
    if (shapeText(view.falling) !== plan.shape.text) {
      return tap(plan.shape.rotation === 3 ? Button.RotateCcw : Button.RotateCw);
    }
    const column = Math.min(...view.falling.map(({ x }) => x));
    if (column !== plan.column) return tap(column < plan.column ? Button.Right : Button.Left);
    return drop;
  },
  describe: ({ hold: first, shape, column, row, spin, straight }) => ({
    kind: "place", first: first ? "hold" : null, x: column, y: row, rotation: shape.rotation, spin, straight,
  }),
};
