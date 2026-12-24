import type { BoardContext, GameModule, GameBoardSetup } from "../board";
import type { PlacedTile } from "../boardView";
import { Button } from "../buttons";
import type { RulePreset } from "../gameModes";
import { UNITS_PER_ROW } from "../garbage";
import { createStream, nextInt, type BoardSeeds, type RandomStream } from "../random";
import { stepSideways, type SidewaysRepeat } from "../repeat";
import { rowsUsed, Tile } from "../tiles";
import { chainUnits, comboBlocks } from "./panelAttack";
import { garbageTile, isPanel, isPanelGarbage, matchedCells } from "./panelCells";
import {
  clearFrames, GARBAGE_GAP_FRAMES, HOVER_FRAMES, MAX_PAUSE_FRAMES, PANEL_HEIGHT, PANEL_RULES, PANEL_START_ROWS,
  PANEL_VISIBLE_HEIGHT, PANEL_WIDTH, PAUSE_FRAMES, RAISE_FRAMES, SWAP_FRAMES, TURNED_HOVER_FRAMES, type PanelRules,
} from "./panelRules";

/** What a cell is busy with. Empty cells can be Swapping too, so that nothing falls into a swap. */
const Phase = { Still: 0, Swapping: 1, Hovering: 2, Falling: 3, Clearing: 4 } as const;

interface GarbageBlock {
  x: number;
  /** The bottom row. May be far above the board while the block comes in. */
  y: number;
  width: number;
  height: number;
  /** Frames until the bottom row turns into panels, or 0. */
  turning: number;
  /** Still on its way down from the top for the first time. */
  entering: boolean;
}

export interface PanelState {
  rulePreset: RulePreset;
  /** Four lists with one entry per cell, bottom row first, hidden row included. Garbage is a plain `Tile.PanelGarbage`. */
  tiles: number[];
  phases: number[];
  /** Frames left in the phase. */
  timers: number[];
  /** 1 for a panel that continues the chain if it clears. */
  chaining: number[];
  blocks: GarbageBlock[];
  /** Rows on their way up from below. Always at least one. */
  next: number[][];
  pieceStream: RandomStream;
  /** For the colors of panels made from garbage. */
  colorStream: RandomStream;
  /** The left one of its two cells. */
  cursor: { x: number; y: number };
  heldBefore: number;
  sideways: SidewaysRepeat;
  upDown: SidewaysRepeat;
  /** Out of `riseGoal`. */
  riseProgress: number;
  /** The player is bringing in a whole row, or has asked for one during a clear or chain. */
  raising: boolean;
  /** Frames for which the stack doesn't rise. */
  pause: number;
  /** Idle frames spent at the top. */
  idleAtTop: number;
  /** Clears in the current chain, or 0. */
  chain: number;
  /** Frames until more garbage may come in. */
  garbageGap: number;
}

const LETTERS = "RGBYP";
const TOP_ROW = PANEL_VISIBLE_HEIGHT - 1;
/** Rise is counted finely enough for both the normal speed and the player's to be whole numbers. */
const RISE_SCALE = 10 * RAISE_FRAMES;

const rulesOf = (state: PanelState): PanelRules => PANEL_RULES[state.rulePreset];
const riseGoal = (state: PanelState): number => rulesOf(state).riseFrames * RISE_SCALE;
const cellAt = (x: number, y: number): number => y * PANEL_WIDTH + x;

/**
 * In a prepared board, letters are colors, and "#" and "=" are garbage. A rectangle of one of those
 * signs is one block. `pieces` are the rows that rise first, six letters each.
 */
