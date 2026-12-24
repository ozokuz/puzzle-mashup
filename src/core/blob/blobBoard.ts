import type { BoardContext, GameModule, GameBoardSetup } from "../board";
import type { PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { fall, fallsFirst, isAtRest, lockDelayOver, newLockDelay, nextPiece, type LockDelay } from "../falling";
import type { RulePreset } from "../gameModes";
import { moveSideways } from "../handling";
import { createStream, nextInt, shuffledColumns, type RandomStream } from "../random";
import { stepSideways, type SidewaysRepeat } from "../repeat";
import { rowsUsed, Tile } from "../tiles";
import { columnHeight, garbageBeside, pop, poppingGroups, settle } from "./blobCells";
import {
  BLOB_HEIGHT, BLOB_RULES, BLOB_SPAWN_X, BLOB_SPAWN_Y, BLOB_VISIBLE_HEIGHT, BLOB_WIDTH, LINK_FRAMES, SETTLE_FRAMES,
  type BlobRules,
} from "./blobRules";
import { linkPoints, POINTS_PER_UNIT } from "./blobScore";

/** Two tiles: the pivot, then the satellite that turns around it. */
type Pair = [number, number];

interface FallingPair {
  tiles: Pair;
  /** The pivot's cell. */
  x: number;
  y: number;
  /** Clockwise quarter turns from the satellite above the pivot. */
  rotation: number;
}

/** What the board does between two pairs. */
interface Settling {
  /** Frames until the board looks for groups, or until the next pair if garbage has landed. */
  frames: number;
  /** Links popped so far. */
  chain: number;
  garbageLanded: boolean;
}

export interface BlobState {
  rulePreset: RulePreset;
  /** Locked tiles, bottom row first, hidden row included. Always settled. */
  cells: number[];
  falling: FallingPair;
  /** Null while a pair is in play. */
  settling: Settling | null;
  /** Upcoming pairs, always at least as many as are shown. */
  next: Pair[];
  pieceStream: RandomStream;
  heldBefore: number;
  sideways: SidewaysRepeat;
  fallProgress: number;
  lockDelay: LockDelay;
  /** A turn has failed in a one-wide gap, so the next press flips the pair. */
  quickTurnReady: boolean;
  /** Points that haven't made up a whole garbage unit yet. */
  sparePoints: number;
  /** The next chain's first pop gets the all-clear bonus. */
  allClearBonus: boolean;
  /** The board was left and has come to rest. The next piece appears when the player is back. */
  rest?: true;
}

/** Where the satellite is from the pivot, by rotation. */
const SATELLITE = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
const LETTERS = "RGBYP";

function rulesOf(state: BlobState): BlobRules {
  return BLOB_RULES[state.rulePreset];
}

function tileOf(letter: string): number {
  const index = LETTERS.indexOf(letter);
  if (index < 0) throw new Error(`Unknown blob "${letter}"`);
  return Tile.BlobRed + index;
}

function create(setup: GameBoardSetup, seeds: { pieces: number }): BlobState {
  const { rows, pieces = "" } = setup.start ?? { rows: [] };
  if (pieces.length % 2 !== 0) throw new Error("Blob pieces come in pairs of letters");
  const state: BlobState = {
    rulePreset: setup.rulePreset,
    cells: parseRows(rows),
    falling: { tiles: [0, 0], x: 0, y: 0, rotation: 0 },
    settling: null,
    next: (pieces.match(/../g) ?? []).map((pair) => [tileOf(pair[0]!), tileOf(pair[1]!)]),
    pieceStream: createStream(seeds.pieces),
    heldBefore: 0,
    sideways: { direction: 0, wait: 0 },
    fallProgress: 0,
    lockDelay: newLockDelay(BLOB_HEIGHT),
    quickTurnReady: false,
    sparePoints: 0,
    allClearBonus: false,
  };
  if (spawnBlocked(state)) throw new Error("The prepared board blocks the first pair");
  spawn(state);
  return state;
}

function parseRows(rows: string[]): number[] {
  if (rows.length > BLOB_HEIGHT) throw new Error(`A Blob board has ${BLOB_HEIGHT} rows, not ${rows.length}`);
  const cells = new Array<number>(BLOB_WIDTH * BLOB_HEIGHT).fill(Tile.Empty);
  rows.forEach((row, i) => {
    if (row.length !== BLOB_WIDTH) throw new Error(`A Blob row has ${BLOB_WIDTH} cells: "${row}"`);
    const y = rows.length - 1 - i;
    [...row].forEach((letter, x) => {
      if (letter !== ".") cells[y * BLOB_WIDTH + x] = letter === "#" ? Tile.BlobGarbage : tileOf(letter);
    });
  });
  settle(cells);
  return cells;
}

function spawnBlocked(state: BlobState): boolean {
  return state.cells[BLOB_SPAWN_Y * BLOB_WIDTH + BLOB_SPAWN_X] !== Tile.Empty;
}

function spawn(state: BlobState): void {
  const { colors, nextShown } = rulesOf(state);
  const deal = () => Tile.BlobRed + nextInt(state.pieceStream, colors);
  while (state.next.length < nextShown + 1) state.next.push([deal(), deal()]);
  state.falling = { tiles: state.next.shift()!, x: BLOB_SPAWN_X, y: BLOB_SPAWN_Y, rotation: 0 };
  state.settling = null;
  state.fallProgress = 0;
  state.lockDelay = newLockDelay(BLOB_SPAWN_Y);
  state.quickTurnReady = false;
}

function isFree(state: BlobState, x: number, y: number): boolean {
  return x >= 0 && x < BLOB_WIDTH && y >= 0 && y < BLOB_HEIGHT && state.cells[y * BLOB_WIDTH + x] === Tile.Empty;
}

function fits(state: BlobState, x: number, y: number, rotation: number): boolean {
  const [dx, dy] = SATELLITE[rotation]!;
  return isFree(state, x, y) && isFree(state, x + dx, y + dy);
}

function tryPlace(state: BlobState, x: number, y: number, rotation: number): boolean {
  if (!fits(state, x, y, rotation)) return false;
  Object.assign(state.falling, { x, y, rotation });
  return true;
}

function canFall(state: BlobState): boolean {
  const f = state.falling;
  return fits(state, f.x, f.y - 1, f.rotation);
}

/** Turns in place, or one cell away from whatever is in the satellite's way. */
function turnTo(state: BlobState, rotation: number): boolean {
  const { x, y } = state.falling;
  const [dx, dy] = SATELLITE[rotation]!;
  return tryPlace(state, x, y, rotation) || tryPlace(state, x - dx, y - dy, rotation);
}

/** Turns by 1, 2 or 3 clockwise quarters. A pair stuck upright in a gap flips on the second try. */
function tryTurn(state: BlobState, quarters: number): boolean {
  const { rotation } = state.falling;
  const flip = (rotation + 2) & 3;
  const upright = rotation % 2 === 0;
  const turned = turnTo(state, (rotation + quarters) & 3) || (upright && state.quickTurnReady && turnTo(state, flip));
  state.quickTurnReady = !turned && upright;
  return turned;
}

function lowestRow({ falling: f }: BlobState): number {
  return f.y + Math.min(0, SATELLITE[f.rotation]![1]);
}

/** Where each half comes to rest. The board is settled, so nothing overhangs a column. */
function landing(state: BlobState): PlacedTile[] {
  const { tiles, x, y, rotation } = state.falling;
  const [dx, dy] = SATELLITE[rotation]!;
  return [
    { x, y: columnHeight(state.cells, x) + (dy < 0 ? 1 : 0), tile: tiles[0] },
    { x: x + dx, y: columnHeight(state.cells, x + dx) + (dy > 0 ? 1 : 0), tile: tiles[1] },
  ];
}

const PAIR = { spawnBlocked, spawn, canFall };

function step(state: BlobState, buttons: number, context: BoardContext): void {
  const rules = rulesOf(state);
  const pressed = buttons & ~state.heldBefore;
  state.heldBefore = buttons;
  const dx = stepSideways(state.sideways, buttons, pressed, rules.repeatDelay, rules.repeatInterval);
  if (state.settling) {
    settleStep(state, state.settling, context);
    return;
  }
  if (isAtRest(state, context, PAIR)) return;

  const startedGrounded = !canFall(state);
  let acted = false;
  let turn = (pressed & Button.RotateCw ? 1 : 0) - (pressed & Button.RotateCcw ? 1 : 0);
  if (rules.halfTurn && pressed & Button.Rotate180) turn += 2;
  if ((turn & 3) !== 0 && tryTurn(state, turn & 3)) {
    acted = true;
    context.emit({ type: "pieceRotated" });
  }
  const { falling } = state;
  const tryFall = () => tryPlace(state, falling.x, falling.y - 1, falling.rotation);
  const fellFirst = fallsFirst(buttons, rules, context, !canFall(state));
  if (fellFirst) fall(state, buttons, rules, context, tryFall);
  if (moveSideways(context.handling, dx, (cells) => tryPlace(state, falling.x + cells, falling.y, falling.rotation))) {
    acted = true;
    context.emit({ type: "pieceMoved" });
  }

  if (rules.ghostHardDrop && pressed & Button.HardDrop && !context.handling?.blocksHardDrop) {
    // The halves can land at different heights. The one that falls less far counts.
    const [pivot, satellite] = landing(state) as [PlacedTile, PlacedTile];
    const rows = Math.min(falling.y - pivot.y, falling.y + SATELLITE[falling.rotation]![1] - satellite.y);
    context.emit({ type: "hardDropped", rows });
    lock(state, context);
    return;
  }

  const grounded = !canFall(state);
  if (grounded) state.fallProgress = 0;
  else if (!fellFirst) fall(state, buttons, rules, context, tryFall);
  const over = lockDelayOver(state.lockDelay, rules.lock, {
    row: lowestRow(state),
    wasGrounded: startedGrounded || (grounded && !fellFirst),
    acted,
    grounded: !canFall(state),
  });
  if (over) lock(state, context);
}

function lock(state: BlobState, context: BoardContext): void {
  for (const { x, y, tile } of landing(state)) state.cells[y * BLOB_WIDTH + x] = tile;
  context.emit({ type: "pieceLocked" });
  state.settling = { frames: SETTLE_FRAMES, chain: 0, garbageLanded: false };
}

/** Counts down, then pops a link, lands garbage, or deals the next pair. */
function settleStep(state: BlobState, settling: Settling, context: BoardContext): void {
  if (--settling.frames > 0) return;
  if (!settling.garbageLanded) {
    if (popLink(state, settling, context)) return;
    if (settling.chain === 0) {
      const landed = landGarbage(state, context);
      if (landed === "overflowed") {
        context.emit({ type: "toppedOut" });
        return;
      }
      if (landed === "landed") {
        settling.garbageLanded = true;
        settling.frames = SETTLE_FRAMES;
        return;
      }
    }
  }
  nextPiece(state, context, PAIR);
}

/** False means nothing popped: the chain is over. */
function popLink(state: BlobState, settling: Settling, context: BoardContext): boolean {
  const groups = poppingGroups(state.cells);
  if (groups.length === 0) return false;
  const chain = ++settling.chain;
  settling.frames = LINK_FRAMES;
  const points = linkPoints(chain, groups);
  const { garbage } = pop(state.cells, groups);

  const { allClearUnits } = rulesOf(state);
  const bonus = chain === 1 && state.allClearBonus ? allClearUnits : 0;
  if (chain === 1) state.allClearBonus = false;
  const allClear = allClearUnits > 0 && state.cells.every((tile) => tile === Tile.Empty);
  if (allClear) state.allClearBonus = true;

  const blobs = groups.reduce((sum, group) => sum + group.cells.length, 0);
  context.emit({ type: "blobsPopped", chain, blobs, garbage, points, allClear });
  state.sparePoints += points;
  const units = Math.floor(state.sparePoints / POINTS_PER_UNIT) + bonus;
  state.sparePoints %= POINTS_PER_UNIT;
  if (units > 0) context.emit({ type: "attack", units });
  return true;
}

/** Drops waiting garbage in: full rows first, then the rest in different random columns. */
function landGarbage(state: BlobState, context: BoardContext): "none" | "landed" | "overflowed" {
  const landing = context.takeGarbage();
  if (landing.length === 0) return "none";
  const units = landing.reduce((sum, garbage) => sum + garbage.units, 0);
  const columns = shuffledColumns(BLOB_WIDTH, landing[0]!.roll);
  let overflowed = false;
  for (let i = 0; i < units; i++) {
    const x = columns[i % BLOB_WIDTH]!;
    const y = columnHeight(state.cells, x);
    if (y < BLOB_HEIGHT) state.cells[y * BLOB_WIDTH + x] = Tile.BlobGarbage;
    else overflowed = true;
  }
  context.emit({ type: "garbageLanded", units });
  return overflowed ? "overflowed" : "landed";
}

/** What pops when the current wait is over, so that people can see it coming. */
function clearing(state: BlobState): PlacedTile[] {
  if (!state.settling || state.settling.garbageLanded) return [];
  const groups = poppingGroups(state.cells);
  if (groups.length === 0) return [];
  const cells = [...groups.flatMap((group) => group.cells), ...garbageBeside(state.cells, groups)];
  return cells.map((at) => ({ x: at % BLOB_WIDTH, y: Math.floor(at / BLOB_WIDTH), tile: state.cells[at]! }));
}

export const blobBoard: GameModule<BlobState> = {
  rulePresets: ["classic", "modern"],
  create,
  step,
  activity: ({ settling, rest }) => (rest ? "rest" : settling ? "settling" : "piece"),
  garbageShape: ({ units }) => ({
    width: Math.min(units, BLOB_WIDTH),
    height: Math.ceil(units / BLOB_WIDTH),
    cells: Array.from({ length: units }, (_, i) => ({
      x: i % BLOB_WIDTH, y: Math.floor(i / BLOB_WIDTH), tile: Tile.BlobGarbage,
    })),
  }),
  stackHeight: (state) => ({ rows: rowsUsed(state.cells, BLOB_WIDTH), of: BLOB_VISIBLE_HEIGHT }),
  view(state) {
    const { nextShown, ghostHardDrop } = rulesOf(state);
    const { settling, falling: f } = state;
    const [dx, dy] = SATELLITE[f.rotation]!;
    const hasPair = !settling && !state.rest;
    return {
      width: BLOB_WIDTH,
      height: BLOB_HEIGHT,
      visibleHeight: BLOB_VISIBLE_HEIGHT,
      cells: Uint8Array.from(state.cells),
      falling: hasPair
        ? [
            { x: f.x, y: f.y, tile: f.tiles[0] },
            { x: f.x + dx, y: f.y + dy, tile: f.tiles[1] },
          ]
        : [],
      ghost: ghostHardDrop && hasPair ? landing(state) : [],
      clearing: clearing(state),
      next: state.next.slice(0, nextShown).map(([pivot, satellite]) => ({
        width: 1,
        height: 2,
        cells: [{ x: 0, y: 0, tile: pivot }, { x: 0, y: 1, tile: satellite }],
      })),
      hold: null,
      // One pop isn't a chain yet.
      streaks: settling && settling.chain >= 2 ? [{ kind: "chain", length: settling.chain }] : [],
    };
  },
};
