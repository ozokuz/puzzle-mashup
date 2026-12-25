import type { BoardView, PiecePreview, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { UNITS_PER_ROW } from "../garbage";
import { backToBackUnits, scoreClear } from "../tetra/tetraAttack";
import { TETRA_PIECES } from "../tetra/tetraPieces";
import { TETRA_HEIGHT, TETRA_RULES, TETRA_VISIBLE_HEIGHT, TETRA_WIDTH, type TetraRules } from "../tetra/tetraRules";
import { Tile } from "../tiles";
import { DEFAULT_TUNING } from "../tuning";
import { beamSearch, type Candidate, type Limits } from "./beamSearch";
import type { RulePreset } from "../gameModes";
import { hold, newPieceInPlay, tap, WAIT, type CpuCharacter, type CpuPlanner, type RatedPlan, type ReportOptions } from "./planner";
import { heights, landRows, measureHeights, place, scratch } from "./tetraBits";
import {
  LOST, rate, rateForFourWide, rateForQuads, rateForSpins, readyForCombo, SAFE_HEIGHT, styleOf, TACTICS, WEIGHTS, type TetraStyle,
} from "./tetraRating";
import { boldness, devotion, type CpuPersonality } from "./playstyles";
import { everyPlacement, straightDrops, type Hand, type Placement, type Stack } from "./tetraPlacements";
import { nextPress, SHAPES, shapeText, T_PIECE } from "./tetraReach";
import { findSequences, type Sequence, type Sequences } from "./tetraSequences";

/** A board while planning. */
interface Node extends Hand, Stack {
  combo: number;
  backToBack: number;
  /** Garbage rows that haven't landed, as bit masks, soonest first. */
  waiting: readonly number[];
  /** Whether any garbage shows, landed or not. */
  attacked: boolean;
  /** Whether it is opening the round with a 4-wide. */
  opening: boolean;
  /** Whether it uses up the 4-wide of its opening by clearing whatever it can. Only on Classic. */
  cashesIn: boolean;
  /** Attack units that count towards cancelling the first of them. */
  cancelled: number;
  /** Earned by the clears so far. */
  gained: number;
  /** Attack units of the clears so far, before cancelling. */
  sent: number;
  /** Pieces placed so far. */
  placed: number;
  /** The pieces that show after those in the queue. */
  later: readonly number[];
}

/** More presses than any placement needs. The piece must be stuck, so drop it. */
const STUCK_PRESSES = 14;

/** The most rows that land at once (GDD 3.3). A host can change it, but nobody can see that on the board. */
const LANDING_ROWS = DEFAULT_TUNING.landingLimits.tetra / UNITS_PER_ROW;

/** CPUs with every playstyle look one piece further than in other games, along this many times as many boards. */
const WIDER = 2;
/** Rating a Tetra board is quick, so a frame has time for several. In Classic, one of them stands for all seven pieces. */
const BOARDS_PER_FRAME: Record<RulePreset, number> = { classic: 3, modern: 4 };

/** With this many rows ready, it is building a 4-wide. */
const FOUR_WIDE_BEGUN = 4;

/** How much more an attack is worth to a bold CPU that looks at one piece only, and how much less it minds a high stack. */
const BOLD_SHARE = 0.25;

const pieceOf = ([cell]: readonly PlacedTile[]) => TETRA_PIECES.findIndex(({ tile }) => tile === cell!.tile);

/** How high the stack is once the waiting garbage has landed. */
const stackOf = ({ heights: columns, waiting }: Node) => Math.max(...columns) + waiting.length;

/** For a CPU that looks at one piece only: keeps the board tidy. A quad builder also keeps a well open and saves up for quads. */
function expandTidily(node: Node, rules: TetraRules, character: CpuPersonality): Candidate<Placement, Node>[] {
  const found: Candidate<Placement, Node>[] = [];
  const bold = 1 + boldness(character) * BOLD_SHARE;
  // Garbage has its holes elsewhere than in the well, so on Modern the CPU digs instead of saving up for a quad.
  const saves = character.playstyle !== null && (rules.bonuses === null || !node.attacked);
  const safe = saves && stackOf(node) <= Math.round(SAFE_HEIGHT * bold);
  for (const { plan, after } of straightDrops(node)) {
    const { shape, column, row } = plan;
    const lines = place(node.rows, shape, column, row);
    const streaks = { combo: node.combo, backToBack: node.backToBack };
    let gained = node.gained + (WEIGHTS.landing / bold) * (2 * row + shape.height - 1);
    if (lines > 0) {
      const { units } = scoreClear(rules, streaks, lines, "none", false);
      gained += WEIGHTS.line * lines + WEIGHTS.attackUnit * bold * units;
      if (safe && units < UNITS_PER_ROW * 2) gained += WEIGHTS.wastedLine * devotion(character) * lines;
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
function expectAnyPiece(node: Node, rules: TetraRules, style: TetraStyle): TacticalCandidate[] {
  let total = 0;
  let plan: Placement | undefined;
  for (let piece = 0; piece < SHAPES.length; piece++) {
    let best = node.gained + LOST;
    for (const candidate of expandWithTactics({ ...node, queue: [piece] }, rules, style)) {
      plan = candidate.plan;
      best = Math.max(best, candidate.score);
    }
    total += best;
  }
  return plan ? [{ plan, score: total / SHAPES.length, sent: node.sent, backToBack: node.backToBack, open: () => node }] : [];
}

interface TacticalCandidate extends Candidate<Placement, Node> {
  /** Attack units of every clear on the way. */
  sent: number;
  backToBack: number;
}

/** For a CPU that looks ahead: plays for quads and whatever else its style has. It expects waiting garbage to land. */
function expandWithTactics(node: Node, rules: TetraRules, style: TetraStyle): TacticalCandidate[] {
  const found: TacticalCandidate[] = [];
  const situation = node.attacked ? "attacked" : "calm";
  const safe = stackOf(node) <= style.safeHeight[situation];
  const clears = node.cashesIn ? TACTICS.cashIn : style.clear[safe ? situation : "danger"];
  const isModern = rules.bonuses !== null;
  const { spins } = style;
  const mayBuild = style.fourWide && (node.opening || (isModern && node.attacked));
  const buildsFourWide = mayBuild && node.backToBack <= TACTICS.fourWideStreak && stackOf(node) <= TACTICS.fourWideHeight;
  const comesT = node.later.includes(T_PIECE);
  for (const { plan, after } of isModern ? everyPlacement(node) : straightDrops(node)) {
    const { shape, column, row, spin, straight } = plan;
    const lines = place(node.rows, shape, column, row);
    const streaks = { combo: node.combo, backToBack: node.backToBack };
    let { waiting, cancelled, gained, sent } = node;
    let survives = true;
    if (lines > 0) {
      const isEmpty = scratch[0] === 0;
      const { units } = scoreClear(rules, streaks, lines, spin, isEmpty);
      sent += units;
      gained += (spins && spin === "tSpin" ? TACTICS.tSpin : clears)[lines]! + (style.attackUnit - TACTICS.laterUnit * node.placed) * units;
      cancelled += units;
      waiting = waiting.slice(Math.floor(cancelled / UNITS_PER_ROW));
      cancelled = waiting.length > 0 ? cancelled % UNITS_PER_ROW : 0;
    } else {
      streaks.combo = 0;
      survives = landRows(waiting.slice(0, LANDING_ROWS));
      waiting = waiting.slice(LANDING_ROWS);
    }
    if (!straight) gained += TACTICS.slowRow * Math.max(0, TETRA_VISIBLE_HEIGHT - row);
    if (spins && shape.isT && (lines === 0 || spin !== "tSpin")) gained += TACTICS.wastedT;
    const readyForT = spins && (comesT || after.held === T_PIECE || after.queue.includes(T_PIECE));
    let rating = LOST;
    if (survives) {
      measureHeights(scratch);
      if (buildsFourWide) rating = rateForFourWide(waiting.length, style.fourWideRow);
      rating = Math.max(rating, readyForT ? rateForSpins(waiting.length, style) : rateForQuads(waiting.length, style.height));
    }
    // Counted again for every further piece, so a lost board stays lost and losing later is better.
    const isLost = rating <= LOST / 2;
    if (isLost) gained += LOST;
    const score = gained + (streaks.backToBack > 0 ? style.streak : 0) + (isLost ? 0 : rating);
    found.push({
      plan,
      score,
      sent,
      backToBack: streaks.backToBack,
      open: () => {
        place(node.rows, shape, column, row);
        if (lines === 0) landRows(node.waiting.slice(0, LANDING_ROWS));
        return { ...node, ...streaks, ...after, ...copyOfScratch(), waiting, cancelled, gained, sent, placed: node.placed + 1 };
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
    opening: false,
    cashesIn: false,
    cancelled: 0,
    gained: 0,
    sent: 0,
    placed: 0,
    later: view.next.slice(lookAhead - 1).map(({ cells }) => pieceOf(cells)),
  };
}

/** Whether the last piece took blocks away. Otherwise there are four more, and garbage lands only then. */
function hasJustCleared(before: BoardView, now: BoardView): boolean {
  const blocks = ({ cells }: BoardView) => cells.reduce((count, tile) => count + (tile === 0 ? 0 : 1), 0);
  return blocks(now) < blocks(before);
}

type Expand = (node: Node, depth: number) => TacticalCandidate[];

/** What a plan sends beyond what its pieces would send otherwise, and beyond what a broken back-to-back would have added. */
function worthOf(root: Node, { units, pieces, backToBack }: Pick<Sequence, "units" | "pieces" | "backToBack">): number {
  const isBroken = backToBack < root.backToBack;
  return units - TACTICS.usualUnits * pieces - (isBroken ? TACTICS.brokenStreak * backToBackUnits(root.backToBack + 1) : 0);
}

/** What a combo has to be worth. A 4-wide is there to be used up, but while it can still grow, a longer combo is worth waiting for. */
function leastForCombo(root: Node, style: TetraStyle): number {
  if (root.combo >= TACTICS.goingCombo) return 0;
  if (readyForCombo(root.rows) < FOUR_WIDE_BEGUN) return style.combo;
  const canGrow = root.combo === 0 && root.waiting.length === 0 && stackOf(root) < TACTICS.fourWideStart;
  return canGrow ? Infinity : 0;
}

/** The perfect clear or combo to go for, if one sends more than `otherwise`, the worth of the best plan without them. */
function betterSequence(root: Node, { perfectClear, combo }: Sequences, otherwise: number, style: TetraStyle): Sequence | null {
  const worth = (sequence: Sequence | null, atLeast: number) => (sequence ? worthOf(root, sequence) - atLeast : -Infinity);
  const ofPerfectClear = worth(perfectClear, style.perfectClear);
  const ofCombo = worth(combo, leastForCombo(root, style));
  if (Math.max(ofPerfectClear, ofCombo) < Math.max(0, otherwise)) return null;
  return ofPerfectClear > ofCombo ? perfectClear : combo;
}

/**
 * The beam search, unless a perfect clear or a combo with all the visible pieces sends more. Those are looked for
 * while the beam search runs and only for as long, so they don't delay the first input.
 */
function* searchWithSequences(
  root: Node, limits: Limits, style: TetraStyle, expand: Expand, report?: ReportOptions<Placement>,
): Generator<void, Placement[]> {
  /** The end that the beam search likes best, and what it sends on the way there. */
  let best = { score: -Infinity, worth: 0, depth: 0 };
  const watchedExpand: Expand = (node, depth) => {
    const candidates = expand(node, depth);
    for (const { score, sent, backToBack } of candidates) {
      if (depth === best.depth && score <= best.score) continue;
      best = { score, worth: worthOf(root, { units: sent, pieces: depth + 1, backToBack }), depth };
    }
    return candidates;
  };
  let options: RatedPlan<Placement>[] = [];
  const beam = beamSearch(root, limits, watchedExpand, report && ((all) => (options = all)), BOARDS_PER_FRAME.modern);
  const found: Sequences = { perfectClear: null, combo: null };
  const start = { ...root, queue: [...root.queue, ...root.later], waitingUnits: root.waiting.length * UNITS_PER_ROW };
  const isInDanger = stackOf(root) > TACTICS.sequenceHeight;
  const sequences = isInDanger ? null : findSequences(start, TETRA_RULES.modern, (sequence) => worthOf(root, sequence), found);
  let step = beam.next();
  while (!step.done) {
    sequences?.next();
    yield;
    step = beam.next();
  }
  sequences?.next();
  const plans = step.value;
  const better = betterSequence(root, found, best.worth, style);
  if (better) {
    const at = plans.findIndex((plan) => isSamePlace(plan, better.first));
    plans.unshift(...plans.splice(at, 1));
    const kind = better === found.combo ? "combo" : "perfectClear";
    options.unshift(...options.splice(at, 1).map((option) => ({ ...option, sequence: { kind, pieces: better.pieces, units: better.units } as const })));
  }
  report?.(options);
  return plans;
}

const isSamePlace = (a: Placement, b: Placement) =>
  a.hold === b.hold && a.shape === b.shape && a.column === b.column && a.row === b.row && a.spin === b.spin && a.straight === b.straight;

/** The 4-wide that a CPU with that playstyle opens its rounds with. */
class Opener {
  private state: "undecided" | "building" | "combo" | "over" = "undecided";

  /**
   * Whether the CPU still plays for it. Ask at every decision. It begins only on an empty board, and once it is over, it
   * stays over. `begunCombo` is the combo from which on it is being used up.
   */
  goesOn(root: Node, isWanted: boolean, begunCombo: number): boolean {
    if (this.state === "undecided") this.state = isWanted && Math.max(...root.heights) === 0 ? "building" : "over";
    if (this.state === "building" && root.combo >= begunCombo) this.state = "combo";
    const isUsedUp = this.state === "combo" && root.combo === 0;
    if (isUsedUp || stackOf(root) > TACTICS.fourWideHeight) this.state = "over";
    return this.state !== "over";
  }
}

/** Whether a 4-wide is as good as it gets, for rules whose combos can't be planned ahead. */
const isReadyToCash = (root: Node) =>
  readyForCombo(root.rows) >= FOUR_WIDE_BEGUN && (root.combo > 0 || root.waiting.length > 0 || stackOf(root) >= TACTICS.fourWideStart);

/**
 * For one CPU in one round, because it remembers the 4-wide that the round may open with. Classic, and levels
 * that look at one piece only, use straight drops only. Holding counts as looking ahead.
 */
export function newTetraPlanner(): CpuPlanner<Placement> {
  const opener = new Opener();
  return {
    decides: newPieceInPlay,
    search(view, skill, report, before) {
      const rules = TETRA_RULES[view.rulePreset!];
      const isWide = skill.playstyles === "advanced";
      // Beyond the pieces that show, it can only expect any piece, and only once.
      const lookAhead = isWide ? Math.min(skill.lookAhead + 1, view.next.length + 2) : skill.lookAhead;
      const breadth = isWide ? skill.breadth * WIDER : skill.breadth;
      const limits = { lookAhead, breadth, preference: skill.preference };
      const root = readBoard(view, lookAhead);
      if (skill.lookAhead === 1) return beamSearch(root, limits, (node: Node) => expandTidily(node, rules, skill), report, BOARDS_PER_FRAME[view.rulePreset!]);
      const style = styleOf(skill, rules.bonuses !== null);
      const expand: Expand = (node) => (node.queue.length > 0 ? expandWithTactics(node, rules, style) : expectAnyPiece(node, rules, style));
      // The board shows a combo only from its second clear on, but a person knows of the first.
      if (root.combo === 0 && before && hasJustCleared(before, view)) root.combo = 1;
      root.opening = opener.goesOn(root, style.fourWide, rules.bonuses ? 2 : 1);
      if (rules.bonuses) return searchWithSequences(root, limits, style, expand, report);
      root.cashesIn = root.opening && isReadyToCash(root);
      return beamSearch<Placement, Node>(root, limits, expand, report, BOARDS_PER_FRAME[view.rulePreset!]);
    },
    steer(view, plan, presses) {
      if (view.falling.length === 0) return WAIT;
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
}
