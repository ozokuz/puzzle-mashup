import type { BoardContext, BoardModule, FusionBoardSetup } from "../board";
import type { BoardView, PlacedTile } from "../boardView";
import { LINK_FRAMES, SETTLE_FRAMES } from "../blob/blobRules";
import { Button } from "../buttons";
import { Form } from "../capsule/capsuleCells";
import { RAISE_WAIT } from "../capsule/capsuleRules";
import { fallOrLock, moveInPlay, newLockDelay, type LockDelay } from "../falling";
import { fallsBetween, joinFalls, without, type FallenTile } from "../falls";
import type { GameMode } from "../gameModes";
import { createStream, mixSeed, shuffledColumns, type RandomStream } from "../random";
import { stepSideways, type SidewaysRepeat } from "../repeat";
import { TETRA_LETTERS } from "../tetra/tetraPieces";
import { rowsUsed, Tile } from "../tiles";
import { linkAttack, type FusionScore } from "./fusionAttack";
import { BLOCKED, capsuleOf, cellsRemoved, dropFromTop, findMatches, fusionTile, isLoose, isVirus, removeCell, removeMatches, settle, unlinked } from "./fusionCells";
import { dealPieces, kindOf, placed, previewOf, shifted, type FusionPiece } from "./fusionPieces";
import { FUSION_HEIGHT, FUSION_LOSS_COLUMNS, FUSION_RULES, FUSION_VISIBLE_HEIGHT, FUSION_WIDTH } from "./fusionRules";
import { moveCursor, newPanelSwap, swapCells, type PanelSwapState } from "./fusionSwap";
import { placeRaisedViruses, placeStartingViruses, shiftUp } from "./fusionViruses";

interface FallingPiece {
  piece: FusionPiece;
  x: number;
  y: number;
  rotation: number;
}

/** A locked Tetra piece on its way down through loose pieces. Its blocks are in the cells already. */
interface Sinker extends FallingPiece {
  /** Loose pieces it crushed, lowest first in each column, capsule halves as single ones. Garbage it crushed is gone. */
  crushed: { x: number; tile: number }[];
}

/** What the board does between two pieces, or after a swap while the piece in play stays frozen. */
interface Settling {
  /** Frames until the sinker's next row, the next check for clears, or the next piece. */
  frames: number;
  sinker: Sinker | null;
  /** Something has cleared since the piece locked. */
  cleared: boolean;
  garbageLanded: boolean;
  /** A swap started it, so the piece in play goes on afterwards. */
  afterSwap: boolean;
}

export interface FusionState {
  games: GameMode[];
  /** Locked tiles, bottom row first, hidden rows included. */
  cells: number[];
  falling: FallingPiece;
  /** Null while the board is at rest and a piece is in play. */
  settling: Settling | null;
  /** Upcoming pieces, always at least as many as are shown. */
  next: FusionPiece[];
  pieceStream: RandomStream;
  /** For the helpers between the bag's pieces. */
  helperStream: RandomStream;
  held: FusionPiece | null;
  /** Hold works once per piece. */
  holdUsed: boolean;
  heldBefore: number;
  sideways: SidewaysRepeat;
  fallProgress: number;
  lockDelay: LockDelay;
  /** A turn has failed in a one-wide gap, so the next press flips the piece. */
  quickTurnReady: boolean;
  /** Links of the shared chain. 0 when none is active. */
  chain: number;
  /** Frames until the chain ends. A piece that is still settling at 0 can extend it. */
  chainFrames: number;
  score: FusionScore;
  /** Null without Panel. */
  swap: PanelSwapState | null;
  /** The button held right now shows the cursor and freezes the piece. */
  swapping: boolean;
  virusStream: RandomStream;
  /** Frames until the next raise. */
  raiseWait: number;
  /** Raise was pressed while it had to wait. */
  raiseAsked: boolean;
}

/** Each kind of loose piece, and viruses, in the order of the shared colors. */
const BLOB_LETTERS = "rgby";
const PANEL_LETTERS = "1234";
const HALF_LETTERS = "uvwx";
const VIRUS_LETTERS = "RGBY";

