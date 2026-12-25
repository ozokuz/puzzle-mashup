import type { BoardView } from "../boardView";
import { Button, type ButtonName } from "../buttons";
import { chainUnits, comboBlocks } from "../panel/panelAttack";
import { isPanel, isPanelGarbage, matchedCells } from "../panel/panelCells";
import { PANEL_VISIBLE_HEIGHT, PANEL_WIDTH, RAISE_FRAMES } from "../panel/panelRules";
import { UNITS_PER_ROW } from "../garbage";
import { Tile } from "../tiles";
import { tap, type CpuCharacter, type CpuPlanner, type ReportOptions } from "./planner";
import { boldness, devotion, type CpuPersonality } from "./playstyles";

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
/** What a bold CPU adds to that, and to the worth of an attack as a share. A careful one takes it away. */
const BOLD = { rows: 1.5, attack: 0.3 };
/** Many smaller chains: what an attack sends beyond that of a chain this long counts for little or nothing, so it doesn't wait for one. */
const SMALL_CHAINS = { links: 4, beyond: 0.5 };
/** Large chains: how many more rows it stacks up, how much more an attack is worth to it, and how much less a clear without one, while there is room. */
const LARGE_CHAINS = { rows: 2.5, attack: 0.75, plain: -0.6 };
/** A CPU that looks ahead brings in more panels while its stack is no higher than this. */
const LOW_STACK = 4;
/** No raise lifts the stack higher than this, waiting garbage included. The top row is the 12th. */
const RAISE_LIMIT = 11;
/** A raise for more panels, although there is something to clear, stays below this. */
const EAGER_RAISE_LIMIT = 9;
/** A board on the way to a clear costs about as much as this many others. */
const STEP_COST = 4;
/** The most frames for one decision: the least that level 6 thinks for, so its first press never waits for the search. */
const DECISION_FRAMES = 6;
/** Frames until panels have dropped, before the next swap can use them. */
const DROP_FRAMES = 16;

/** Counts the boards of one decision over all its searches. */
class Effort {
  private boards = 0;
  private readonly most = DECISION_FRAMES * BOARDS_PER_FRAME - 1;

  isEnough(cost = 1): boolean {
    return this.boards + cost > this.most;
  }

  /** Returns whether this frame's share is used up. Then yield. */
  spend(cost = 1): boolean {
    this.boards += cost;
    return this.boards % BOARDS_PER_FRAME < cost;
  }
}

const cellAt = (x: number, y: number) => y * PANEL_WIDTH + x;

function heightOf(cells: Uint8Array, x: number): number {
  for (let y = cells.length / PANEL_WIDTH - 1; y >= 0; y--) if (cells[cellAt(x, y)] !== Tile.Empty) return y + 1;
  return 0;
}

const heightsOf = (cells: Uint8Array) => Array.from({ length: PANEL_WIDTH }, (_, x) => heightOf(cells, x));