function create(setup: GameBoardSetup, seeds: BoardSeeds): PanelState {
  const cells = PANEL_WIDTH * PANEL_HEIGHT;
  const list = () => new Array<number>(cells).fill(0);
  const pieces = setup.start?.pieces ?? "";
  if (pieces.length % PANEL_WIDTH !== 0) throw new Error("Rising rows have six letters each");
  const state: PanelState = {
    rulePreset: setup.rulePreset,
    tiles: list(),
    phases: list(),
    timers: list(),
    chaining: list(),
    blocks: [],
    next: (pieces.match(/.{6}/g) ?? []).map((row) => [...row].map(colorOf)),
    pieceStream: createStream(seeds.pieces),
    colorStream: createStream(seeds.other),
    cursor: { x: 2, y: PANEL_START_ROWS - 1 },
    heldBefore: 0,
    sideways: { direction: 0, wait: 0 },
    upDown: { direction: 0, wait: 0 },
    riseProgress: 0,
    raising: false,
    pause: 0,
    idleAtTop: 0,
    chain: 0,
    garbageGap: 0,
  };
  if (setup.start) placeRows(state, setup.start.rows);
  else {
    // Dealt from the top down, the way rows rise.
    for (let y = PANEL_START_ROWS - 1; y >= 0; y--) {
      dealRow(state, y + 1).forEach((tile, x) => (state.tiles[cellAt(x, y)] = tile));
    }
  }
  keepNext(state);
  return state;
}

function colorOf(letter: string): number {
  const index = LETTERS.indexOf(letter);
  if (index < 0) throw new Error(`Unknown panel "${letter}"`);
  return Tile.PanelRed + index;
}

function placeRows(state: PanelState, rows: string[]): void {
  if (rows.length > PANEL_HEIGHT) throw new Error(`A Panel board has ${PANEL_HEIGHT} rows, not ${rows.length}`);
  const signs = [...rows].reverse();
  signs.forEach((row, y) => {
    if (row.length !== PANEL_WIDTH) throw new Error(`A Panel row has ${PANEL_WIDTH} cells: "${row}"`);
    [...row].forEach((sign, x) => {
      if (sign === "." || state.tiles[cellAt(x, y)] !== Tile.Empty) return;
      if (sign !== "#" && sign !== "=") {
        state.tiles[cellAt(x, y)] = colorOf(sign);
        return;
      }
      let width = 1;
      while (row[x + width] === sign) width++;
      let height = 1;
      while (signs[y + height]?.slice(x, x + width) === sign.repeat(width)) height++;
      const block = { x, y, width, height, turning: 0, entering: false };
      state.blocks.push(block);
      fillBlock(state, block, Tile.PanelGarbage);
    });
  });
}

/** A new row to go below row `above`, without a ready-made match with itself or the two rows over it. */
function dealRow(state: PanelState, above: number): number[] {
  const row: number[] = [];
  for (let x = 0; x < PANEL_WIDTH; x++) {
    const over = state.tiles[cellAt(x, above)];
    row.push(dealColor(state, state.pieceStream, row, over === state.tiles[cellAt(x, above + 1)] ? over : undefined));
  }
  return row;
}

/** A random color that isn't `barred` and doesn't make three in a row at the end of `row`. */
function dealColor(state: PanelState, stream: RandomStream, row: readonly number[], barred?: number): number {
  const twice = row.at(-1) === row.at(-2) ? row.at(-1) : undefined;
  const colors = Array.from({ length: rulesOf(state).colors }, (_, i) => Tile.PanelRed + i);
  const allowed = colors.filter((color) => color !== twice && color !== barred);
  return allowed[nextInt(stream, allowed.length)]!;
}

function keepNext(state: PanelState): void {
  if (state.next.length === 0) state.next.push(dealRow(state, 0));
}

function setCell(state: PanelState, at: number, tile: number, phase: number = Phase.Still, timer = 0, chaining = 0): void {
  state.tiles[at] = tile;
  state.phases[at] = phase;
  state.timers[at] = timer;
  state.chaining[at] = chaining;
}

/** Writes the part of a block that is on the board. */
function fillBlock(state: PanelState, { x, y, width, height }: GarbageBlock, tile: number): void {
  for (let row = y; row < Math.min(y + height, PANEL_HEIGHT); row++) {
    for (let column = x; column < x + width; column++) setCell(state, cellAt(column, row), tile);
  }
}

function isSolid(state: PanelState, x: number, y: number): boolean {
  if (y < 0) return true;
  if (y < PANEL_HEIGHT) return state.tiles[cellAt(x, y)] !== Tile.Empty;
  return state.blocks.some((b) => x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height);
}

/** Something is clearing or turning. */
function isClearing(state: PanelState): boolean {
  return state.phases.includes(Phase.Clearing) || state.blocks.some((block) => block.turning > 0);
}

/** A clear isn't over until what it set in motion has come to rest, because that can continue the chain. */
function isChaining(state: PanelState): boolean {
  return state.chaining.includes(1) || isClearing(state);
}

