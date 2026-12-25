import type { BoardView, IncomingGarbage, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { capsuleTile, clearLines, colorOf, columnTop, countViruses, Form, formOf, settle } from "../capsule/capsuleCells";
import {
  CAPSULE_HEIGHT, CAPSULE_SPAWN_X, CAPSULE_SPAWN_Y, CAPSULE_VISIBLE_HEIGHT, CAPSULE_WIDTH, capsuleAttack, GARBAGE_ROW_UNITS,
} from "../capsule/capsuleRules";
import { canShiftUp, shiftUp } from "../capsule/viruses";
import { beamSearch, type Candidate } from "./beamSearch";
import type { CpuSkill } from "./levels";
import { hold, newPieceInPlay, tap, WAIT, type CpuCharacter, type CpuPlanner } from "./planner";
import { boldness, devotion, type CpuPersonality } from "./playstyles";

type Colors = readonly [number, number];

interface Placement {
  /** The left or bottom half's column. */
  x: number;
  upright: boolean;
  /** Left and right, or bottom and top. */
  colors: Colors;
  /** Raise the board before moving. */
  raise: boolean;
}

interface Node {
  cells: Uint8Array;
  /** Earned by the clears so far. */
  gained: number;
  /** Waiting garbage that the clears so far cancel, roughly: the matchup's percentage can't be seen. */
  cancelled: number;
  /** The round is over by then. */
  lost: boolean;
}

/** What a CPU's playstyle and personality make of the numbers here. */
interface Taste {
  highStack: number;
  steepFrom: number;
  /** Per garbage unit. */
  units: number;
  virus: number;
  emptied: number;
  runVirus: number;
  longCombo: number;
  shortCombo: number;
}

/** What lands after one capsule: a garbage row with these viruses, or null for pieces, whose columns nobody can know. */
type Landing = readonly PlacedTile[] | null;

const LOST = -1e9;
/** In the order of `colorOf`. */
const COLOR_NAMES = ["red", "yellow", "blue"];
/** More presses than any placement needs. The capsule must be stuck, so drop it. */
const STUCK_PRESSES = 14;
/** From this height on, or with garbage on top of it, clearing anything matters more than a strong attack. */
const HIGH_STACK = 10;
/** What a bold CPU adds to that height, to the one from which a stack is steep, and to the worth of an attack as a share. A careful one takes it away. */
const BOLD = { highStack: 2, steepFrom: 1.5, units: 0.3 };
/** Points that a virus clearer adds for each virus and for emptying the bottle, and times what a virus in a run counts for. */
const VIRUS_STYLE = { virus: 80, emptied: 400, run: 2 };
/** Points that a CPU for large combos, which here means many lines in one move, adds for a move of `LONG_COMBO` lines or more, and takes from one with fewer while the stack is low. */
const LONG_COMBO = 3;
const COMBO_STYLE = { long: 300, short: -150 };
/** Points in a board's rating, found by playing against the CPU from before #62. See its report. */
const WEIGHTS = {
  /** Per garbage unit that a clear sends or cancels, and per cleared tile. Tiles count more on a high stack. */
  units: 32,
  tiles: 8.5,
  highTiles: 2,
  /** Two or three of a color in four cells side by side, and each empty cell among them with nothing below. */
  windowTwo: 5,
  windowThree: 25,
  unsupported: 2.5,
  /** The run of one color on top of a column, by its length squared, and per tile if it has a virus. */
  run: 6.5,
  runVirus: 11,
  /** Against a run buried under another color, more with a virus in it, and against gaps. */
  buried: 6,
  buriedVirus: 5,
  gap: 5.5,
  /** Against height: per row, and by the square of the rows above `steepFrom`. */
  height: 1,
  steepFrom: 5,
  steep: 7,
  /** Against the two columns where capsules appear, per row above 10. */
  middle: 61,
  /** Against a column that stands more than `aloneFrom` rows above most others, by the square of what is beyond. */
  aloneFrom: 4.5,
  alone: 12,
  /** For the run on top of such a column, by its length squared: that is how it comes down. */
  aloneRun: 6,
  /** Against too little room for a line on top of a column: by the square of the rows missing to 4, or none at all. */
  nearStuck: 22,
  stuck: 350,
};

function tasteOf(character: CpuPersonality): Taste {
  const { playstyle } = character;
  const bold = boldness(character);
  const forViruses = playstyle === "virusClearer" ? devotion(character) : 0;
  const forCombos = playstyle === "overThreeCombo" ? devotion(character) : 0;
  return {
    highStack: HIGH_STACK + Math.round(bold * BOLD.highStack),
    steepFrom: WEIGHTS.steepFrom + bold * BOLD.steepFrom,
    units: WEIGHTS.units * (1 + bold * BOLD.units),
    virus: VIRUS_STYLE.virus * forViruses,
    emptied: VIRUS_STYLE.emptied * forViruses,
    runVirus: WEIGHTS.runVirus * (1 + (VIRUS_STYLE.run - 1) * forViruses),
    longCombo: COMBO_STYLE.long * forCombos,
    shortCombo: COMBO_STYLE.short * forCombos,
  };
}

/** Raise when fewer viruses than this are left and the stack is at most this high, by pieces looked at. More viruses than that only cost room. */
function raiseLimits({ lookAhead }: CpuSkill): { viruses: number; height: number } {
  return lookAhead === 1 ? { viruses: 2, height: 6 } : lookAhead === 2 ? { viruses: 4, height: 7 } : { viruses: 3, height: 7 };
}

const topsOf = (cells: Uint8Array) => Array.from({ length: CAPSULE_WIDTH }, (_, x) => columnTop(cells, x));

/** Whether a capsule can move over to these columns at the height where it appears. */
function canReach(tops: readonly number[], x: number, upright: boolean): boolean {
  const from = Math.min(x, CAPSULE_SPAWN_X);
  const to = Math.max(upright ? x : x + 1, CAPSULE_SPAWN_X);
  for (let at = from; at <= to; at++) if (tops[at]! > CAPSULE_SPAWN_Y) return false;
  return true;
}

/** What will land after each of the coming capsules. Pieces and rows take turns, so all pieces up to a row land together. */
function landingsOf(incoming: readonly IncomingGarbage[]): Landing[] {
  const landings: Landing[] = [];
  let pieces = false;
  for (const { units, shape } of incoming) {
    const isRow = units === GARBAGE_ROW_UNITS && shape.cells.every(({ tile }) => formOf(tile) === Form.Virus);
    if (isRow) landings.push(shape.cells);
    else if (!pieces) landings.push(null);
    pieces = !isRow;
  }
  return landings;
}

/** Moves the stack up over a garbage row. False if that pushes something past the top. */
function landRow(cells: Uint8Array, row: readonly PlacedTile[]): boolean {
  if (!canShiftUp(cells)) return false;
  shiftUp(cells);
  for (const { x, tile } of row) cells[x] = tile;
  return true;
}

const spawnBlocked = (cells: Uint8Array): boolean => {
  const at = CAPSULE_SPAWN_Y * CAPSULE_WIDTH + CAPSULE_SPAWN_X;
  return cells[at] !== 0 || cells[at + 1] !== 0;
};

/** `landing` is what lands after this capsule, out of so much waiting garbage. */
function expand(node: Node, colors: Colors | undefined, landing: Landing, waiting: number, taste: Taste): Candidate<Placement, Node>[] {
  const found: Candidate<Placement, Node>[] = [];
  if (!colors) return found;
  const tops = topsOf(node.cells);
  const high = Math.max(...tops) >= taste.highStack;
  const orders: Colors[] = colors[0] === colors[1] ? [colors] : [colors, [colors[1], colors[0]]];
  for (const upright of [false, true]) {
    for (let x = 0; x < CAPSULE_WIDTH - (upright ? 0 : 1); x++) {
      const y = upright ? tops[x]! : Math.max(tops[x]!, tops[x + 1]!);
      if (!canReach(tops, x, upright) || y + (upright ? 1 : 0) >= CAPSULE_HEIGHT) continue;
      for (const order of orders) {
        const cells = node.cells.slice();
        const at = y * CAPSULE_WIDTH + x;
        cells[at] = capsuleTile(order[0], upright ? Form.Bottom : Form.Left);
        cells[at + (upright ? CAPSULE_WIDTH : 1)] = capsuleTile(order[1], upright ? Form.Top : Form.Right);
        const move = runMove(cells, high, taste);
        const cancelled = node.cancelled + move.cancels;
        const overflowed = landing !== null && waiting - cancelled >= GARBAGE_ROW_UNITS && !landRow(cells, landing);
        const lost = node.lost || overflowed || spawnBlocked(cells);
        // Counted again for every further capsule, so losing later is better.
        const gained = node.gained + move.worth + (lost ? LOST : 0);
        found.push({
          plan: { x, upright, colors: order, raise: false },
          score: gained + rate(cells, taste),
          open: () => ({ cells, gained, cancelled, lost }),
        });
      }
    }
  }
  return found;
}

/**
 * Lets everything fall and clear. Returns what that is worth, for the attack and the room it makes, and how
 * much waiting garbage it cancels at 100% against another Capsule player.
 */
function runMove(cells: Uint8Array, high: boolean, taste: Taste): { worth: number; cancels: number } {
  const move = { lines: 0, viruses: 0, emptied: false };
  let tiles = 0;
  settle(cells);
  for (let cleared = clearLines(cells); cleared; cleared = clearLines(cells)) {
    move.lines += cleared.lines;
    move.viruses += cleared.viruses;
    tiles += cleared.tiles;
  }
  if (tiles === 0) return { worth: 0, cancels: 0 };
  move.emptied = move.viruses > 0 && countViruses(cells) === 0;
  const { units, pieces } = capsuleAttack(move);
  const combo = move.lines >= LONG_COMBO ? taste.longCombo : high ? 0 : taste.shortCombo;
  const forStyle = move.viruses * taste.virus + (move.emptied ? taste.emptied : 0) + combo;
  return { worth: units * taste.units + tiles * WEIGHTS.tiles * (high ? WEIGHTS.highTiles : 1) + forStyle, cancels: pieces };
}

/** Points for colors that are close to a line, against height, and colors buried under others. */
function rate(cells: Uint8Array, taste: Taste): number {
  const tops = topsOf(cells);
  const sorted = [...tops].sort((a, b) => b - a);
  // What most of the board has reached.
  const usual = (sorted[2]! + sorted[3]! + sorted[4]!) / 3;
  let score = 0;
  for (let x = 0; x < CAPSULE_WIDTH; x++) {
    const top = tops[x]!;
    const run = topRun(cells, x, top);
    // Rows left over above a line on top of this column. Below 0, only a line across it can still lower it.
    const room = CAPSULE_VISIBLE_HEIGHT - (top - run) - 4;
    // The line that takes a column down makes it higher first, which mustn't count against it.
    const lasting = room < 0 ? top : top - run;
    const beyond = Math.max(0, lasting - taste.steepFrom);
    const alone = Math.max(0, lasting - usual - WEIGHTS.aloneFrom);
    score -= top * WEIGHTS.height + beyond * beyond * WEIGHTS.steep + alone * alone * WEIGHTS.alone;
    if (alone > 0 && room >= 0) score += run * run * WEIGHTS.aloneRun;
    score -= room < 0 ? WEIGHTS.stuck : Math.max(0, 4 - room) ** 2 * WEIGHTS.nearStuck;
    if (x === CAPSULE_SPAWN_X || x === CAPSULE_SPAWN_X + 1) score -= Math.max(0, top - 10) * WEIGHTS.middle;
    score += rateColumn(cells, x, top, taste.runVirus);
  }
  for (let y = 0; y < CAPSULE_VISIBLE_HEIGHT; y++) {
    for (let x = 0; x + 4 <= CAPSULE_WIDTH; x++) score += rateWindow(cells, y * CAPSULE_WIDTH + x, y);
  }
  return score;
}

/** How many tiles of one color are on top of a column. */
function topRun(cells: Uint8Array, x: number, top: number): number {
  if (top === 0) return 0;
  const color = colorOf(cells[(top - 1) * CAPSULE_WIDTH + x]!);
  let run = 1;
  while (run < top && colorOf(cells[(top - 1 - run) * CAPSULE_WIDTH + x]!) === color) run++;
  return run;
}

/** Four cells side by side that could still become a line. */
function rateWindow(cells: Uint8Array, at: number, y: number): number {
  let color = -1;
  let count = 0;
  let unsupported = 0;
  for (let i = at; i < at + 4; i++) {
    const tile = cells[i]!;
    if (tile === 0) {
      if (y > 0 && cells[i - CAPSULE_WIDTH] === 0) unsupported++;
      continue;
    }
    const own = colorOf(tile);
    if (color >= 0 && own !== color) return 0;
    color = own;
    count++;
  }
  const value = count === 2 ? WEIGHTS.windowTwo : count === 3 ? WEIGHTS.windowThree : 0;
  return Math.max(0, value - unsupported * WEIGHTS.unsupported);
}

/** From the top down: a run of one color on top is good, and every change of color below it buries something. */
function rateColumn(cells: Uint8Array, x: number, top: number, runVirus: number): number {
  let score = 0;
  let color = -1;
  let run = 0;
  let runs = 0;
  let hasVirus = false;
  let covering = 0;
  const finish = () => {
    // Only the topmost run can still grow, if there is room above it.
    if (runs === 1 && top + 4 - run <= CAPSULE_VISIBLE_HEIGHT) score += run * run * WEIGHTS.run + (hasVirus ? run * runVirus : 0);
    else if (runs > 1) score -= WEIGHTS.buried + (hasVirus ? WEIGHTS.buriedVirus : 0);
  };
  for (let y = top - 1; y >= 0; y--) {
    const tile = cells[y * CAPSULE_WIDTH + x]!;
    if (tile === 0) {
      score -= WEIGHTS.gap;
      continue;
    }
    if (colorOf(tile) !== color) {
      if (runs > 0) finish();
      color = colorOf(tile);
      run = 0;
      hasVirus = false;
      runs++;
    }
    run++;
    if (formOf(tile) === Form.Virus) {
      hasVirus = true;
      score -= covering;
    } else covering++;
  }
  if (runs > 0) finish();
  return score;
}

const colorsOf = ([first, second]: readonly PlacedTile[]): Colors => [colorOf(first!.tile), colorOf(second!.tile)];
const isUpright = ([first, second]: readonly PlacedTile[]) => first!.x === second!.x;

export const capsulePlanner: CpuPlanner<Placement> = {
  // After a raise the board has changed too, so it thinks again.
  decides: newPieceInPlay,
  *search(view: BoardView, skill: CpuCharacter, report) {
    const capsules = [colorsOf(view.falling), ...view.next.map(({ cells }) => colorsOf(cells))];
    // Raising leaves gaps, and what is above them falls once the capsule locks.
    const cells = view.cells.slice();
    settle(cells);
    const landings = landingsOf(view.incoming);
    const limits = raiseLimits(skill);
    const taste = tasteOf(skill);
    const raise = view.waitingGarbage === 0 && countViruses(cells) < limits.viruses && Math.max(...topsOf(view.cells)) <= limits.height;
    const withRaise = (plan: Placement): Placement => ({ ...plan, raise });
    const plans = yield* beamSearch(
      { cells, gained: 0, cancelled: 0, lost: false }, skill,
      (node: Node, depth) => expand(node, capsules[depth], landings[depth] ?? null, view.waitingGarbage, taste),
      report && ((options) => report(options.map((option) => ({ ...option, plan: withRaise(option.plan) })))),
    );
    return plans.map(withRaise);
  },
  steer(view, plan, presses) {
    if (view.falling.length === 0) return WAIT;
    if (plan.raise && presses === 0) return tap(Button.Raise);
    // Only rules with a hard drop show a ghost.
    const drop = view.ghost.length > 0 ? tap(Button.HardDrop) : hold(Button.SoftDrop);
    if (presses >= STUCK_PRESSES) return drop;
    const upright = isUpright(view.falling);
    const [first, second] = colorsOf(view.falling);
    if (upright !== plan.upright) {
      // Clockwise puts the right half at the bottom, and the bottom half on the left.
      const clockwiseFirst = plan.upright ? second : first;
      return tap(clockwiseFirst === plan.colors[0] ? Button.RotateCw : Button.RotateCcw);
    }
    if (first !== plan.colors[0]) return tap(Button.RotateCw);
    const { x } = view.falling[0]!;
    if (x !== plan.x) return tap(x < plan.x ? Button.Right : Button.Left);
    return drop;
  },
  describe: ({ x, upright, colors, raise }) => ({
    kind: "place", first: raise ? "raise" : null, x, upright, colors: colors.map((color) => COLOR_NAMES[color]!),
  }),
};
