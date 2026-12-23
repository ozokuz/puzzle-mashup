import type { BoardContext, BoardModule, BoardSetup } from "../board";
import type { PiecePreview, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { UNITS_PER_ROW } from "../garbage";
import type { RulePreset } from "../gameModes";
import { createStream, nextInt, type RandomStream } from "../random";
import { stepSideways, type SidewaysRepeat } from "../repeat";
import { Tile } from "../tiles";
import { TETRA_LETTERS, TETRA_PIECES } from "./tetraPieces";
import { TETRA_HEIGHT, TETRA_RULES, TETRA_VISIBLE_HEIGHT, TETRA_WIDTH, type TetraRules } from "./tetraRules";

interface FallingPiece {
  piece: number;
  rotation: number;
  /** Bottom-left of the piece's box. */
  x: number;
  y: number;
}

export interface TetraState {
  rulePreset: RulePreset;
  /** Locked tiles, bottom row first, hidden rows included. */
  cells: number[];
  falling: FallingPiece;
  /** Upcoming pieces, always at least as many as are shown. */
  next: number[];
  pieceStream: RandomStream;
  heldBefore: number;
  sideways: SidewaysRepeat;
  /** Progress towards the next row, in tenths of a frame. */
  fallProgress: number;
}

function rulesOf(state: TetraState): TetraRules {
  return TETRA_RULES[state.rulePreset]!;
}

function create(setup: BoardSetup, seeds: { pieces: number }): TetraState {
  const start = setup.start ?? { rows: [] };
  const state: TetraState = {
    rulePreset: setup.rulePreset,
    cells: parseRows(start.rows),
    falling: { piece: 0, rotation: 0, x: 0, y: 0 },
    next: [...(start.pieces ?? "")].map((letter) => indexOfLetter(letter)),
    pieceStream: createStream(seeds.pieces),
    heldBefore: 0,
    sideways: { direction: 0, wait: 0 },
    fallProgress: 0,
  };
  if (!spawn(state)) throw new Error("The prepared board blocks the first piece");
  return state;
}

function indexOfLetter(letter: string): number {
  const index = TETRA_LETTERS.indexOf(letter);
  if (index < 0) throw new Error(`Unknown Tetra piece "${letter}"`);
  return index;
}

function parseRows(rows: string[]): number[] {
  if (rows.length > TETRA_HEIGHT) throw new Error(`A Tetra board has ${TETRA_HEIGHT} rows, not ${rows.length}`);
  const cells = new Array<number>(TETRA_WIDTH * TETRA_HEIGHT).fill(Tile.Empty);
  rows.forEach((row, i) => {
    if (row.length !== TETRA_WIDTH) throw new Error(`A Tetra row has ${TETRA_WIDTH} cells: "${row}"`);
    const y = rows.length - 1 - i;
    [...row].forEach((letter, x) => {
      if (letter === ".") return;
      cells[y * TETRA_WIDTH + x] = letter === "#" ? Tile.TetraGarbage : TETRA_PIECES[indexOfLetter(letter)]!.tile;
    });
  });
  return cells;
}

function fits(state: TetraState, piece: number, rotation: number, x: number, y: number): boolean {
  for (const [cx, cy] of TETRA_PIECES[piece]!.rotations[rotation]!) {
    const px = x + cx;
    const py = y + cy;
    if (px < 0 || px >= TETRA_WIDTH || py < 0 || py >= TETRA_HEIGHT) return false;
    if (state.cells[py * TETRA_WIDTH + px] !== Tile.Empty) return false;
  }
  return true;
}

/** Deals the next piece into the hidden rows. False means it has no room: a top-out. */
function spawn(state: TetraState): boolean {
  const { nextShown } = rulesOf(state);
  while (state.next.length < nextShown + 1) state.next.push(nextInt(state.pieceStream, TETRA_PIECES.length));
  const piece = state.next.shift()!;
  const { size } = TETRA_PIECES[piece]!;
  state.falling = {
    piece,
    rotation: 0,
    x: Math.floor((TETRA_WIDTH - size) / 2),
    y: TETRA_HEIGHT - size,
  };
  state.fallProgress = 0;
  return fits(state, piece, 0, state.falling.x, state.falling.y);
}

function tryMove(state: TetraState, dx: number, dy: number, turn: number): boolean {
  const f = state.falling;
  const rotation = (f.rotation + turn) & 3;
  if (!fits(state, f.piece, rotation, f.x + dx, f.y + dy)) return false;
  f.rotation = rotation;
  f.x += dx;
  f.y += dy;
  return true;
}

function step(state: TetraState, buttons: number, context: BoardContext): void {
  const rules = rulesOf(state);
  const pressed = buttons & ~state.heldBefore;
  state.heldBefore = buttons;

  const turn = (pressed & Button.RotateCw ? 1 : 0) - (pressed & Button.RotateCcw ? 1 : 0);
  if (turn !== 0 && tryMove(state, 0, 0, turn)) context.emit({ type: "pieceRotated" });

  const dx = stepSideways(state.sideways, buttons, pressed, rules.repeatDelay, rules.repeatInterval);
  if (dx !== 0 && tryMove(state, dx, 0, 0)) context.emit({ type: "pieceMoved" });

  const softDropping = (buttons & Button.SoftDrop) !== 0;
  const framesPerRow = softDropping ? Math.min(rules.softDrop, rules.gravity) : rules.gravity;
  state.fallProgress += context.speed;
  if (state.fallProgress < framesPerRow * 10) return;
  state.fallProgress = Math.min(state.fallProgress - framesPerRow * 10, context.speed - 1);
  if (!tryMove(state, 0, -1, 0)) lock(state, context);
}

function lock(state: TetraState, context: BoardContext): void {
  const f = state.falling;
  const { tile, rotations } = TETRA_PIECES[f.piece]!;
  for (const [cx, cy] of rotations[f.rotation]!) state.cells[(f.y + cy) * TETRA_WIDTH + f.x + cx] = tile;
  context.emit({ type: "pieceLocked" });

  const lines = clearLines(state);
  if (lines > 0) {
    context.emit({ type: "linesCleared", lines });
    const rows = rulesOf(state).attackRows[lines]!;
    if (rows > 0) context.emit({ type: "attack", units: rows * UNITS_PER_ROW });
  } else if (!landGarbage(state, context)) {
    context.emit({ type: "toppedOut" });
    return;
  }
  if (!spawn(state)) context.emit({ type: "toppedOut" });
}

function clearLines(state: TetraState): number {
  const kept: number[] = [];
  let lines = 0;
  for (let y = 0; y < TETRA_HEIGHT; y++) {
    const row = state.cells.slice(y * TETRA_WIDTH, (y + 1) * TETRA_WIDTH);
    if (row.includes(Tile.Empty)) kept.push(...row);
    else lines++;
  }
  if (lines === 0) return 0;
  while (kept.length < state.cells.length) kept.push(Tile.Empty);
  state.cells = kept;
  return lines;
}

/** Pushes waiting rows in from below. False means blocks were pushed past the hidden rows. */
function landGarbage(state: TetraState, context: BoardContext): boolean {
  for (const { units, roll } of context.takeGarbage(UNITS_PER_ROW)) {
    const rows = units / UNITS_PER_ROW;
    const hole = roll % TETRA_WIDTH;
    const added: number[] = [];
    for (let i = 0; i < rows * TETRA_WIDTH; i++) {
      added.push(i % TETRA_WIDTH === hole ? Tile.Empty : Tile.TetraGarbage);
    }
    const kept = state.cells.length - added.length;
    const overflowed = state.cells.slice(kept).some((tile) => tile !== Tile.Empty);
    state.cells = [...added, ...state.cells.slice(0, kept)];
    context.emit({ type: "garbageLanded", units });
    if (overflowed) return false;
  }
  return true;
}

function preview(piece: number): PiecePreview {
  const { tile, rotations } = TETRA_PIECES[piece]!;
  const cells = rotations[0]!;
  const minY = Math.min(...cells.map(([, y]) => y));
  return {
    width: Math.max(...cells.map(([x]) => x)) + 1,
    height: Math.max(...cells.map(([, y]) => y)) - minY + 1,
    cells: cells.map(([x, y]) => ({ x, y: y - minY, tile })),
  };
}

export const tetraBoard: BoardModule<TetraState> = {
  rulePresets: ["classic"],
  create,
  step,
  view(state) {
    const f = state.falling;
    const { tile, rotations } = TETRA_PIECES[f.piece]!;
    const falling: PlacedTile[] = rotations[f.rotation]!.map(([cx, cy]) => ({ x: f.x + cx, y: f.y + cy, tile }));
    return {
      width: TETRA_WIDTH,
      height: TETRA_HEIGHT,
      visibleHeight: TETRA_VISIBLE_HEIGHT,
      cells: Uint8Array.from(state.cells),
      falling,
      ghost: [],
      next: state.next.slice(0, rulesOf(state).nextShown).map(preview),
      hold: null,
    };
  },
};