function step(state: PanelState, buttons: number, context: BoardContext): void {
  const pressed = buttons & ~state.heldBefore;
  state.heldBefore = buttons;
  moveCursor(state, buttons, pressed, context);
  if (pressed & Button.Swap) swap(state, context);

  finishClears(state);
  fall(state, context);
  clearMatches(state, context);
  endChain(state, context);
  if (!context.left) rise(state, buttons, pressed, context.speed);
  bringInGarbage(state, context);
  if (!context.left) watchTop(state, context);
}

/** Nothing moves, clears or hangs in the air. Rising and time at the top don't count. */
function isAtRest(state: PanelState): boolean {
  if (state.chain > 0 || state.phases.some((phase) => phase !== Phase.Still)) return false;
  return state.blocks.every(({ x, y, width, turning, entering }) =>
    turning === 0 && !entering && Array.from({ length: width }, (_, i) => isSolid(state, x + i, y - 1)).includes(true));
}

/** The sideways repeat, turned: up is right. */
function upDownAsSideways(buttons: number): number {
  return (buttons & Button.Up ? Button.Right : 0) | (buttons & Button.SoftDrop ? Button.Left : 0);
}

function moveCursor(state: PanelState, held: number, pressed: number, context: BoardContext): void {
  const { repeatDelay, repeatInterval } = rulesOf(state);
  const dx = stepSideways(state.sideways, held, pressed, repeatDelay, repeatInterval);
  const dy = stepSideways(state.upDown, upDownAsSideways(held), upDownAsSideways(pressed), repeatDelay, repeatInterval);
  const { cursor } = state;
  const x = Math.max(0, Math.min(PANEL_WIDTH - 2, cursor.x + dx));
  const y = Math.max(0, Math.min(TOP_ROW, cursor.y + dy));
  if (x === cursor.x && y === cursor.y) return;
  state.cursor = { x, y };
  context.emit({ type: "pieceMoved" });
}

function canSwap(state: PanelState, at: number): boolean {
  const { tiles, phases } = state;
  const [tile, phase, above] = [tiles[at]!, phases[at]!, at + PANEL_WIDTH];
  if (isPanelGarbage(tile) || phase === Phase.Hovering || phase === Phase.Clearing || phases[above] === Phase.Hovering) return false;
  // A swap that leaves something in the air can't be taken back.
  if (phase === Phase.Swapping) return tile === Tile.Empty ? tiles[above] === Tile.Empty : hasSupport(state, at);
  return true;
}

function hasSupport({ tiles }: PanelState, at: number): boolean {
  return at < PANEL_WIDTH || tiles[at - PANEL_WIDTH] !== Tile.Empty;
}

function swap(state: PanelState, context: BoardContext): void {
  const { tiles, chaining } = state;
  const left = cellAt(state.cursor.x, state.cursor.y);
  const right = left + 1;
  if (tiles[left] === Tile.Empty && tiles[right] === Tile.Empty) return;
  if (!canSwap(state, left) || !canSwap(state, right)) return;
  const [tile, flag] = [tiles[left]!, chaining[left]!];
  setCell(state, left, tiles[right]!, Phase.Swapping, SWAP_FRAMES, chaining[right]!);
  setCell(state, right, tile, Phase.Swapping, SWAP_FRAMES, flag);
  context.emit({ type: "panelsSwapped" });
}

/** Removes panels whose clear is over, and turns the bottom row of blocks that were beside one. */
function finishClears(state: PanelState): void {
  const { tiles, phases, timers } = state;
  const emptied: number[] = [];
  for (let at = 0; at < tiles.length; at++) {
    if (phases[at] !== Phase.Clearing || --timers[at]! > 0) continue;
    setCell(state, at, Tile.Empty);
    emptied.push(at);
  }
  for (const at of emptied) {
    // Everything stacked on it can continue the chain.
    for (let above = at + PANEL_WIDTH; above < tiles.length && isPanel(tiles[above]!); above += PANEL_WIDTH) {
      if (phases[above] === Phase.Clearing) break;
      if (phases[above] === Phase.Still) setCell(state, above, tiles[above]!, Phase.Hovering, HOVER_FRAMES + 1, 1);
      else state.chaining[above] = 1;
    }
  }
  for (const block of state.blocks) if (block.turning > 0 && --block.turning === 0) turnRow(state, block);
  state.blocks = state.blocks.filter((block) => block.height > 0);
}

