import type { BoardView } from "../../src/core/boardView";
import { Button } from "../../src/core/buttons";
import { capsuleTile, clearLines, colorOf, columnTop, countViruses, Form, isVirus, settle } from "../../src/core/capsule/capsuleCells";
import { CAPSULE_HEIGHT, CAPSULE_SPAWN_X, CAPSULE_SPAWN_Y, CAPSULE_WIDTH } from "../../src/core/capsule/capsuleRules";
import { createStream, nextInt } from "../../src/core/random";
import type { Player } from "./players";

interface Placement {
  /** The left or bottom half's column. */
  x: number;
  upright: boolean;
  /** Swaps the halves' order. */
  flipped: boolean;
}

const GIVE_UP_FRAMES = 90;
/** Fewer viruses than this on a low board are worth a raise. */
const FEW_VIRUSES = 5;
const LOW_STACK = 6;
const LOST = -1e9;

const PLACEMENTS: readonly Placement[] = [false, true].flatMap((upright) =>
  [false, true].flatMap((flipped) =>
    Array.from({ length: CAPSULE_WIDTH - (upright ? 0 : 1) }, (_, x) => ({ x, upright, flipped })),
  ),
);

/**
 * A plain Capsule player for playtests. It puts each capsule where it clears the most or lies on its own
 * color, looks no further ahead, and raises the board when viruses run out.
 */
export function scriptedCapsule(spec: { mistakes: number; thinkFrames: number }, seed: number): Player {
  const random = createStream(seed);
  let target: { colors: [number, number]; x: number; upright: boolean } | null = null;
  let age = 0;
  let tapping = false;

  return {
    buttons(view) {
      if (!view.alive || view.falling.length === 0) {
        target = null;
        return 0;
      }
      if (!target) {
        const { x, upright, flipped } = nextInt(random, 100) < spec.mistakes ? PLACEMENTS[nextInt(random, PLACEMENTS.length)]! : choose(view);
        const [first, second] = view.falling.map((c) => colorOf(c.tile)) as [number, number];
        target = { x, upright, colors: flipped ? [second, first] : [first, second] };
        age = 0;
        tapping = false;
        if (wantsRaise(view)) return Button.Raise;
      }
      age++;
      if (age <= spec.thinkFrames) return 0;
      if (tapping) {
        tapping = false;
        return 0;
      }
      const drop = view.ghost.length > 0 ? Button.HardDrop : Button.SoftDrop;
      const [first, second] = view.falling as [BoardView["falling"][number], BoardView["falling"][number]];
      let button: number = drop;
      if (age < GIVE_UP_FRAMES) {
        if ((first.x === second.x) !== target.upright || colorOf(first.tile) !== target.colors[0]) button = Button.RotateCw;
        else if (first.x !== target.x) button = first.x < target.x ? Button.Right : Button.Left;
      }
      tapping = button !== Button.SoftDrop;
      return button;
    },
  };
}

const highest = (cells: Uint8Array) => Math.max(...Array.from({ length: CAPSULE_WIDTH }, (_, x) => columnTop(cells, x)));

function wantsRaise(view: BoardView): boolean {
  return view.waitingGarbage === 0 && countViruses(view.cells) < FEW_VIRUSES && highest(view.cells) <= LOW_STACK;
}

function choose(view: BoardView): Placement {
  const colors = view.falling.map((c) => colorOf(c.tile)) as [number, number];
  let best = PLACEMENTS[0]!;
  let bestScore = -Infinity;
  for (const placement of PLACEMENTS) {
    const score = rate(view.cells, colors, placement);
    if (score > bestScore) {
      bestScore = score;
      best = placement;
    }
  }
  return best;
}

/** What stands between the open top and each virus, by columns. */
function buriedViruses(cells: Uint8Array): number {
  let cost = 0;
  for (let x = 0; x < CAPSULE_WIDTH; x++) {
    let changes = 0;
    let above = -1;
    for (let y = columnTop(cells, x) - 1; y >= 0; y--) {
      const tile = cells[y * CAPSULE_WIDTH + x]!;
      if (tile === 0) continue;
      if (colorOf(tile) !== above) changes++;
      above = colorOf(tile);
      if (isVirus(tile)) cost += (changes - 1) * 15;
    }
  }
  return cost;
}

function rate(before: Uint8Array, colors: [number, number], { x, upright, flipped }: Placement): number {
  const [first, second] = flipped ? [colors[1], colors[0]] : colors;
  const end = upright ? x : x + 1;
  for (let at = Math.min(x, CAPSULE_SPAWN_X); at <= Math.max(end, CAPSULE_SPAWN_X); at++) {
    if (columnTop(before, at) > CAPSULE_SPAWN_Y) return LOST;
  }
  const y = Math.max(columnTop(before, x), columnTop(before, end));
  if (y + 2 > CAPSULE_HEIGHT) return LOST;
  const cells = before.slice();
  const at = y * CAPSULE_WIDTH + x;
  cells[at] = capsuleTile(first, upright ? Form.Bottom : Form.Left);
  cells[upright ? at + CAPSULE_WIDTH : at + 1] = capsuleTile(second, upright ? Form.Top : Form.Right);

  // Its own color below is good, most of all a virus, and another one is bad.
  const onto = (column: number, color: number) => {
    let row = y - 1;
    if (row < 0) return 0;
    if (before[row * CAPSULE_WIDTH + column] === 0) return -12;
    let run = 0;
    let virus = 0;
    for (; row >= 0; row--, run++) {
      const tile = before[row * CAPSULE_WIDTH + column]!;
      if (tile === 0 || colorOf(tile) !== color) break;
      if (isVirus(tile)) virus = 1;
    }
    if (run > 0) return run * 12 + virus * 25;
    return isVirus(before[row * CAPSULE_WIDTH + column]!) ? -30 : -10;
  };
  let score = onto(x, first) + (upright ? (first === second ? 10 : -8) : onto(end, second)) - y * 3 - Math.max(0, y - 9) * 20;
  settle(cells);
  for (let cleared = clearLines(cells); cleared; cleared = clearLines(cells)) score += cleared.tiles * 15 + cleared.viruses * 60;
  return score - buriedViruses(cells);
}
