import type { BoardView } from "../boardView";
import { Button, type ButtonName } from "../buttons";
import { chainUnits, comboBlocks } from "../panel/panelAttack";
import { isPanel, isPanelGarbage, matchedCells } from "../panel/panelCells";
import { PANEL_VISIBLE_HEIGHT, PANEL_WIDTH } from "../panel/panelRules";
import { Tile } from "../tiles";
import type { CpuSkill } from "./levels";
import { tap, type CpuPlanner, type RatedPlan } from "./planner";

/** Presses, one after another. They are relative to the cursor, which rises with the stack. */
type Plan = readonly number[];

/** The left one of the two cells to swap. */
interface Spot {
  x: number;
  y: number;
}

/** Boards worked out per frame. */
const BOARDS_PER_FRAME = 24;
/** Stands for a panel that is clearing: solid until it has gone. */
const GOING = 255;
/** Stands for something that stays solid. */
const STUCK = 254;
/** What things are worth, compared with clearing one panel. */
const UNIT_VALUE = 4;
const GARBAGE_VALUE = 6;
/** For each row that the highest column stands out by, beyond `FLAT`. */
const FLATTEN_VALUE = 1;
const FLAT = 2;
/** From this height on, only getting lower counts. */
const HIGH = 9;
/** A CPU that looks ahead brings in more panels while its stack is no higher than this. */
const LOW_STACK = 4;

const cellAt = (x: number, y: number) => y * PANEL_WIDTH + x;

function heightOf(cells: Uint8Array, x: number): number {
  for (let y = cells.length / PANEL_WIDTH - 1; y >= 0; y--) if (cells[cellAt(x, y)] !== Tile.Empty) return y + 1;
  return 0;
}

/** Panels come down until they rest. Garbage is taken to stay where it is, and so is `GOING`. */
function settle(cells: Uint8Array): void {
  for (let x = 0; x < PANEL_WIDTH; x++) {
    let floor = x;
    for (let at = x; at < cells.length; at += PANEL_WIDTH) {
      const tile = cells[at]!;
      if (tile === Tile.Empty) continue;
      if (isPanel(tile)) {
        cells[at] = Tile.Empty;
        cells[floor] = tile;
        floor += PANEL_WIDTH;
      } else floor = at + PANEL_WIDTH;
    }
  }
}

/** A quick look for any line of three, because most boards have none. */
function hasLine(cells: Uint8Array): boolean {
  for (let at = 0; at < PANEL_WIDTH * PANEL_VISIBLE_HEIGHT; at++) {
    const tile = cells[at]!;
    if (!isPanel(tile)) continue;
    if (at % PANEL_WIDTH < PANEL_WIDTH - 2 && cells[at + 1] === tile && cells[at + 2] === tile) return true;
    if (at < PANEL_WIDTH * (PANEL_VISIBLE_HEIGHT - 2) && cells[at + PANEL_WIDTH] === tile && cells[at + 2 * PANEL_WIDTH] === tile) return true;
  }
  return false;
}

interface Outcome {
  panels: number;
  units: number;
  /** Garbage cells beside the first clear. */
  garbage: number;
}

/** What comes of a board by itself, once what is `GOING` has gone. A chain of `chain` is under way. Uses up `cells`. */
function playOut(cells: Uint8Array, chain: number): Outcome {
  const outcome: Outcome = { panels: 0, units: 0, garbage: 0 };
  let links = chain;
  /** Clears on the first round are beside the chain, not part of it. */
  let isFirst = true;
  let isGoing = cells.includes(GOING);
  settle(cells);
  for (;;) {
    const matched = hasLine(cells) ? matchedCells((at) => (isPanel(cells[at]!) ? cells[at]! : 0)) : [];
    if (matched.length === 0 && !isGoing) break;
    if (matched.length > 0) {
      outcome.panels += matched.length;
      outcome.units += comboBlocks(matched.length).reduce((sum, width) => sum + width, 0);
      if (!isFirst || chain === 0) links++;
      if (outcome.garbage === 0) outcome.garbage = garbageBeside(cells, matched);
      for (const at of matched) cells[at] = Tile.Empty;
    }
    if (isGoing) for (let at = 0; at < cells.length; at++) if (cells[at] === GOING) cells[at] = Tile.Empty;
    isGoing = false;
    isFirst = false;
    settle(cells);
  }
  outcome.units += Math.max(0, chainUnits(links) - chainUnits(chain));
  return outcome;
}