function turnRow(state: PanelState, block: GarbageBlock): void {
  const row: number[] = [];
  for (let i = 0; i < block.width; i++) {
    row.push(dealColor(state, state.colorStream, row));
    setCell(state, cellAt(block.x + i, block.y), row[i]!, Phase.Hovering, TURNED_HOVER_FRAMES + 1, 1);
  }
  block.y++;
  block.height--;
}

/** Bottom row first, so that a stack falls together. */
function fall(state: PanelState, context: BoardContext): void {
  state.blocks.sort((a, b) => a.y - b.y || a.x - b.x);
  /** Per column, the row that something fell out of on this frame. */
  const left = new Array<number>(PANEL_WIDTH).fill(-1);
  let nextBlock = 0;
  const dropBlocks = (row: number) => {
    for (; nextBlock < state.blocks.length && state.blocks[nextBlock]!.y <= row; nextBlock++) {
      dropBlock(state, state.blocks[nextBlock]!, left, context);
    }
  };
  for (let y = 0; y < PANEL_HEIGHT; y++) {
    dropBlocks(y);
    for (let x = 0; x < PANEL_WIDTH; x++) stepCell(state, x, y, left);
  }
  dropBlocks(Infinity);
}

function dropBlock(state: PanelState, block: GarbageBlock, left: number[], context: BoardContext): void {
  if (block.turning > 0) return;
  const columns = Array.from({ length: block.width }, (_, i) => block.x + i);
  if (columns.some((x) => isSolid(state, x, block.y - 1))) {
    if (block.entering) context.emit({ type: "garbageLanded", units: block.width * block.height });
    block.entering = false;
    return;
  }
  fillBlock(state, block, Tile.Empty);
  block.y--;
  fillBlock(state, block, Tile.PanelGarbage);
  for (const x of columns) left[x] = block.y + block.height;
}

function stepCell(state: PanelState, x: number, y: number, left: number[]): void {
  const { tiles, phases, timers, chaining } = state;
  const at = cellAt(x, y);
  const tile = tiles[at]!;
  if (phases[at] === Phase.Swapping && --timers[at]! === 0) phases[at] = Phase.Still;
  if (!isPanel(tile) || phases[at] === Phase.Swapping || phases[at] === Phase.Clearing) return;
  if (phases[at] === Phase.Hovering) {
    if (--timers[at]! > 0) return;
    phases[at] = Phase.Falling;
  }

  const below = at - PANEL_WIDTH;
  if (hasSupport(state, at)) {
    // On a panel that hovers, it hovers along.
    if (y > 0 && phases[below] === Phase.Hovering) {
      phases[at] = Phase.Hovering;
      timers[at] = timers[below]!;
    } else phases[at] = Phase.Still;
    return;
  }
  if (phases[below] === Phase.Swapping) return;
  if (phases[at] === Phase.Still && left[x] !== y - 1) {
    phases[at] = Phase.Hovering;
    timers[at] = HOVER_FRAMES;
    return;
  }
  setCell(state, below, tile, Phase.Falling, 0, chaining[at]!);
  setCell(state, at, Tile.Empty);
  left[x] = y;
}

function clearMatches(state: PanelState, context: BoardContext): void {
  const { tiles, phases, chaining } = state;
  const cells = matchedCells((at) => (phases[at] === Phase.Still && isPanel(tiles[at]!) ? tiles[at]! : 0));
  if (cells.length > 0) {
    const combo = comboBlocks(cells.length);
    // A raise under way ends here. One pressed during this clear or its chain is remembered.
    if (state.chain === 0) state.raising = false;
    const continues = state.chain > 0 && cells.some((at) => chaining[at] === 1);
    if (continues || state.chain === 0) state.chain++;
    if (continues || combo.length > 0) state.pause = Math.min(MAX_PAUSE_FRAMES, state.pause + PAUSE_FRAMES);
    const blocks = blocksBeside(state, cells);
    const turningCells = blocks.reduce((sum, block) => sum + block.width, 0);
    const frames = clearFrames(cells.length + turningCells);
    for (const block of blocks) block.turning = frames;
    for (const at of cells) setCell(state, at, tiles[at]!, Phase.Clearing, clearFrames(cells.length));
    context.emit({ type: "panelsCleared", panels: cells.length, chain: continues ? state.chain : 1, blocks: blocks.length, garbage: turningCells });
    if (combo.length > 0) {
      context.emit({ type: "attack", units: combo.reduce((sum, width) => sum + width, 0), sameGame: [...combo] });
    }
  }
  // A panel that has landed without clearing can't continue the chain anymore.
  for (let at = 0; at < tiles.length; at++) {
    if (chaining[at] === 0 || phases[at] !== Phase.Still) continue;
    if (at >= PANEL_WIDTH && phases[at - PANEL_WIDTH] === Phase.Swapping) continue;
    chaining[at] = 0;
  }
}

