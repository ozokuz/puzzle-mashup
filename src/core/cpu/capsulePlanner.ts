import type { BoardView, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { capsuleTile, clearLines, colorOf, columnTop, countViruses, Form, formOf, settle } from "../capsule/capsuleCells";
import {
  CAPSULE_HEIGHT, CAPSULE_SPAWN_X, CAPSULE_SPAWN_Y, CAPSULE_VISIBLE_HEIGHT, CAPSULE_WIDTH, capsuleAttack,
} from "../capsule/capsuleRules";
import { beamSearch, type Candidate } from "./beamSearch";
import type { CpuSkill } from "./levels";
import { hold, newPieceInPlay, tap, WAIT, type CpuPlanner } from "./planner";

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
}

const LOST = -1e9;
/** In the order of `colorOf`. */
const COLOR_NAMES = ["red", "yellow", "blue"];
/** More presses than any placement needs. The capsule must be stuck, so drop it. */
const STUCK_PRESSES = 14;
/** From this height on, or with garbage on top of it, clearing anything matters more than a strong attack. */
const HIGH_STACK = 10;
const UNIT_VALUE = 14;
const TILE_VALUE = 10;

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

function expand(node: Node, colors: Colors | undefined): Candidate<Placement, Node>[] {
  const found: Candidate<Placement, Node>[] = [];
  if (!colors) return found;
  const tops = topsOf(node.cells);
  const high = Math.max(...tops) >= HIGH_STACK;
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
        const gained = node.gained + runMove(cells, high);
        const lost = cells[CAPSULE_SPAWN_Y * CAPSULE_WIDTH + CAPSULE_SPAWN_X] !== 0 || cells[CAPSULE_SPAWN_Y * CAPSULE_WIDTH + CAPSULE_SPAWN_X + 1] !== 0;
        found.push({
          plan: { x, upright, colors: order, raise: false },
          score: lost ? LOST : gained + rate(cells),
          open: () => ({ cells, gained }),
        });
      }
    }
  }
  return found;
}

/** Lets everything fall and clear. Returns what that is worth: the attack, and the room it makes. */
function runMove(cells: Uint8Array, high: boolean): number {
  const move = { lines: 0, viruses: 0, emptied: false };
  let tiles = 0;
  settle(cells);
  for (let cleared = clearLines(cells); cleared; cleared = clearLines(cells)) {
    move.lines += cleared.lines;
    move.viruses += cleared.viruses;
    tiles += cleared.tiles;
  }
  if (tiles === 0) return 0;
  move.emptied = move.viruses > 0 && countViruses(cells) === 0;
  return capsuleAttack(move).units * UNIT_VALUE + tiles * TILE_VALUE * (high ? 3 : 1);
}

/** By how many of its four cells have the color, the rest being empty. */
const WINDOW_VALUE = [0, 0, 6, 20, 0] as const;

/** Points for colors that are close to a line, against height, and colors buried under others. */
function rate(cells: Uint8Array): number {
  let score = 0;
  for (let x = 0; x < CAPSULE_WIDTH; x++) {
    const top = columnTop(cells, x);
    const beyond = Math.max(0, top - 7);
    score -= top * 2 + beyond * beyond * 5;
    if (x === CAPSULE_SPAWN_X || x === CAPSULE_SPAWN_X + 1) score -= Math.max(0, top - 10) * 40;
    score += rateColumn(cells, x, top);
  }
  for (let y = 0; y < CAPSULE_VISIBLE_HEIGHT; y++) {
    for (let x = 0; x + 4 <= CAPSULE_WIDTH; x++) score += rateWindow(cells, y * CAPSULE_WIDTH + x, y);
  }
  return score;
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
  return Math.max(0, WINDOW_VALUE[count]! - unsupported * 4);
}

/** From the top down: a run of one color on top is good, and every change of color below it buries something. */
function rateColumn(cells: Uint8Array, x: number, top: number): number {
  let score = 0;
  let color = -1;
  let run = 0;
  let runs = 0;
  let hasVirus = false;
  let covering = 0;
  const finish = () => {
    // Only the topmost run can still grow, if there is room above it.
    if (runs === 1 && top + 4 - run <= CAPSULE_VISIBLE_HEIGHT) score += (run * run * 5) + (hasVirus ? run * 6 : 0);
    else if (runs > 1) score -= 9 + (hasVirus ? 5 : 0);
  };
  for (let y = top - 1; y >= 0; y--) {
    const tile = cells[y * CAPSULE_WIDTH + x]!;
    if (tile === 0) {
      score -= 7;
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
  *search(view: BoardView, skill: CpuSkill, report) {
    const capsules = [colorsOf(view.falling), ...view.next.map(({ cells }) => colorsOf(cells))];
    // Raising leaves gaps, and what is above them falls once the capsule locks.
    const cells = view.cells.slice();
    settle(cells);
    const limits = raiseLimits(skill);
    const raise = view.waitingGarbage === 0 && countViruses(cells) < limits.viruses && Math.max(...topsOf(view.cells)) <= limits.height;
    const withRaise = (plan: Placement): Placement => ({ ...plan, raise });
    const plans = yield* beamSearch(
      { cells, gained: 0 }, skill, (node: Node, depth) => expand(node, capsules[depth]),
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