function garbageBeside(cells: Uint8Array, matched: readonly number[]): number {
  const beside = new Set<number>();
  for (const at of matched) {
    const x = at % PANEL_WIDTH;
    const around = [x > 0 ? at - 1 : -1, x < PANEL_WIDTH - 1 ? at + 1 : -1, at - PANEL_WIDTH, at + PANEL_WIDTH];
    for (const next of around) if (next >= 0 && isPanelGarbage(cells[next] ?? 0)) beside.add(next);
  }
  return beside.size;
}

/** The swaps that carry a panel along its row. */
function carry(from: number, to: number, y: number): Spot[] {
  const step = Math.sign(to - from);
  return Array.from({ length: Math.abs(to - from) }, (_, i) => ({ x: from + i * step - (step < 0 ? 1 : 0), y }));
}

/** Every way worth trying: all single swaps, and bringing three of a color together over longer ways. */
function* waysOf(cells: Uint8Array, reach: number): Generator<Spot[]> {
  const isFree = (x: number, y: number) => cells[cellAt(x, y)] === Tile.Empty || isPanel(cells[cellAt(x, y)]!);
  /** Whether a panel can be carried there without dropping. */
  const isOpen = (from: number, to: number, y: number) => {
    for (let x = Math.min(from, to); x <= Math.max(from, to); x++) {
      if (!isFree(x, y) || cells[cellAt(x, y)] === Tile.Empty) return false;
    }
    return true;
  };
  for (let y = 0; y < PANEL_VISIBLE_HEIGHT; y++) {
    for (let x = 0; x < PANEL_WIDTH - 1; x++) {
      const [left, right] = [cells[cellAt(x, y)], cells[cellAt(x + 1, y)]];
      if (left !== right && isFree(x, y) && isFree(x + 1, y)) yield [{ x, y }];
    }
  }
  for (let color: number = Tile.PanelRed; color <= Tile.PanelPurple; color++) {
    /** Per row, where the color is. */
    const places = Array.from({ length: PANEL_VISIBLE_HEIGHT }, (_, y) =>
      Array.from({ length: PANEL_WIDTH }, (_, x) => x).filter((x) => cells[cellAt(x, y)] === color && isFree(x, y)),
    );
    for (let y = 0; y < PANEL_VISIBLE_HEIGHT; y++) {
      const row = places[y]!;
      for (let i = 0; i + 2 < row.length; i++) {
        const [a, b, c] = [row[i]!, row[i + 1]!, row[i + 2]!];
        const swaps = [...carry(a, b - 1, y), ...carry(c, b + 1, y)];
        if (swaps.length > 1 && swaps.length <= reach && isOpen(a, c, y)) yield swaps;
      }
      if (y + 2 >= PANEL_VISIBLE_HEIGHT || !places[y + 1]!.length || !places[y + 2]!.length || !row.length) continue;
      for (let x = 0; x < PANEL_WIDTH; x++) {
        const swaps: Spot[] = [];
        for (let up = 2; up >= 0; up--) {
          const from = places[y + up]!.filter((place) => isOpen(place, x, y + up)).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
          if (from === undefined) {
            swaps.length = 0;
            break;
          }
          swaps.push(...carry(from, x, y + up));
        }
        if (swaps.length > 1 && swaps.length <= reach) yield swaps;
      }
    }
  }
}

/** Takes the top panel of the highest column over to where it drops. */
function flatten(cells: Uint8Array, heights: readonly number[]): Spot[] | null {
  const highest = Math.max(...heights);
  const from = heights.indexOf(highest);
  const y = highest - 1;
  if (y < 0 || y >= PANEL_VISIBLE_HEIGHT || !isPanel(cells[cellAt(from, y)]!)) return null;
  const edges = heights.flatMap((height, x) => (height <= highest - FLAT ? [x] : []));
  const to = edges.sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0];
  if (to === undefined) return null;
  const swaps = carry(from, to, y);
  return swaps.every(({ x }) => [x, x + 1].every((at) => cells[cellAt(at, y)] === Tile.Empty || isPanel(cells[cellAt(at, y)]!))) ? swaps : null;
}