/** The blocks touching these cells, and the blocks touching those. */
function blocksBeside(state: PanelState, cells: readonly number[]): GarbageBlock[] {
  const waiting = state.blocks.filter((block) => !block.entering && block.turning === 0 && block.y < PANEL_HEIGHT);
  const found: GarbageBlock[] = [];
  const spread = (x: number, y: number, width: number, height: number) => {
    for (let i = waiting.length - 1; i >= 0; i--) {
      const b = waiting[i]!;
      const across = Math.min(x + width, b.x + b.width) - Math.max(x, b.x);
      const along = Math.min(y + height, b.y + b.height) - Math.max(y, b.y);
      // Touching at a corner makes both 0.
      if (across < 0 || along < 0 || across + along === 0) continue;
      found.push(...waiting.splice(i, 1));
    }
  };
  for (const at of cells) spread(at % PANEL_WIDTH, Math.floor(at / PANEL_WIDTH), 1, 1);
  for (let i = 0; i < found.length; i++) spread(found[i]!.x, found[i]!.y, found[i]!.width, found[i]!.height);
  return found;
}

function endChain(state: PanelState, context: BoardContext): void {
  if (state.chain === 0 || isChaining(state)) return;
  if (state.chain >= 2) context.emit({ type: "attack", units: chainUnits(state.chain) });
  state.chain = 0;
}

/** Anything in the top visible row or above that isn't on its way in. */
function reachesTop(state: PanelState): boolean {
  for (let at = cellAt(0, TOP_ROW); at < state.tiles.length; at++) if (isPanel(state.tiles[at]!)) return true;
  return state.blocks.some((block) => !block.entering && block.y + block.height > TOP_ROW);
}

function rise(state: PanelState, held: number, pressed: number, speed: number): void {
  if (isChaining(state)) {
    // It has to wait. Only a new press counts, or a button still held from the last row would bring another.
    if (pressed & Button.Raise) state.raising = true;
    return;
  }
  if (reachesTop(state)) {
    state.raising = false;
    if (state.pause > 0) state.pause--;
    return;
  }
  if (held & Button.Raise) state.raising = true;
  if (state.raising) state.pause = 0;
  if (state.pause > 0) {
    state.pause--;
    return;
  }
  const goal = riseGoal(state);
  state.riseProgress += state.raising ? goal / RAISE_FRAMES : (speed * RISE_SCALE) / 10;
  if (state.riseProgress < goal) return;
  state.riseProgress = state.raising ? 0 : state.riseProgress - goal;
  state.raising = false;
  addRow(state);
}

function addRow(state: PanelState): void {
  for (const list of [state.tiles, state.phases, state.timers, state.chaining]) {
    list.length -= PANEL_WIDTH;
    list.unshift(...new Array<number>(PANEL_WIDTH).fill(0));
  }
  for (const block of state.blocks) {
    block.y++;
  }
  state.next.shift()!.forEach((tile, x) => setCell(state, x, tile));
  state.cursor.y = Math.min(TOP_ROW, state.cursor.y + 1);
  keepNext(state);
}