function tileOf(letter: string): number {
  if (letter === "#") return Tile.BlobGarbage;
  const tetra = TETRA_LETTERS.indexOf(letter);
  if (tetra >= 0) return Tile.TetraI + tetra;
  const color = BLOB_LETTERS.indexOf(letter);
  if (color >= 0) return Tile.BlobRed + color;
  if (PANEL_LETTERS.includes(letter)) return Tile.PanelRed + PANEL_LETTERS.indexOf(letter);
  if (HALF_LETTERS.includes(letter)) return capsuleOf(HALF_LETTERS.indexOf(letter), Form.Single);
  if (VIRUS_LETTERS.includes(letter)) return capsuleOf(VIRUS_LETTERS.indexOf(letter), Form.Virus);
  throw new Error(`Unknown Fusion tile "${letter}"`);
}

function parseFiller(word: string): FusionPiece {
  const tiles = [...word].map(tileOf);
  const game = fusionTile(tiles[0] ?? Tile.Empty)?.game;
  if (!game || tiles.length > 2 || tiles.some((tile) => fusionTile(tile)!.game !== game || isVirus(tile))) throw new Error(`Unknown Fusion filler "${word}"`);
  const isCapsule = game === "capsule" && tiles.length === 2;
  return { game, tiles: isCapsule ? tiles.map((tile, i) => capsuleOf(fusionTile(tile)!.color, i === 0 ? Form.Left : Form.Right)) : tiles, helper: "filler" };
}

function parseShifter(word: string): FusionPiece {
  const shapes = parsePieces(word.replaceAll("/", " "));
  if (shapes.length < 2 || shapes.some(({ helper }) => helper) || new Set(shapes.map(({ game }) => game)).size < shapes.length) throw new Error(`Unknown Fusion shifter "${word}"`);
  return { ...shapes[0]!, helper: "shifter", shapes };
}

/**
 * Pieces are separated by spaces: a Tetra letter, two blob letters with the pivot first, two capsule halves, or three panels.
 * A "+" makes it a filler of one or two blocks of one game. A "*" starts a shifter, with its shapes in order and a "/" between them.
 */
function parsePieces(pieces: string): FusionPiece[] {
  return pieces.split(" ").filter(Boolean).map((word) => {
    if (word.startsWith("*")) return parseShifter(word.slice(1));
    if (word.startsWith("+")) return parseFiller(word.slice(1));
    const tiles = [...word].map(tileOf);
    if (word.length === 1 && TETRA_LETTERS.includes(word)) return { game: "tetra", tiles: Array<number>(4).fill(tiles[0]!) };
    if (word.length === 2 && [...word].every((letter) => BLOB_LETTERS.includes(letter))) return { game: "blob", tiles };
    if (word.length === 2 && [...word].every((letter) => HALF_LETTERS.includes(letter))) {
      return { game: "capsule", tiles: [...word].map((letter, i) => capsuleOf(HALF_LETTERS.indexOf(letter), i === 0 ? Form.Left : Form.Right)) };
    }
    if (word.length === 3 && [...word].every((letter) => PANEL_LETTERS.includes(letter))) return { game: "panel", tiles };
    throw new Error(`Unknown Fusion piece "${word}"`);
  });
}

function parseRows(rows: string[]): number[] {
  if (rows.length > FUSION_HEIGHT) throw new Error(`A Fusion board has ${FUSION_HEIGHT} rows, not ${rows.length}`);
  const cells = new Array<number>(FUSION_WIDTH * FUSION_HEIGHT).fill(Tile.Empty);
  rows.forEach((row, i) => {
    if (row.length !== FUSION_WIDTH) throw new Error(`A Fusion row has ${FUSION_WIDTH} cells: "${row}"`);
    [...row].forEach((letter, x) => {
      if (letter !== ".") cells[(rows.length - 1 - i) * FUSION_WIDTH + x] = tileOf(letter);
    });
  });
  settle(cells);
  return cells;
}