/** Moves the cursor to each spot in turn and swaps there. */
function pressesFor(cursor: Spot, swaps: readonly Spot[]): number[] {
  const presses: number[] = [];
  let { x, y } = cursor;
  for (const spot of swaps) {
    for (; x !== spot.x; x += Math.sign(spot.x - x)) presses.push(spot.x > x ? Button.Right : Button.Left);
    for (; y !== spot.y; y += Math.sign(spot.y - y)) presses.push(spot.y > y ? Button.Up : Button.SoftDrop);
    presses.push(Button.Swap);
  }
  return presses;
}

function* search(view: BoardView, skill: CpuSkill, report?: (options: RatedPlan<Plan>[]) => void): Generator<void, Plan[]> {
  const cells = view.cells.slice();
  const cursor = view.cursor!;
  /** Lower levels only see what clears at once, not what comes of it. */
  const looksAhead = skill.lookAhead >= 2;
  const isClearing = view.clearing.length > 0;
  for (const { x, y, tile } of view.clearing) cells[cellAt(x, y)] = isPanel(tile) && skill.extendsChains ? GOING : STUCK;
  const chain = skill.extendsChains && isClearing ? (view.streaks.find((streak) => streak.kind === "chain")?.length ?? 1) : 0;
  const heights = Array.from({ length: PANEL_WIDTH }, (_, x) => heightOf(cells, x));
  const highest = Math.max(...heights);

  const options: { plan: Plan; score: number }[] = [];
  const add = (swaps: readonly Spot[], value: number) => {
    const plan = pressesFor(cursor, swaps);
    options.push({ plan, score: Math.floor((value * 10_000) / (skill.thinkFrames + plan.length * skill.inputFrames)) });
  };
  /** What happens anyway doesn't count for a plan. */
  const anyway = playOut(cells.slice(), chain);
  let boards = 0;
  for (const swaps of waysOf(cells, skill.reach)) {
    const after = cells.slice();
    for (const { x, y } of swaps) {
      const at = cellAt(x, y);
      [after[at], after[at + 1]] = [after[at + 1]!, after[at]!];
    }
    const outcome = playOut(after, chain);
    const panels = outcome.panels - anyway.panels;
    const units = looksAhead && highest < HIGH ? outcome.units - anyway.units : 0;
    const digs = skill.reach > 1 && outcome.garbage > anyway.garbage;
    const value = panels + units * UNIT_VALUE + (digs ? GARBAGE_VALUE : 0);
    if (panels > 0 && value > 0) add(swaps, value);
    if (++boards % BOARDS_PER_FRAME === 0) yield;
  }
  const spread = highest - Math.min(...heights);
  if (spread > FLAT) {
    const swaps = flatten(cells, heights);
    if (swaps) add(swaps, (spread - FLAT) * FLATTEN_VALUE * (highest >= HIGH ? 3 : 1));
  }
  options.sort((a, b) => b.score - a.score);
  const plans = options.map(({ plan }) => plan);
  const mayRaise = !isClearing && view.waitingGarbage === 0;
  if (looksAhead && mayRaise && highest <= LOW_STACK + skill.lookAhead - 2) plans.unshift([Button.Raise]);
  // Nothing to do: look again a little later.
  if (plans.length === 0) plans.push(mayRaise && highest < LOW_STACK ? [Button.Raise] : [0]);
  if (report) {
    const unscored = plans.slice(0, plans.length - options.length);
    report([
      ...unscored.map((plan) => ({ plan, score: null, scoreKind: null, ahead: null })),
      ...options.map((option) => ({ ...option, scoreKind: "clearRate" as const, ahead: null })),
    ]);
  }
  return plans;
}

const nameOf = (mask: number) => (Object.keys(Button) as ButtonName[]).find((name) => Button[name] === mask)!;

/** Panel has no falling piece, so a CPU decides again whenever it has done what it planned. */
export const panelPlanner: CpuPlanner<Plan> = {
  decides: (before) => before === null,
  search,
  steer: (_view, plan, presses) => (presses < plan.length ? tap(plan[presses]!) : null),
  // No button at all is waiting.
  describe: (plan) => ({ kind: "press", buttons: plan.filter((mask) => mask !== 0).map(nameOf) }),
};
