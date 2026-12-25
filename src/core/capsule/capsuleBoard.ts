import type { BoardContext, GameModule, GameBoardSetup, IncomingPiece } from "../board";
import type { PiecePreview, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { fallOrLock, isAtRest, moveInPlay, newLockDelay, nextPiece, type LockDelay } from "../falling";
import { fallsBetween, without } from "../falls";
import { GARBAGE_SHAPES, takeGarbage, type WaitingGarbage } from "../garbage";
import type { RulePreset } from "../gameModes";
import { createStream, mixSeed, nextInt, type BoardSeeds, type RandomStream } from "../random";
import { stepSideways, type SidewaysRepeat } from "../repeat";
import { rowsUsed, Tile } from "../tiles";
import { CAPSULE_COLORS, capsuleTile, clearLines, columnTop, countViruses, Form, linedUp, settle } from "./capsuleCells";
import {
  CAPSULE_HEIGHT, CAPSULE_RULES, CAPSULE_SPAWN_X, CAPSULE_SPAWN_Y, CAPSULE_VISIBLE_HEIGHT, CAPSULE_WIDTH, capsuleAttack, CLEAR_FRAMES,
  GARBAGE_ROW_UNITS, LINK_FRAMES, RAISE_WAIT, SETTLE_FRAMES, STALL_FRAMES, STALL_HEIGHT, type CapsuleRules, type MoveResult,
} from "./capsuleRules";
import { canShiftUp, placeRaisedViruses, placeStartingViruses, shiftUp } from "./viruses";

/** Two colors: left and right, or bottom and top. */
type Colors = [number, number];

interface FallingCapsule {
  colors: Colors;
  /** The left or bottom half's cell. */
  x: number;
  y: number;
  upright: boolean;
}

/** What the board does between two capsules. */
interface Settling extends MoveResult {
  /** Frames until the board looks for lines. */
  frames: number;
  /** Clears so far. */
  chain: number;
  garbageLanded: boolean;
}

export interface CapsuleState {
  rulePreset: RulePreset;
  /** Locked tiles, bottom row first, hidden rows included. */
  cells: number[];
  falling: FallingCapsule;
  /** Null while a capsule is in play. */
  settling: Settling | null;
  /** Upcoming capsules, always at least as many as are shown. */
  next: Colors[];
  pieceStream: RandomStream;
  virusStream: RandomStream;
  /** Which columns garbage lands in. */
  columnStream: RandomStream;
  /** The viruses in garbage rows. */
  rowStream: RandomStream;
  /** Garbage takes turns: a garbage row comes next, not pieces. */
  rowDue: boolean;
  heldBefore: number;
  sideways: SidewaysRepeat;
  fallProgress: number;
  lockDelay: LockDelay;
  /** Frames until the next raise may come. */
  raiseWait: number;
  /** Raise was pressed while the board settled. */
  raiseAsked: boolean;
  /** Frames without a virus on the board. */
  virusFreeFrames: number;
  /** The board was left and has come to rest. The next piece appears when the player is back. */
  rest?: true;
}

const LETTERS = "RYB";

function rulesOf(state: CapsuleState): CapsuleRules {
  return CAPSULE_RULES[state.rulePreset];
}

function create(setup: GameBoardSetup, seeds: BoardSeeds): CapsuleState {
  const { start } = setup;
  const state: CapsuleState = {
    rulePreset: setup.rulePreset,
    cells: parseRows(start?.rows ?? []),
    falling: { colors: [0, 0], x: 0, y: 0, upright: false },
    settling: null,
    next: parsePieces(start?.pieces ?? ""),
    pieceStream: createStream(seeds.pieces),
    // From the seed all seats share, so that players of the same game get the same viruses.
    virusStream: createStream(mixSeed(seeds.pieces, 1)),
    columnStream: createStream(mixSeed(seeds.garbage, 1)),
    rowStream: createStream(mixSeed(seeds.garbage, 2)),
    rowDue: false,
    heldBefore: 0,
    sideways: { direction: 0, wait: 0 },
    fallProgress: 0,
    lockDelay: newLockDelay(CAPSULE_HEIGHT),
    raiseWait: 0,
    raiseAsked: false,
    virusFreeFrames: 0,
  };
  if (!start) placeStartingViruses(state.cells, state.virusStream);
  if (spawnBlocked(state)) throw new Error("The prepared board blocks the first capsule");
  spawn(state);
  return state;
}

/**
 * Capital letters are viruses and small ones single halves. "123" are red, yellow and blue left halves
 * whose partner is the letter to the right, and "456" bottom halves whose partner is the letter above.
 */
function parseRows(rows: string[]): number[] {
  if (rows.length > CAPSULE_HEIGHT) throw new Error(`A Capsule board has ${CAPSULE_HEIGHT} rows, not ${rows.length}`);
  const cells = new Array<number>(CAPSULE_WIDTH * CAPSULE_HEIGHT).fill(Tile.Empty);
  const at = (x: number, y: number) => rows[rows.length - 1 - y]?.[x] ?? ".";
  const half = (x: number, y: number, form: number) => {
    const color = LETTERS.toLowerCase().indexOf(at(x, y));
    if (color < 0) throw new Error(`No partner half at ${x},${y}: "${at(x, y)}"`);
    cells[y * CAPSULE_WIDTH + x] = capsuleTile(color, form);
  };
  for (let y = 0; y < rows.length; y++) {
    if (rows[y]!.length !== CAPSULE_WIDTH) throw new Error(`A Capsule row has ${CAPSULE_WIDTH} cells: "${rows[y]}"`);
    for (let x = 0; x < CAPSULE_WIDTH; x++) {
      const letter = at(x, y);
      const cell = y * CAPSULE_WIDTH + x;
      if (letter === "." || cells[cell] !== Tile.Empty) continue;
      const linked = "123456".indexOf(letter);
      if (LETTERS.includes(letter)) cells[cell] = capsuleTile(LETTERS.indexOf(letter), Form.Virus);
      else if (linked < 0) half(x, y, Form.Single);
      else {
        cells[cell] = capsuleTile(linked % CAPSULE_COLORS, linked < 3 ? Form.Left : Form.Bottom);
        if (linked < 3) half(x + 1, y, Form.Right);
        else half(x, y + 1, Form.Top);
      }
    }
  }
  settle(cells);
  return cells;
}

function parsePieces(pieces: string): Colors[] {
  if (!/^([RYB]{2})*$/.test(pieces)) throw new Error(`Capsules are pairs of the letters ${LETTERS}: "${pieces}"`);
  return (pieces.match(/../g) ?? []).map((pair) => [LETTERS.indexOf(pair[0]!), LETTERS.indexOf(pair[1]!)]);
}

function spawnBlocked(state: CapsuleState): boolean {
  return !fits(state, CAPSULE_SPAWN_X, CAPSULE_SPAWN_Y, false);
}

function spawn(state: CapsuleState): void {
  const deal = () => nextInt(state.pieceStream, CAPSULE_COLORS);
  while (state.next.length < rulesOf(state).nextShown + 1) state.next.push([deal(), deal()]);
  state.falling = { colors: state.next.shift()!, x: CAPSULE_SPAWN_X, y: CAPSULE_SPAWN_Y, upright: false };
  state.settling = null;
  state.fallProgress = 0;
  state.lockDelay = newLockDelay(CAPSULE_SPAWN_Y);
}

function isFree(state: CapsuleState, x: number, y: number): boolean {
  return x >= 0 && x < CAPSULE_WIDTH && y >= 0 && y < CAPSULE_HEIGHT && state.cells[y * CAPSULE_WIDTH + x] === Tile.Empty;
}

function fits(state: CapsuleState, x: number, y: number, upright: boolean): boolean {
  return isFree(state, x, y) && (upright ? isFree(state, x, y + 1) : isFree(state, x + 1, y));
}

function canFall(state: CapsuleState): boolean {
  const { x, y, upright } = state.falling;
  return fits(state, x, y - 1, upright);
}

/** Cells to try, from where the turn began. The first that fits counts. */
const STAND_UP = [[0, 0], [1, 0], [0, -1], [1, -1]] as const;
const LIE_DOWN = [[0, 0], [-1, 0], [0, 1], [-1, 1]] as const;
/** Classic never moves to stand up, and only left to lie down, as the original does. */
const CLASSIC_TRIES = { standUp: 1, lieDown: 2 };

function tryTurn(state: CapsuleState, clockwise: boolean): boolean {
  const { falling: f } = state;
  const [first, second] = f.colors;
  const upright = !f.upright;
  const all = upright ? STAND_UP : LIE_DOWN;
  const tries = rulesOf(state).kicks ? all : all.slice(0, upright ? CLASSIC_TRIES.standUp : CLASSIC_TRIES.lieDown);
  const place = tries.find(([dx, dy]) => fits(state, f.x + dx, f.y + dy, upright));
  if (!place) return false;
  f.x += place[0];
  f.y += place[1];
  f.upright = upright;
  // Clockwise, left goes to the top and bottom to the left.
  f.colors = clockwise === upright ? [second, first] : [first, second];
  return true;
}

function tilesOf({ colors, x, y, upright }: FallingCapsule): PlacedTile[] {
  return [
    { x, y, tile: capsuleTile(colors[0], upright ? Form.Bottom : Form.Left) },
    upright ? { x, y: y + 1, tile: capsuleTile(colors[1], Form.Top) } : { x: x + 1, y, tile: capsuleTile(colors[1], Form.Right) },
  ];
}

/** The falling capsule where it would come to rest. */
function landing(state: CapsuleState): FallingCapsule {
  const { falling } = state;
  let { y } = falling;
  while (fits(state, falling.x, y - 1, falling.upright)) y--;
  return { ...falling, y };
}

const CAPSULE = { spawnBlocked, spawn, canFall };

function step(state: CapsuleState, buttons: number, context: BoardContext): void {
  const rules = rulesOf(state);
  const pressed = buttons & ~state.heldBefore;
  state.heldBefore = buttons;
  const dx = stepSideways(state.sideways, buttons, pressed, rules.repeatDelay, rules.repeatInterval);
  if (state.raiseWait > 0) state.raiseWait--;
  state.virusFreeFrames = countViruses(state.cells) > 0 ? 0 : state.virusFreeFrames + 1;
  if (state.settling) {
    if (pressed & Button.Raise) state.raiseAsked = true;
    settleStep(state, state.settling, context);
    return;
  }
  if (isAtRest(state, context, CAPSULE)) return;

  if (state.raiseWait === 0 && !context.left && (buttons & Button.Raise || state.raiseAsked || hasStalled(state, context))) {
    if (!raise(state, context)) {
      context.emit({ type: "toppedOut" });
      return;
    }
  }

  const { falling } = state;
  const startedGrounded = !canFall(state);
  const turn = (pressed & Button.RotateCw ? 1 : 0) - (pressed & Button.RotateCcw ? 1 : 0);
  if (turn !== 0 && tryTurn(state, turn > 0)) context.emit({ type: "pieceRotated" });
  if (rules.halfTurn && pressed & Button.Rotate180) {
    falling.colors.reverse();
    context.emit({ type: "pieceRotated" });
  }
  const piece = {
    tryMove(columns: number, rows: number) {
      if (!fits(state, falling.x + columns, falling.y + rows, falling.upright)) return false;
      falling.x += columns;
      falling.y += rows;
      return true;
    },
    canFall: () => canFall(state),
    lowestRow: () => falling.y,
  };
  const { fellFirst } = moveInPlay(state, buttons, dx, rules, context, piece);

  if (rules.ghostHardDrop && pressed & Button.HardDrop && !context.handling?.blocksHardDrop) {
    const { y } = landing(state);
    const rows = falling.y - y;
    falling.y = y;
    context.emit({ type: "hardDropped", rows, cells: tilesOf(falling) });
    lock(state, context);
    return;
  }

  // Moving and turning buy no time.
  if (fallOrLock(state, buttons, rules, context, piece, { fellFirst, startedGrounded, acted: false })) lock(state, context);
}

/** GDD 2.3, "Stall protection". */
function hasStalled(state: CapsuleState, context: BoardContext): boolean {
  if (state.virusFreeFrames < STALL_FRAMES || context.garbageWaiting()) return false;
  return Array.from({ length: CAPSULE_WIDTH }, (_, x) => columnTop(state.cells, x)).every((top) => top <= STALL_HEIGHT);
}

/**
 * Moves the stack and the falling capsule up over a new row of viruses. Loose halves above its gaps stay
 * up until the next capsule locks. False means something was pushed past the top.
 */
function raise(state: CapsuleState, context: BoardContext): boolean {
  const { cells, falling } = state;
  if (falling.y + (falling.upright ? 1 : 0) === CAPSULE_HEIGHT - 1 || !canShiftUp(cells)) return false;
  falling.y++;
  state.lockDelay.lowestRow++;
  state.raiseWait = RAISE_WAIT;
  state.raiseAsked = false;
  context.emit({ type: "virusesRaised", viruses: addVirusRow(cells, state.virusStream) });
  context.emit({ type: "stackMovedUp", rows: 1 });
  return true;
}

/** Moves the stack up over a new row of viruses. Returns how many there are. */
function addVirusRow(cells: number[], stream: RandomStream): number {
  shiftUp(cells);
  return placeRaisedViruses(cells, stream);
}

const noResult = (): MoveResult & { chain: number } => ({ chain: 0, lines: 0, viruses: 0, emptied: false });

function lock(state: CapsuleState, context: BoardContext): void {
  for (const { x, y, tile } of tilesOf(state.falling)) state.cells[y * CAPSULE_WIDTH + x] = tile;
  const before = [...state.cells];
  settle(state.cells);
  context.emit({ type: "pieceLocked" });
  state.settling = { ...noResult(), frames: SETTLE_FRAMES, garbageLanded: false };
  tellSettled(state, state.settling, context, before);
}

/** `before` are the cells before anything fell, without what is `gone`. */
function tellSettled(state: CapsuleState, { frames }: Settling, { emit }: BoardContext, before: readonly number[], gone: PlacedTile[] = []): void {
  emit({ type: "tilesSettled", frames, clears: clearing(state).length > 0, fell: fallsBetween(before, state.cells, CAPSULE_WIDTH), gone });
}

/** How long the board waits after a clear or landed garbage: the clear delay if that made a line, and otherwise `calm`. */
function clearDelayOr(calm: number, { cells }: CapsuleState): number {
  return linedUp(cells).length > 0 ? CLEAR_FRAMES : calm;
}

/** Counts down, then clears lines, or attacks, lands garbage and deals the next capsule. */
function settleStep(state: CapsuleState, settling: Settling, context: BoardContext): void {
  if (--settling.frames > 0) return;
  const gone = clearing(state);
  const uncleared = without(state.cells, gone, CAPSULE_WIDTH);
  const cleared = clearLines(state.cells);
  if (cleared) {
    settling.frames = clearDelayOr(LINK_FRAMES, state);
    tellSettled(state, settling, context, uncleared, gone);
    settling.chain++;
    settling.lines += cleared.lines;
    settling.viruses += cleared.viruses;
    const emptied = cleared.viruses > 0 && countViruses(state.cells) === 0;
    settling.emptied ||= emptied;
    context.emit({ type: "capsulesCleared", chain: settling.chain, ...cleared, totalLines: settling.lines, emptied });
    return;
  }
  if (settling.chain > 0) {
    const { pieces, units } = capsuleAttack(settling);
    if (units > 0) context.emit({ type: "attack", units, sameGame: [pieces] });
    // Lines made by the garbage are a new move, because this attack is gone.
    Object.assign(settling, noResult());
  }
  if (!settling.garbageLanded) {
    const before = [...state.cells];
    const landed = landGarbage(state, context);
    if (landed === "overflowed") {
      context.emit({ type: "toppedOut" });
      return;
    }
    if (landed === "landed") {
      settling.garbageLanded = true;
      settling.frames = clearDelayOr(SETTLE_FRAMES, state);
      // A row has only moved the stack up.
      tellSettled(state, settling, context, state.rowDue ? before : state.cells);
      return;
    }
  }
  nextPiece(state, context, CAPSULE);
}

/** The colors of an attack's halves repeat after this many, so they look the same after some have landed. */
const COLOR_PERIOD = 4;

function garbageColor({ roll }: WaitingGarbage, index: number): number {
  return mixSeed(roll, index % COLOR_PERIOD) % CAPSULE_COLORS;
}

type Landing = "none" | "landed" | "overflowed";

/**
 * What lands next: a garbage row if one is due and enough is ready to pay for it, and pieces otherwise. The
 * row then stays due.
 */
function nextLanding(rowDue: boolean, take: BoardContext["takeGarbage"]): { isRow: boolean; garbage: WaitingGarbage[] } {
  const row = rowDue ? take(GARBAGE_ROW_UNITS) : [];
  return row.length > 0 ? { isRow: true, garbage: row } : { isRow: false, garbage: take() };
}

function landGarbage(state: CapsuleState, context: BoardContext): Landing {
  const { isRow, garbage } = nextLanding(state.rowDue, context.takeGarbage);
  if (garbage.length === 0) return "none";
  state.rowDue = !isRow;
  return isRow ? landRow(state, context) : landPieces(state, garbage, context);
}

/** Like a raise, but with its own random viruses and no wait. */
function landRow({ cells, rowStream }: CapsuleState, context: BoardContext): Landing {
  if (!canShiftUp(cells)) return "overflowed";
  context.emit({ type: "virusesRaised", viruses: addVirusRow(cells, rowStream), garbage: true });
  context.emit({ type: "stackMovedUp", rows: 1 });
  context.emit({ type: "garbageLanded", units: GARBAGE_ROW_UNITS });
  return "landed";
}

/** Drops halves into their columns, onto whatever is on top there. */
function landPieces(state: CapsuleState, garbage: WaitingGarbage[], context: BoardContext): Landing {
  const colors = garbage.flatMap((attack) => Array.from({ length: attack.units }, (_, i) => garbageColor(attack, i)));
  const columns = garbageColumns(colors.length, state.columnStream);
  let overflowed = false;
  for (const [i, color] of colors.entries()) {
    const y = columnTop(state.cells, columns[i]!);
    if (y < CAPSULE_HEIGHT) state.cells[y * CAPSULE_WIDTH + columns[i]!] = capsuleTile(color, Form.Single);
    else overflowed = true;
  }
  context.emit({ type: "garbageLanded", units: colors.length });
  return overflowed ? "overflowed" : "landed";
}

/** Spread out as in the original: 2 halves are four columns apart, 3 or 4 are two apart. More than 4 fill in between. */
function garbageColumns(count: number, stream: RandomStream): number[] {
  const spacing = count === 2 ? 4 : 2;
  const starts = count === 1 ? CAPSULE_WIDTH : count <= 3 ? 4 : 2;
  const start = nextInt(stream, starts);
  if (count <= 3) return Array.from({ length: count }, (_, i) => start + i * spacing);
  return Array.from({ length: count }, (_, i) => ((start + Math.floor(i / 4)) % 2) + (i % 4) * 2);
}

function clearing(state: CapsuleState): PlacedTile[] {
  if (!state.settling) return [];
  return linedUp(state.cells).map((at) => ({ x: at % CAPSULE_WIDTH, y: Math.floor(at / CAPSULE_WIDTH), tile: state.cells[at]! }));
}

function garbageShape(garbage: WaitingGarbage): PiecePreview {
  return {
    width: Math.min(garbage.units, CAPSULE_WIDTH),
    height: Math.ceil(garbage.units / CAPSULE_WIDTH),
    cells: Array.from({ length: garbage.units }, (_, i) => ({
      x: i % CAPSULE_WIDTH, y: Math.floor(i / CAPSULE_WIDTH), tile: capsuleTile(garbageColor(garbage, i), Form.Single),
    })),
  };
}

/** Plays the coming landings in advance. Rows show the viruses they would bring if the stack stayed as it is. */
function incoming(state: CapsuleState, waiting: WaitingGarbage[], landingLimit: number, frame: number): IncomingPiece[] {
  const pieces: IncomingPiece[] = [];
  if (waiting.length === 0) return pieces;
  const cells = [...state.cells];
  const viruses: RandomStream = [...state.rowStream];
  let { rowDue } = state;
  // The next landing takes only what is ready. By the ones after it, the rest has arrived.
  let readyBy = waiting[0]!.readyFrame <= frame ? frame : Infinity;
  while (waiting.length > 0) {
    const { isRow, garbage } = nextLanding(rowDue, (exactly) => takeGarbage(waiting, GARBAGE_SHAPES.capsule, landingLimit, readyBy, exactly));
    if (garbage.length === 0) break;
    if (isRow) {
      addVirusRow(cells, viruses);
      const readyFrame = Math.max(...garbage.map((part) => part.readyFrame));
      pieces.push({ units: GARBAGE_ROW_UNITS, readyFrame, shape: rowShape(cells) });
    } else pieces.push(...garbage.map((piece) => ({ ...piece, shape: garbageShape(piece) })));
    rowDue = !isRow;
    readyBy = Infinity;
  }
  return pieces;
}

function rowShape(cells: number[]): PiecePreview {
  const row = cells.slice(0, CAPSULE_WIDTH).map((tile, x) => ({ x, y: 0, tile }));
  return { width: CAPSULE_WIDTH, height: 1, cells: row.filter(({ tile }) => tile !== Tile.Empty) };
}

export const capsuleBoard: GameModule<CapsuleState> = {
  rulePresets: ["classic", "modern"],
  create,
  step(state, buttons, context) {
    step(state, buttons, context);
    // However the last of it went, the next garbage starts with pieces.
    if (!context.left && !context.garbageWaiting()) state.rowDue = false;
  },
  activity: ({ settling, rest }) => (rest ? "rest" : settling ? "settling" : "piece"),
  garbageShape,
  incoming,
  stackHeight: (state) => ({ rows: rowsUsed(state.cells, CAPSULE_WIDTH), of: CAPSULE_VISIBLE_HEIGHT }),
  view(state) {
    const { nextShown, ghostHardDrop } = rulesOf(state);
    const { settling } = state;
    const hasCapsule = !settling && !state.rest;
    return {
      width: CAPSULE_WIDTH,
      height: CAPSULE_HEIGHT,
      visibleHeight: CAPSULE_VISIBLE_HEIGHT,
      cells: Uint8Array.from(state.cells),
      falling: hasCapsule ? tilesOf(state.falling) : [],
      ghost: ghostHardDrop && hasCapsule ? tilesOf(landing(state)) : [],
      clearing: clearing(state),
      next: state.next.slice(0, nextShown).map((colors) => ({
        width: 2, height: 1, cells: tilesOf({ colors, x: 0, y: 0, upright: false }),
      })),
      hold: null,
      // One clear isn't a chain yet.
      streaks: settling && settling.chain >= 2 ? [{ kind: "chain", length: settling.chain }] : [],
    };
  },
};