function create(setup: FusionBoardSetup, seeds: { pieces: number }): FusionState {
  const start = setup.start ?? { rows: [] };
  const state: FusionState = {
    games: [...setup.games],
    cells: parseRows(start.rows),
    falling: { piece: { game: "tetra", tiles: [] }, x: 0, y: 0, rotation: 0 },
    settling: null,
    next: parsePieces(start.pieces ?? ""),
    pieceStream: createStream(seeds.pieces),
    // From the seed all seats share, so that players of the same games get the same helpers.
    helperStream: createStream(mixSeed(seeds.pieces, 2)),
    held: null,
    holdUsed: false,
    heldBefore: 0,
    sideways: { direction: 0, wait: 0 },
    fallProgress: 0,
    lockDelay: newLockDelay(FUSION_HEIGHT),
    quickTurnReady: false,
    chain: 0,
    chainFrames: 0,
    score: { sparePoints: 0 },
    swap: setup.games.includes("panel") ? newPanelSwap() : null,
    swapping: false,
    // From the seed all seats share, as in Capsule.
    virusStream: createStream(mixSeed(seeds.pieces, 1)),
    raiseWait: 0,
    raiseAsked: false,
  };
  if (!setup.start && setup.games.includes("capsule")) placeStartingViruses(state.cells, state.virusStream);
  if (middleBlocked(state) || !spawn(state)) throw new Error("The prepared board blocks the first piece");
  return state;
}

function middleBlocked({ cells }: FusionState): boolean {
  return FUSION_LOSS_COLUMNS.some((x) => cells[(FUSION_VISIBLE_HEIGHT - 1) * FUSION_WIDTH + x] !== Tile.Empty);
}

/** Deals the next piece. False means it has no room. */
function spawn(state: FusionState): boolean {
  while (state.next.length < FUSION_RULES.nextShown + 1) state.next.push(...dealPieces(state.games, state.pieceStream, state.helperStream));
  return enter(state, state.next.shift()!);
}

function enter(state: FusionState, piece: FusionPiece): boolean {
  state.falling = { piece, ...kindOf(piece).spawn(piece), rotation: 0 };
  state.settling = null;
  state.fallProgress = 0;
  state.lockDelay = newLockDelay(lowestRow(state));
  state.quickTurnReady = false;
  return fits(state, 0, 0);
}

function pieceCells({ piece, x, y, rotation }: FallingPiece): PlacedTile[] {
  return placed(piece, x, y, rotation);
}

function lowestRow(state: FusionState): number {
  return Math.min(...pieceCells(state.falling).map(({ y }) => y));
}

/** Every filled cell is in the piece's way. */
function hasRoom({ cells }: FusionState, piece: FallingPiece): boolean {
  return pieceCells(piece).every(({ x, y }) => x >= 0 && x < FUSION_WIDTH && y >= 0 && y < FUSION_HEIGHT && cells[y * FUSION_WIDTH + x] === Tile.Empty);
}

/** Whether the falling piece has room when moved by this much. */
function fits(state: FusionState, dx: number, dy: number, rotation = state.falling.rotation): boolean {
  const { piece, x, y } = state.falling;
  return hasRoom(state, { piece, x: x + dx, y: y + dy, rotation });
}

function tryMove(state: FusionState, dx: number, dy: number, rotation = state.falling.rotation): boolean {
  if (!fits(state, dx, dy, rotation)) return false;
  state.falling.x += dx;
  state.falling.y += dy;
  state.falling.rotation = rotation;
  return true;
}

function turnTo(state: FusionState, rotation: number): boolean {
  const { piece, rotation: from } = state.falling;
  return kindOf(piece).kicks(piece, from, rotation).some(([dx, dy]) => tryMove(state, dx, dy, rotation));
}

function tryTurn(state: FusionState, quarters: number): boolean {
  const { piece, rotation } = state.falling;
  const { turns } = kindOf(piece);
  const upright = kindOf(piece).quickTurn && rotation % 2 === 0;
  const turned = turnTo(state, (rotation + quarters + turns) % turns) || (upright && state.quickTurnReady && turnTo(state, (rotation + 2) & 3));
  state.quickTurnReady = !turned && upright;
  return turned;
}