/** Whether a swap can move what is here. */
function isFree(cells: Uint8Array, x: number, y: number): boolean {
  const tile = cells[cellAt(x, y)]!;
  return tile === Tile.Empty || isPanel(tile);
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

/** Whether a panel carried along row `y` stays in it at `x`: it takes a panel's place, or something is below. */
function carries(cells: Uint8Array, x: number, y: number): boolean {
  const tile = cells[cellAt(x, y)]!;
  return isPanel(tile) || (tile === Tile.Empty && (y === 0 || cells[cellAt(x, y - 1)] !== Tile.Empty));
}

/** Every way worth trying: all single swaps, and bringing three of a color together over longer ways. */
function* waysOf(cells: Uint8Array, reach: number): Generator<Spot[]> {
  /** Whether a panel can be carried there without dropping. */
  const isOpen = (from: number, to: number, y: number) => {
    for (let x = Math.min(from, to); x <= Math.max(from, to); x++) if (!carries(cells, x, y)) return false;
    return true;
  };
  for (let y = 0; y < PANEL_VISIBLE_HEIGHT; y++) {
    for (let x = 0; x < PANEL_WIDTH - 1; x++) {
      const [left, right] = [cells[cellAt(x, y)], cells[cellAt(x + 1, y)]];
      if (left !== right && isFree(cells, x, y) && isFree(cells, x + 1, y)) yield [{ x, y }];
    }
  }
  for (let color: number = Tile.PanelRed; color <= Tile.PanelPurple; color++) {
    /** Per row, where the color is. */
    const places = Array.from({ length: PANEL_VISIBLE_HEIGHT }, (_, y) =>
      Array.from({ length: PANEL_WIDTH }, (_, x) => x).filter((x) => cells[cellAt(x, y)] === color),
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

/** The fewest swaps that make something clear, or null. */
function leastSwaps(cells: Uint8Array, reach: number): number | null {
  if (hasLine(cells)) return 0;
  let least: number | null = null;
  for (const swaps of waysOf(cells, reach)) {
    if (least !== null && swaps.length >= least) continue;
    const after = swapped(cells, swaps);
    settle(after);
    if (hasLine(after)) least = swaps.length;
  }
  return least;
}

interface Drop {
  from: number;
  to: number;
  swaps: Spot[];
}

/** Every way to carry a panel along its row to where it drops. */
function* dropsOf(cells: Uint8Array): Generator<Drop> {
  for (let y = 0; y < PANEL_VISIBLE_HEIGHT; y++) {
    for (let from = 0; from < PANEL_WIDTH; from++) {
      if (!isPanel(cells[cellAt(from, y)]!)) continue;
      for (const step of [-1, 1]) {
        let to = from + step;
        while (to >= 0 && to < PANEL_WIDTH && carries(cells, to, y)) to += step;
        if (to >= 0 && to < PANEL_WIDTH && cells[cellAt(to, y)] === Tile.Empty) yield { from, to, swaps: carry(from, to, y) };
      }
    }
  }
}

/** Takes the top panel of the column with the most panels over to where it drops. Garbage may lie on it. */
function flatten(cells: Uint8Array, heights: readonly number[]): Spot[] | null {
  const highest = Math.max(...heights);
  for (let from = 0; from < PANEL_WIDTH; from++) {
    if (heights[from] !== highest) continue;
    let y = PANEL_VISIBLE_HEIGHT - 1;
    while (y >= 0 && !isPanel(cells[cellAt(from, y)]!)) y--;
    const edges = heights.flatMap((height, x) => (height <= highest - FLAT ? [x] : []));
    for (const to of edges.sort((a, b) => Math.abs(a - from) - Math.abs(b - from))) {
      const swaps = carry(from, to, y);
      // If a panel is there already, because garbage lies between them, the two would only trade places, again and again.
      if (cells[cellAt(to, y)] !== Tile.Empty) continue;
      if (swaps.every(({ x }) => isFree(cells, x, y) && isFree(cells, x + 1, y))) return swaps;
    }
  }
  return null;
}

/** The drop that evens the columns out the most, or null. It never undoes another, so it can't go back and forth. */
function evenOut(cells: Uint8Array, heights: readonly number[]): Spot[] | null {
  let best: Drop | null = null;
  const gain = ({ from, to }: Drop) => heights[from]! - heights[to]!;
  for (const drop of dropsOf(cells)) {
    if (gain(drop) < 2) continue;
    if (!best || gain(drop) > gain(best) || (gain(drop) === gain(best) && drop.swaps.length < best.swaps.length)) best = drop;
  }
  return best && best.swaps;
}

function swapped(cells: Uint8Array, swaps: readonly Spot[]): Uint8Array {
  const after = cells.slice();
  for (const { x, y } of swaps) {
    const at = cellAt(x, y);
    [after[at], after[at + 1]] = [after[at + 1]!, after[at]!];
  }
  return after;
}

/**
 * The fewest swaps, up to `reach`, that make a clear, whichever panels they move. It looks at every order of swaps,
 * so it also finds what `waysOf` leaves out, such as making room for a panel to drop. Only the swaps up to the first
 * drop come back, because the rest has to wait for it. The clear has to add to what happens `anyway`. It gives up
 * when this decision has looked at enough boards.
 */
function* slide(cells: Uint8Array, reach: number, chain: number, anyway: Outcome, effort: Effort): Generator<void, Spot[] | null> {
  if (hasLine(cells)) return null;
  const seen = new Set([cells.join()]);
  let edge: { cells: Uint8Array; swaps: Spot[]; drops: boolean }[] = [{ cells, swaps: [], drops: false }];
  for (let depth = 1; depth <= reach && edge.length > 0; depth++) {
    const next: typeof edge = [];
    for (const from of edge) {
      for (const [spot] of waysOf(from.cells, 1)) {
        if (effort.isEnough()) return null;
        if (effort.spend()) yield;
        const after = swapped(from.cells, [spot!]);
        const before = after.slice();
        settle(after);
        const key = after.join();
        if (seen.has(key)) continue;
        seen.add(key);
        const swaps = from.drops ? from.swaps : [...from.swaps, spot!];
        if (hasLine(after)) {
          const outcome = playOut(after, chain);
          if (outcome.panels > anyway.panels && outcome.units >= anyway.units) return swaps;
          continue;
        }
        next.push({ cells: after, swaps, drops: from.drops || after.some((tile, at) => tile !== before[at]) });
      }
    }
    edge = next;
  }
  return null;
}

/** How far the panels of each color are, sideways, from standing in one column: 0 when every color does. */
function scatter(cells: Uint8Array): number {
  let sum = 0;
  for (let color: number = Tile.PanelRed; color <= Tile.PanelPurple; color++) {
    const columns: number[] = [];
    for (let x = 0; x < PANEL_WIDTH; x++) for (let at = x; at < cells.length; at += PANEL_WIDTH) if (cells[at] === color) columns.push(x);
    const middle = columns[columns.length >> 1] ?? 0;
    for (const x of columns) sum += Math.abs(x - middle);
  }
  return sum;
}

/**
 * For when nothing else is left to do: the swap that brings panels of a color closest to lining up, for when
 * the garbage between them has gone. It always lowers `scatter`, so by itself it can't go back and forth. It takes
 * nothing from what happens `anyway`.
 */
function* gather(cells: Uint8Array, chain: number, anyway: Outcome, effort: Effort): Generator<void, Spot | null> {
  let best: Spot | null = null;
  let least = scatter(cells);
  for (const swaps of waysOf(cells, 1)) {
    if (effort.isEnough()) break;
    if (effort.spend()) yield;
    const after = swapped(cells, swaps);
    settle(after);
    const left = scatter(after);
    if (left >= least) continue;
    const outcome = playOut(swapped(cells, swaps), chain);
    if (outcome.panels < anyway.panels || outcome.units < anyway.units || outcome.garbage < anyway.garbage) continue;
    least = left;
    best = swaps[0]!;
  }
  return best;
}

/**
 * The nearest two panels to trade when nothing at all is useful, or one to move if no two can trade. It doesn't
 * help: it only keeps the CPU from standing still. The next decision may well undo it.
 */
function pastime(cells: Uint8Array, cursor: Spot): Spot | null {
  const spots = [...waysOf(cells, 1)].map(([spot]) => spot!);
  const trades = spots.filter(({ x, y }) => isPanel(cells[cellAt(x, y)]!) && isPanel(cells[cellAt(x + 1, y)]!));
  const distance = ({ x, y }: Spot) => Math.abs(x - cursor.x) + Math.abs(y - cursor.y);
  return (trades.length > 0 ? trades : spots).sort((a, b) => distance(a) - distance(b))[0] ?? null;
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

/** How high the stack gets if the player raises it now and all waiting garbage lands. */
function heightAfterRaise({ cells, waitingGarbage }: BoardView): number {
  const highest = Math.max(...heightsOf(cells));
  return highest + Math.ceil(waitingGarbage / UNITS_PER_ROW) + 1;
}

/** What a CPU's playstyle and personality make of the numbers above. */
interface Taste {
  high: number;
  lowStack: number;
  /** Whether attacks count even for a CPU that doesn't look ahead. */
  valuesAttacks: boolean;
  /** What a clear's attack is worth, besides its panels. */
  attackValue(units: number): number;
  /** Times the value of a clear that sends nothing while there is room and no garbage. */
  plainWorth: number;
}

function tasteOf(character: CpuPersonality): Taste {
  const { playstyle, variation } = character;
  const isSmall = playstyle === "smallChains";
  const forLarge = playstyle === "largeChains" ? devotion(character) : 0;
  const bold = boldness(character);
  const unitValue = UNIT_VALUE * (1 + bold * BOLD.attack) * (1 + LARGE_CHAINS.attack * forLarge);
  const enough = isSmall ? chainUnits(SMALL_CHAINS.links) : Infinity;
  return {
    high: HIGH + Math.round(bold * BOLD.rows),
    lowStack: LOW_STACK + Math.round(LARGE_CHAINS.rows * forLarge),
    valuesAttacks: isSmall,
    attackValue: (units) => unitValue * (units <= enough ? units : enough + (units - enough) * SMALL_CHAINS.beyond * variation),
    plainWorth: 1 + LARGE_CHAINS.plain * forLarge,
  };
}

function* search(view: BoardView, skill: CpuCharacter, report?: ReportOptions<Plan>): Generator<void, Plan[]> {
  const cells = view.cells.slice();
  const cursor = view.cursor!;
  /** Lower levels only see what clears at once, not what comes of it. */
  const looksAhead = skill.lookAhead >= 2;
  const { high, lowStack, valuesAttacks, attackValue, plainWorth } = tasteOf(skill);
  const isClearing = view.clearing.length > 0;
  for (const { x, y, tile } of view.clearing) cells[cellAt(x, y)] = isPanel(tile) && skill.extendsChains ? GOING : STUCK;
  const chain = skill.extendsChains && isClearing ? (view.streaks.find((streak) => streak.kind === "chain")?.length ?? 1) : 0;
  const heights = heightsOf(cells);
  const highest = Math.max(...heights);
  /** Garbage is nothing to work with, so only panels count here. */
  const panelHeights = Array.from({ length: PANEL_WIDTH }, (_, x) => {
    let panels = 0;
    for (let at = x; at < cells.length; at += PANEL_WIDTH) if (isPanel(cells[at]!)) panels++;
    return panels;
  });
  const mostPanels = Math.max(...panelHeights);

  const options: { plan: Plan; score: number }[] = [];
  /** `later` is the frames that it takes after the plan until it is worth its value. */
  const add = (swaps: readonly Spot[], value: number, later = 0) => {
    const plan = pressesFor(cursor, swaps);
    options.push({ plan, score: Math.floor((value * 10_000) / (skill.thinkFrames + plan.length * skill.inputFrames + later)) });
  };
  /** What happens anyway doesn't count for a plan. */
  const anyway = playOut(cells.slice(), chain);
  /** Includes a match that the last swap has made and that the board hasn't noticed yet. */
  const isBusy = isClearing || anyway.panels > 0;
  const effort = new Effort();
  for (const swaps of waysOf(cells, skill.reach)) {
    if (effort.isEnough()) break;
    const after = swapped(cells, swaps);
    const outcome = playOut(after, chain);
    const panels = outcome.panels - anyway.panels;
    const units = (looksAhead || valuesAttacks) && highest < high ? outcome.units - anyway.units : 0;
    const digs = skill.reach > 1 && outcome.garbage > anyway.garbage;
    const isPlain = units <= 0 && !digs && view.waitingGarbage === 0 && highest < high;
    const value = (panels + attackValue(units) + (digs ? GARBAGE_VALUE : 0)) * (isPlain ? plainWorth : 1);
    if (panels > 0 && value > 0) add(swaps, value);
    if (effort.spend()) yield;
  }
  // Nothing clears yet: drop a panel so that the next plan clears.
  if (options.length === 0 && anyway.panels === 0 && skill.reach > 2) {
    for (const drop of dropsOf(cells)) {
      if (effort.isEnough(STEP_COST)) break;
      if (effort.spend(STEP_COST)) yield;
      const after = swapped(cells, drop.swaps);
      settle(after);
      const swaps = leastSwaps(after, skill.reach);
      if (swaps !== null) add(drop.swaps, 3, DROP_FRAMES + skill.thinkFrames + 2 * swaps * skill.inputFrames);
    }
  }
  const spread = mostPanels - Math.min(...panelHeights);
  if (spread > FLAT) {
    const swaps = flatten(cells, panelHeights);
    if (swaps) add(swaps, (spread - FLAT) * FLATTEN_VALUE * (highest >= high ? 3 : 1));
  }
  options.sort((a, b) => b.score - a.score);
  const plans = options.map(({ plan }) => plan);
  const raised = heightAfterRaise(view);
  if (looksAhead && !isBusy && view.waitingGarbage === 0 && raised <= EAGER_RAISE_LIMIT && mostPanels <= lowStack + skill.lookAhead - 2) {
    plans.unshift([Button.Raise]);
  }
  if (plans.length === 0) {
    const even = evenOut(cells, panelHeights);
    if (even) plans.push(pressesFor(cursor, even));
    else if (!isBusy && raised <= RAISE_LIMIT) plans.push([Button.Raise]);
    else {
      // `gather` first, because it is short and `slide` takes all the time that is left.
      const swap = (yield* gather(cells, chain, anyway, effort)) ?? (isBusy ? null : pastime(cells, cursor));
      const swaps = (skill.reach > 2 ? yield* slide(cells, skill.reach, chain, anyway, effort) : null) ?? (swap && [swap]);
      // Nothing to do: look again a little later.
      plans.push(swaps ? pressesFor(cursor, swaps) : [0]);
    }
  }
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
  steer(view, plan, presses) {
    if (presses >= plan.length) return null;
    // The stack may have risen, or garbage arrived, since the CPU decided.
    if (plan[presses] === Button.Raise) return heightAfterRaise(view) > RAISE_LIMIT ? null : { ...tap(Button.Raise), keeps: true };
    return tap(plan[presses]!);
  },
  /** The stack stops as soon as Raise is let go, so it stays down until the row is in. */
  keepsHolding(view, frames) {
    // It is less far up than the button has brought it, so the row is in, or something holds it up.
    const isOver = (view.rising!.sixteenths * RAISE_FRAMES) / 16 < frames;
    return !isOver && view.clearing.length === 0 && heightAfterRaise(view) <= RAISE_LIMIT;
  },
  // No button at all is waiting.
  describe: (plan) => ({ kind: "press", buttons: plan.filter((mask) => mask !== 0).map(nameOf) }),
};