/** GDD 3.3: when nothing is clearing. Everything that lands at once comes in as one tower. */
function bringInGarbage(state: PanelState, context: BoardContext): void {
  if (state.blocks.some((block) => block.entering)) {
    state.garbageGap = GARBAGE_GAP_FRAMES;
    return;
  }
  if (state.garbageGap > 0) {
    state.garbageGap--;
    return;
  }
  if (isClearing(state)) return;
  // A stack that is too high already gets it on top.
  const hiddenRowTaken = state.tiles.slice(cellAt(0, PANEL_HEIGHT - 1)).some((tile) => tile !== Tile.Empty);
  let y = Math.max(PANEL_HEIGHT - (hiddenRowTaken ? 0 : 1), ...state.blocks.map((block) => block.y + block.height));
  for (const garbage of context.takeGarbage()) {
    for (const part of blocksOf(garbage)) {
      const block = { ...part, y, turning: 0, entering: true };
      state.blocks.push(block);
      fillBlock(state, block, Tile.PanelGarbage);
      y += block.height;
    }
  }
}

/** A full-width block, and a narrower one for the rest in a random place. */
function blocksOf({ units, roll }: { units: number; roll: number }): { x: number; width: number; height: number }[] {
  const rows = Math.floor(units / UNITS_PER_ROW);
  const rest = units % UNITS_PER_ROW;
  return [
    ...(rows > 0 ? [{ x: 0, width: PANEL_WIDTH, height: rows }] : []),
    ...(rest > 0 ? [{ x: roll % (PANEL_WIDTH - rest + 1), width: rest, height: 1 }] : []),
  ];
}

function watchTop(state: PanelState, context: BoardContext): void {
  if (!reachesTop(state)) {
    state.idleAtTop = 0;
    return;
  }
  const moving = state.phases.some((phase) => phase === Phase.Hovering || phase === Phase.Falling);
  if (moving || state.pause > 0 || isChaining(state) || state.blocks.some((block) => block.entering)) return;
  if (++state.idleAtTop >= rulesOf(state).topOutFrames) context.emit({ type: "toppedOut" });
}

function blockTiles({ x, y, width, height }: Pick<GarbageBlock, "x" | "y" | "width" | "height">, top: number): PlacedTile[] {
  const cells: PlacedTile[] = [];
  for (let row = 0; row < height && y + row < top; row++) {
    for (let i = 0; i < width; i++) cells.push({ x: x + i, y: y + row, tile: garbageTile(i, row, width, height) });
  }
  return cells;
}

export const panelBoard: GameModule<PanelState> = {
  rulePresets: ["classic", "modern"],
  create,
  step,
  activity: (state) => (isAtRest(state) ? "rest" : "settling"),
  garbageShape(garbage) {
    let y = 0;
    const cells = blocksOf(garbage).flatMap((block) => {
      const placed = blockTiles({ ...block, y }, Infinity);
      y += block.height;
      return placed;
    });
    return { width: PANEL_WIDTH, height: y, cells };
  },
  // A block at rest can reach higher than the cells do.
  stackHeight: ({ tiles, blocks }) => ({
    rows: Math.max(rowsUsed(tiles.map((tile) => (isPanel(tile) ? tile : Tile.Empty)), PANEL_WIDTH), ...blocks.map(({ y, height, entering }) => (entering ? 0 : y + height))),
    of: PANEL_VISIBLE_HEIGHT,
  }),
  view(state) {
    const cells = Uint8Array.from(state.tiles);
    const clearing: PlacedTile[] = [];
    for (const block of state.blocks) {
      const placed = blockTiles(block, PANEL_HEIGHT);
      for (const { x, y, tile } of placed) cells[cellAt(x, y)] = tile;
      if (block.turning > 0) clearing.push(...placed);
    }
    state.phases.forEach((phase, at) => {
      if (phase === Phase.Clearing) clearing.push({ x: at % PANEL_WIDTH, y: Math.floor(at / PANEL_WIDTH), tile: state.tiles[at]! });
    });
    const sixteenths = Math.floor((state.riseProgress * 16) / riseGoal(state));
    return {
      width: PANEL_WIDTH,
      height: PANEL_HEIGHT,
      visibleHeight: PANEL_VISIBLE_HEIGHT,
      cells,
      falling: [],
      ghost: [],
      clearing,
      next: [],
      hold: null,
      cursor: { ...state.cursor, width: 2 },
      rising: { sixteenths, row: sixteenths > 0 ? [...state.next[0]!] : [] },
      streaks: state.chain >= 2 ? [{ kind: "chain", length: state.chain }] : [],
    };
  },
};