/**
 * Gives a shifter its next shape, as it was dealt: unturned, as far from where it would appear as the last shape is, and at
 * the same height. A wider one moves in from the wall. False means it has no room there, or can't change.
 */
function tryShift(state: FusionState): boolean {
  const { falling } = state;
  const piece = shifted(falling.piece);
  if (!piece) return false;
  const x = falling.x + kindOf(piece).spawn(piece).x - kindOf(falling.piece).spawn(falling.piece).x;
  const cells = placed(piece, x, 0, 0);
  const inward = Math.max(0, -Math.min(...cells.map((cell) => cell.x))) - Math.max(0, Math.max(...cells.map((cell) => cell.x)) - (FUSION_WIDTH - 1));
  const next: FallingPiece = { piece, x: x + inward, y: lowestRow(state) - Math.min(...cells.map((cell) => cell.y)), rotation: 0 };
  if (!hasRoom(state, next)) return false;
  state.falling = next;
  state.quickTurnReady = false;
  return true;
}

/** Swaps the falling piece with the held one, or with the next. False means the new piece has no room. */
function hold(state: FusionState): boolean {
  const incoming = state.held;
  state.held = state.falling.piece;
  state.holdUsed = true;
  return incoming ? enter(state, incoming) : spawn(state);
}

/** Where the piece comes to rest: Tetra pieces, before they sink, and capsules as a whole, and other loose ones cell by cell. */
function landing(state: FusionState): PlacedTile[] {
  const cells = pieceCells(state.falling);
  if (kindOf(state.falling.piece).rigid) {
    let rows = 0;
    while (fits(state, 0, -rows - 1)) rows++;
    return cells.map((cell) => ({ ...cell, y: cell.y - rows }));
  }
  const taken = new Set<number>();
  const isFree = (x: number, y: number) => y >= 0 && state.cells[y * FUSION_WIDTH + x] === Tile.Empty && !taken.has(y * FUSION_WIDTH + x);
  const resting = new Map<PlacedTile, PlacedTile>();
  for (const cell of [...cells].sort((a, b) => a.y - b.y)) {
    let { y } = cell;
    while (isFree(cell.x, y - 1)) y--;
    taken.add(y * FUSION_WIDTH + cell.x);
    resting.set(cell, { ...cell, y });
  }
  return cells.map((cell) => resting.get(cell)!);
}

function step(state: FusionState, buttons: number, context: BoardContext): void {
  const rules = FUSION_RULES;
  const pressed = buttons & ~state.heldBefore;
  state.heldBefore = buttons;
  // Only the cursor moves while the piece is frozen. What is still held afterwards starts again.
  const inPlay = !state.settling || state.settling.afterSwap;
  const frozen = inPlay && state.swap !== null && state.swap.meter > 0 && (buttons & Button.FreezePiece) !== 0;
  const dx = stepSideways(state.sideways, frozen ? 0 : buttons, frozen ? 0 : pressed, rules.repeatDelay, rules.repeatInterval);
  if (state.raiseWait > 0) state.raiseWait--;
  if (pressed & Button.Raise && state.games.includes("capsule")) state.raiseAsked = true;
  if (frozen) context.handling?.release();
  state.swapping = frozen;
  if (frozen) swapStep(state, state.swap!, buttons, pressed, context);
  // The time starts once what the last clear set in motion is over.
  if (state.chain > 0 && !state.settling?.cleared) state.chainFrames--;
  if (state.settling) {
    settleStep(state, state.settling, context);
    return;
  }
  endChainIfOver(state);
  if (frozen) return;

  if (state.games.includes("capsule") && state.raiseWait === 0 && (state.raiseAsked || buttons & Button.Raise) && !raise(state, context)) {
    context.emit({ type: "toppedOut" });
    return;
  }

  if (pressed & Button.Hold && !state.holdUsed) {
    context.emit({ type: "pieceHeld" });
    if (!hold(state)) {
      context.emit({ type: "toppedOut" });
      return;
    }
  }

  const startedGrounded = !fits(state, 0, -1);
  const shiftedShape = (pressed & Button.ChangeShifter) !== 0 && tryShift(state);
  if (shiftedShape) context.emit({ type: "pieceShifted" });
  // With an empty meter, buttons meant for the cursor do nothing until Swap is let go.
  const aimsAtCursor = state.swap !== null && (buttons & Button.FreezePiece) !== 0;
  const { turns } = kindOf(state.falling.piece);
  // Half of a full circle, rounded up for the three places of a row of panels.
  const half = pressed & Button.Rotate180 ? Math.ceil(turns / 2) : 0;
  const turn = aimsAtCursor ? 0 : (pressed & Button.RotateCw ? 1 : 0) - (pressed & Button.RotateCcw ? 1 : 0) + half;
  // Together they can make a full circle, which leaves the piece as it is.
  const turned = turn % turns !== 0 && tryTurn(state, turn);
  if (turned) context.emit({ type: "pieceRotated" });
  const piece = { tryMove: (columns: number, rows: number) => tryMove(state, columns, rows), canFall: () => fits(state, 0, -1), lowestRow: () => lowestRow(state) };
  const { fellFirst, moved } = moveInPlay(state, buttons, dx, rules, context, piece);

  if (pressed & Button.HardDrop && !aimsAtCursor && !context.handling?.blocksHardDrop) {
    let rows = 0;
    while (tryMove(state, 0, -1)) rows++;
    const { falling } = state;
    const cells = pieceCells(falling.piece.game === "tetra" ? { ...falling, y: falling.y - sinkDepth(state) } : falling);
    context.emit({ type: "hardDropped", rows, cells });
    lock(state, context, true);
    return;
  }

  if (fallOrLock(state, buttons, rules, context, piece, { fellFirst, startedGrounded, acted: shiftedShape || turned || moved })) lock(state, context, false);
}

function endChainIfOver(state: FusionState): void {
  if (state.chainFrames <= 0) state.chain = 0;
}

/** GDD 4.3: a frozen piece, a cursor, and a meter that runs down meanwhile. */
function swapStep(state: FusionState, swap: PanelSwapState, buttons: number, pressed: number, context: BoardContext): void {
  swap.meter--;
  moveCursor(swap, buttons, pressed);
  if (!(pressed & Button.Swap)) return;
  const at = swap.y * FUSION_WIDTH + swap.x;
  // What is about to clear can't be pulled apart.
  if (clearing(state).some(({ x, y }) => [at, at + 1].includes(y * FUSION_WIDTH + x))) return;
  const { x, y } = swap;
  const swapped = aroundPiece(state, (cells) => {
    if (!swapCells(cells, swap)) return null;
    const before = [...cells];
    settle(cells);
    return { tiles: [before[at]!, before[at + 1]!] as [number, number], fell: fallsBetween(before, cells, FUSION_WIDTH) };
  });
  if (!swapped) return;
  const { tiles, fell } = swapped;
  context.emit({ type: "panelsSwapped", x, y, tiles });
  if (findMatches(state.cells, state.games).length === 0) {
    if (fell.length > 0) tellSettled(state, 0, context, fell);
    return;
  }
  // Everyone gets to see what clears before it does.
  if (state.settling) state.settling.frames = Math.max(state.settling.frames, SETTLE_FRAMES);
  else {
    state.settling = { frames: SETTLE_FRAMES, sinker: null, cleared: false, garbageLanded: false, afterSwap: true };
  }
  // This frame counts already.
  tellSettled(state, state.settling.frames - 1, context, fell);
}

/** `frames` is 0 if the board doesn't wait. */
function tellSettled(state: FusionState, frames: number, { emit }: BoardContext, fell: FallenTile[], gone: PlacedTile[] = []): void {
  emit({ type: "tilesSettled", frames, clears: clearing(state).length > 0, fell, gone });
}

/** Changes the cells while the frozen piece keeps its place. Loose pieces that land on it stay there until the next lock. */
function aroundPiece<T>(state: FusionState, change: (cells: number[]) => T): T {
  const own = pieceCells(state.falling);
  write(state, own.map((cell) => ({ ...cell, tile: BLOCKED })));
  const result = change(state.cells);
  write(state, own.map((cell) => ({ ...cell, tile: Tile.Empty })));
  return result;
}

/**
 * Moves the stack up over a new row of viruses, as in Capsule. The falling piece goes along if there is
 * room above it. False means something was pushed past the top.
 */
function raise(state: FusionState, context: BoardContext): boolean {
  if (state.cells.slice(-FUSION_WIDTH).some((tile) => tile !== Tile.Empty)) return false;
  shiftUp(state.cells);
  if (pieceCells(state.falling).every(({ y }) => y < FUSION_HEIGHT - 1)) {
    state.falling.y++;
    state.lockDelay.lowestRow++;
  }
  state.raiseWait = RAISE_WAIT;
  state.raiseAsked = false;
  context.emit({ type: "virusesRaised", viruses: placeRaisedViruses(state.cells, state.games, state.virusStream) });
  context.emit({ type: "stackMovedUp", rows: 1 });
  return fits(state, 0, 0);
}

function write(state: FusionState, cells: readonly PlacedTile[]): void {
  for (const { x, y, tile } of cells) state.cells[y * FUSION_WIDTH + x] = tile;
}

function lock(state: FusionState, context: BoardContext, hardDropped: boolean): void {
  const { falling } = state;
  const isTetra = falling.piece.game === "tetra";
  write(state, pieceCells(falling));
  const before = [...state.cells];
  context.emit({ type: "pieceLocked" });
  state.holdUsed = false;
  const settling: Settling = { frames: SETTLE_FRAMES, sinker: null, cleared: false, garbageLanded: false, afterSwap: false };
  state.settling = settling;
  settle(state.cells);
  let fell = fallsBetween(before, state.cells, FUSION_WIDTH, isTetra ? [] : pieceCells(falling));
  if (!isTetra) return tellSettled(state, settling.frames, context, fell);

  const sinker: Sinker = { ...falling, crushed: [] };
  if (hardDropped) {
    for (let moved = sinkRow(state, sinker, context); moved; moved = sinkRow(state, sinker, context)) fell = joinFalls(fell, moved);
    rain(state, sinker, context);
  } else if (canSink(state, sinker)) {
    settling.sinker = sinker;
    settling.frames = FUSION_RULES.sinkFrames;
    return tellSettled(state, 0, context, fell);
  }
  tellSettled(state, settling.frames, context, fell);
}

/** How many rows below the piece in play a Tetra piece would sink to a stop: only what never falls holds it up. */
function sinkDepth({ falling, cells }: FusionState): number {
  const own = pieceCells(falling);
  const isOpen = (at: number) => at >= 0 && (cells[at] === Tile.Empty || isLoose(cells[at]!));
  let rows = 0;
  while (own.every(({ x, y }) => isOpen((y - rows - 1) * FUSION_WIDTH + x))) rows++;
  return rows;
}

/** The floor, Tetra blocks and other solid tiles stop it. Its own blocks don't. */
function canSink(state: FusionState, sinker: Sinker): boolean {
  const own = pieceCells(sinker);
  return own.every(({ x, y }) => {
    if (y === 0) return false;
    const below = state.cells[(y - 1) * FUSION_WIDTH + x]!;
    return below === Tile.Empty || isLoose(below) || own.some((other) => other.x === x && other.y === y - 1);
  });
}

/** Moves it down one row, crushing what is there. What lies on it comes along. Returns what fell, or null if it can't sink. */
function sinkRow(state: FusionState, sinker: Sinker, context: BoardContext): FallenTile[] | null {
  if (!canSink(state, sinker)) return null;
  write(state, pieceCells(sinker).map((cell) => ({ ...cell, tile: Tile.Empty })));
  sinker.y--;
  const hit: PlacedTile[] = [];
  for (const { x, y } of pieceCells(sinker)) {
    const at = y * FUSION_WIDTH + x;
    const tile = state.cells[at]!;
    if (tile !== Tile.Empty) hit.push({ x, y, tile });
    if (fusionTile(tile)?.game) sinker.crushed.unshift({ x, tile: unlinked(tile) });
    removeCell(state.cells, at);
  }
  write(state, pieceCells(sinker));
  const before = [...state.cells];
  settle(state.cells);
  if (hit.length > 0) context.emit({ type: "piecesCrushed", cells: hit });
  return fallsBetween(before, state.cells, FUSION_WIDTH);
}

/** Crushed pieces come back in from the top, each in its own column. What has no room is lost. */
function rain(state: FusionState, { crushed }: Sinker, context: BoardContext): void {
  const cells = crushed.flatMap(({ x, tile }) => {
    const y = dropFromTop(state.cells, x, tile);
    return y === null ? [] : [{ x, y, tile }];
  });
  if (cells.length > 0) context.emit({ type: "piecesReturned", cells });
}

/** Counts down, then sinks a row, clears a link, lands garbage, or deals the next piece. */
function settleStep(state: FusionState, settling: Settling, context: BoardContext): void {
  if (--settling.frames > 0) return;
  if (settling.sinker) {
    const { sinker } = settling;
    const moved = sinkRow(state, sinker, context);
    // What lies on the piece only comes along with it.
    const fell = moved?.filter(({ x }) => !pieceCells(sinker).some((cell) => cell.x === x)) ?? [];
    if (moved && canSink(state, sinker)) {
      settling.frames = FUSION_RULES.sinkFrames;
      if (fell.length > 0) tellSettled(state, 0, context, fell);
      return;
    }
    rain(state, sinker, context);
    settling.sinker = null;
    settling.frames = SETTLE_FRAMES;
    tellSettled(state, settling.frames, context, fell);
    return;
  }
  if (!settling.garbageLanded) {
    const gone = clearing(state);
    const cleared = without(state.cells, gone, FUSION_WIDTH);
    if (clearLink(state, context)) {
      settling.cleared = true;
      settling.frames = LINK_FRAMES;
      tellSettled(state, settling.frames, context, fallsBetween(cleared, state.cells, FUSION_WIDTH), gone);
      return;
    }
    endChainIfOver(state);
    if (settling.afterSwap) {
      state.settling = null;
      return;
    }
    const before = [...state.cells];
    if (!settling.cleared && state.chain === 0 && landGarbage(state, context)) {
      settling.garbageLanded = true;
      settling.frames = SETTLE_FRAMES;
      tellSettled(state, settling.frames, context, fallsBetween(before, state.cells, FUSION_WIDTH));
      return;
    }
  }
  if (middleBlocked(state) || !spawn(state)) context.emit({ type: "toppedOut" });
}

/** Everything that clears at once is one link of the shared chain. False means nothing did. */
function clearLink(state: FusionState, context: BoardContext): boolean {
  const matches = findMatches(state.cells, state.games);
  if (matches.length === 0) return false;
  const chain = ++state.chain;
  state.chainFrames = FUSION_RULES.chainFrames;
  const { matched, garbage } = cellsRemoved(state.cells, matches);
  const viruses = matched.filter((at) => isVirus(state.cells[at]!)).length;
  const units = linkAttack(matches, chain, state.score, state.cells);
  if (state.settling?.afterSwap) aroundPiece(state, (cells) => removeMatches(cells, matches));
  else removeMatches(state.cells, matches);
  if (state.swap) state.swap.meter = Math.min(FUSION_RULES.swapMeterFrames, state.swap.meter + FUSION_RULES.swapRefillFrames);
  context.emit({
    type: "fusionCleared",
    chain,
    games: state.games.filter((game) => matches.some((match) => match.game === game)),
    lines: matches.filter(({ game }) => game === "tetra").length,
    tiles: matched.length,
    garbage: garbage.length,
    viruses,
  });
  if (units > 0) context.emit({ type: "attack", units });
  return true;
}

/** Drops waiting garbage in: full rows first, then the rest in different random columns. False means there was none. */
function landGarbage(state: FusionState, context: BoardContext): boolean {
  const landing = context.takeGarbage();
  if (landing.length === 0) return false;
  const units = landing.reduce((sum, garbage) => sum + garbage.units, 0);
  const columns = shuffledColumns(FUSION_WIDTH, landing[0]!.roll);
  // A full column at the side isn't a loss by itself: only the middle counts.
  for (let i = 0; i < units; i++) dropFromTop(state.cells, columns[i % FUSION_WIDTH]!, Tile.BlobGarbage);
  context.emit({ type: "garbageLanded", units });
  return true;
}

/** What clears when the current wait is over, so that people can see it coming. */
function clearing({ settling, cells, games }: FusionState): PlacedTile[] {
  if (!settling || settling.garbageLanded || settling.sinker) return [];
  const { matched, garbage } = cellsRemoved(cells, findMatches(cells, games));
  return [...matched, ...garbage].map((at) => ({ x: at % FUSION_WIDTH, y: Math.floor(at / FUSION_WIDTH), tile: cells[at]! }));
}

function sinking({ piece, x, y, rotation, crushed }: Sinker): NonNullable<BoardView["sinking"]> {
  const heights = new Array<number>(FUSION_WIDTH).fill(0);
  return { piece: placed(piece, x, y, rotation), crushed: crushed.map((tile) => ({ ...tile, y: heights[tile.x]!++ })) };
}

const hasPiece = ({ settling }: FusionState) => !settling || settling.afterSwap;

function helperInPlay(piece: FusionPiece): Pick<BoardView, "fallingHelper" | "fallingBecomes"> {
  const { helper, becomes } = previewOf(piece);
  return { ...(helper && { fallingHelper: helper }), ...(becomes && { fallingBecomes: becomes }) };
}

export const fusionBoard: BoardModule<FusionState, FusionBoardSetup> = {
  create,
  step,
  garbageShape: ({ units }) => ({
    width: Math.min(units, FUSION_WIDTH),
    height: Math.ceil(units / FUSION_WIDTH),
    cells: Array.from({ length: units }, (_, i) => ({ x: i % FUSION_WIDTH, y: Math.floor(i / FUSION_WIDTH), tile: Tile.BlobGarbage })),
  }),
  stackHeight: (state) => ({ rows: rowsUsed(state.cells, FUSION_WIDTH), of: FUSION_VISIBLE_HEIGHT }),
  view: (state) => ({
    width: FUSION_WIDTH,
    height: FUSION_HEIGHT,
    visibleHeight: FUSION_VISIBLE_HEIGHT,
    cells: Uint8Array.from(state.cells),
    falling: !hasPiece(state) ? [] : pieceCells(state.falling),
    ...(hasPiece(state) ? helperInPlay(state.falling.piece) : {}),
    ghost: !hasPiece(state) ? [] : landing(state),
    clearing: clearing(state),
    next: state.next.slice(0, FUSION_RULES.nextShown).map(previewOf),
    hold: { piece: state.held && previewOf(state.held), available: !state.holdUsed },
    ...(state.swap ? { swapMeter: { left: state.swap.meter, full: FUSION_RULES.swapMeterFrames } } : {}),
    ...(state.swap && state.swapping ? { cursor: { x: state.swap.x, y: state.swap.y, width: 2 } } : {}),
    ...(state.settling?.sinker ? { sinking: sinking(state.settling.sinker) } : {}),
    ...(state.chain > 0 ? { sharedChain: { length: state.chain, left: Math.max(0, state.chainFrames), full: FUSION_RULES.chainFrames } } : {}),
    // One clear isn't a chain yet.
    streaks: state.chain >= 2 ? [{ kind: "chain", length: state.chain }] : [],
  }),
};
