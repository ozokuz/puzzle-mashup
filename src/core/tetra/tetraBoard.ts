import type { ClearDetails } from "../events";
import type { BoardContext, GameModule, GameBoardSetup } from "../board";
import type { PiecePreview, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { UNITS_PER_ROW } from "../garbage";
import { fallDue, lockDelayOver, newLockDelay, type LockDelay } from "../falling";
import type { RulePreset } from "../gameModes";
import { createStream, nextInt, type RandomStream } from "../random";
import { stepSideways, type SidewaysRepeat } from "../repeat";
import { rowsUsed, Tile } from "../tiles";
import { scoreClear, type TetraStreaks } from "./tetraAttack";
import { isLastKick, kicksFor } from "./tetraKicks";
import { TETRA_LETTERS, TETRA_PIECES } from "./tetraPieces";
import { TETRA_HEIGHT, TETRA_RULES, TETRA_VISIBLE_HEIGHT, TETRA_WIDTH, type TetraRules } from "./tetraRules";
import { judgeSpin } from "./tetraSpins";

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
  /** Null until something is held. */
  held: number | null;
  /** Hold works once per piece. */
  holdUsed: boolean;
  lockDelay: LockDelay;
  /** Whether the last thing the piece did was turn, and by which kick. */
  lastTurn: "none" | "turn" | "lastKick";
  streaks: TetraStreaks;
  /** The board was left and has come to rest. The next piece appears when the player is back. */
  rest?: true;
}

function rulesOf(state: TetraState): TetraRules {
  return TETRA_RULES[state.rulePreset];
}

function create(setup: GameBoardSetup, seeds: { pieces: number }): TetraState {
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
    held: null,
    holdUsed: false,
    lockDelay: newLockDelay(TETRA_HEIGHT),
    lastTurn: "none",
    streaks: { combo: 0, backToBack: 0 },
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

/** Adds random pieces: one by one, or a shuffled bag of all seven. */
function dealMore(state: TetraState): void {
  const count = TETRA_PIECES.length;
  if (rulesOf(state).randomizer === "uniform") {
    state.next.push(nextInt(state.pieceStream, count));
    return;
  }
  const bag = TETRA_PIECES.map((_, piece) => piece);
  for (let i = count - 1; i > 0; i--) {
    const j = nextInt(state.pieceStream, i + 1);
    [bag[i], bag[j]] = [bag[j]!, bag[i]!];
  }
  state.next.push(...bag);
}

/** Deals the next piece. False means it has no room: a top-out. */
function spawn(state: TetraState): boolean {
  while (state.next.length < rulesOf(state).nextShown + 1) dealMore(state);
  return enter(state, state.next.shift()!);
}

/** Puts a piece in the hidden rows in its spawn orientation. False means it has no room. */
function enter(state: TetraState, piece: number): boolean {
  const { size } = TETRA_PIECES[piece]!;
  state.falling = {
    piece,
    rotation: 0,
    x: Math.floor((TETRA_WIDTH - size) / 2),
    y: TETRA_HEIGHT - size,
  };
  state.fallProgress = 0;
  state.lastTurn = "none";
  state.lockDelay = newLockDelay(lowestRow(state));
  return fits(state, piece, 0, state.falling.x, state.falling.y);
}

function canMove(state: TetraState, dx: number, dy: number): boolean {
  const f = state.falling;
  return fits(state, f.piece, f.rotation, f.x + dx, f.y + dy);
}

function tryMove(state: TetraState, dx: number, dy: number): boolean {
  if (!canMove(state, dx, dy)) return false;
  state.falling.x += dx;
  state.falling.y += dy;
  state.lastTurn = "none";
  return true;
}

/** Turns the piece by 1, 2 or 3 clockwise quarters, with kicks if the rules have them. */
function tryTurn(state: TetraState, quarters: number): boolean {
  const f = state.falling;
  const rotation = (f.rotation + quarters) & 3;
  const kicks = kicksFor(TETRA_LETTERS[f.piece]!, f.rotation, rotation);
  const tries = rulesOf(state).fullRotation ? kicks : kicks.slice(0, 1);
  const kick = tries.findIndex(([dx, dy]) => fits(state, f.piece, rotation, f.x + dx, f.y + dy));
  if (kick < 0) return false;
  f.rotation = rotation;
  f.x += tries[kick]![0];
  f.y += tries[kick]![1];
  state.lastTurn = isLastKick(quarters, kick) ? "lastKick" : "turn";
  return true;
}

function lowestRow(state: TetraState): number {
  const f = state.falling;
  return f.y + Math.min(...TETRA_PIECES[f.piece]!.rotations[f.rotation]!.map(([, y]) => y));
}

/** How many rows the piece could fall from here. */
function dropDistance(state: TetraState): number {
  let rows = 0;
  while (canMove(state, 0, -rows - 1)) rows++;
  return rows;
}

/** Swaps the falling piece with the held one, or with the next. False means the new piece has no room. */
function hold(state: TetraState): boolean {
  const incoming = state.held;
  state.held = state.falling.piece;
  state.holdUsed = true;
  return incoming === null ? spawn(state) : enter(state, incoming);
}

function step(state: TetraState, buttons: number, context: BoardContext): void {
  const rules = rulesOf(state);
  const pressed = buttons & ~state.heldBefore;
  state.heldBefore = buttons;

  if (state.rest) {
    delete state.rest;
    if (!spawn(state)) {
      context.emit({ type: "toppedOut" });
      return;
    }
  }
  if (context.left && !context.left.touched && !canMove(state, 0, -1)) {
    state.holdUsed = false;
    state.rest = true;
    return;
  }

  if (rules.holdGhostHardDrop && pressed & Button.Hold && !state.holdUsed) {
    context.emit({ type: "pieceHeld" });
    if (!hold(state)) {
      context.emit({ type: "toppedOut" });
      return;
    }
  }

  const startedGrounded = !canMove(state, 0, -1);
  let acted = false;
  let turn = (pressed & Button.RotateCw ? 1 : 0) - (pressed & Button.RotateCcw ? 1 : 0);
  if (rules.fullRotation && pressed & Button.Rotate180) turn += 2;
  if ((turn & 3) !== 0 && tryTurn(state, turn & 3)) {
    acted = true;
    context.emit({ type: "pieceRotated" });
  }

  const dx = stepSideways(state.sideways, buttons, pressed, rules.repeatDelay, rules.repeatInterval);
  if (dx !== 0 && tryMove(state, dx, 0)) {
    acted = true;
    context.emit({ type: "pieceMoved" });
  }

  if (rules.holdGhostHardDrop && pressed & Button.HardDrop) {
    const rows = dropDistance(state);
    if (rows > 0) tryMove(state, 0, -rows);
    context.emit({ type: "hardDropped", rows });
    lock(state, context);
    return;
  }

  if (rules.lock === "failedGravityStep") {
    if (!gravityStep(state, buttons, context.speed)) return;
    if (!fallOne(state, buttons, context)) lock(state, context);
    return;
  }
  const grounded = !canMove(state, 0, -1);
  if (grounded) state.fallProgress = 0;
  else if (gravityStep(state, buttons, context.speed)) fallOne(state, buttons, context);
  const over = lockDelayOver(state.lockDelay, rules.lock, {
    row: lowestRow(state),
    wasGrounded: startedGrounded || grounded,
    acted,
    grounded: !canMove(state, 0, -1),
  });
  if (over) lock(state, context);
}

/** False means that something is in the way. */
function fallOne(state: TetraState, buttons: number, context: BoardContext): boolean {
  if (!tryMove(state, 0, -1)) return false;
  if (buttons & Button.SoftDrop) context.emit({ type: "softDropped", rows: 1 });
  return true;
}

function gravityStep(state: TetraState, buttons: number, speed: number): boolean {
  const rules = rulesOf(state);
  const softDropping = (buttons & Button.SoftDrop) !== 0;
  const framesPerRow = softDropping ? Math.min(rules.softDrop, rules.gravity) : rules.gravity;
  return fallDue(state, framesPerRow, speed);
}

/** Judges the piece where it is about to lock, before any line disappears. */
function spinOf(state: TetraState): ClearDetails["spin"] {
  if (state.lastTurn === "none" || !rulesOf(state).bonuses) return "none";
  const f = state.falling;
  return judgeSpin(
    TETRA_LETTERS[f.piece]!, f, state.lastTurn === "lastKick", (dx, dy) => canMove(state, dx, dy), (x, y) => isSolid(state, x, y),
  );
}

/** Walls and the floor are solid. The space above the board isn't. */
function isSolid(state: TetraState, x: number, y: number): boolean {
  if (x < 0 || x >= TETRA_WIDTH || y < 0) return true;
  return y < TETRA_HEIGHT && state.cells[y * TETRA_WIDTH + x] !== Tile.Empty;
}

function lock(state: TetraState, context: BoardContext): void {
  const f = state.falling;
  const spin = spinOf(state);
  const { tile, rotations } = TETRA_PIECES[f.piece]!;
  for (const [cx, cy] of rotations[f.rotation]!) state.cells[(f.y + cy) * TETRA_WIDTH + f.x + cx] = tile;
  context.emit({ type: "pieceLocked" });

  const { lines, garbageLines } = clearLines(state);
  if (lines > 0) {
    const boardEmpty = state.cells.every((cell) => cell === Tile.Empty);
    const { details, units } = scoreClear(rulesOf(state), state.streaks, lines, spin, boardEmpty);
    context.emit({ type: "linesCleared", ...details, garbageLines });
    if (units > 0) context.emit({ type: "attack", units });
  } else {
    state.streaks.combo = 0;
    if (!landGarbage(state, context)) {
      context.emit({ type: "toppedOut" });
      return;
    }
  }
  state.holdUsed = false;
  if (context.left) state.rest = true;
  else if (!spawn(state)) context.emit({ type: "toppedOut" });
}

function clearLines(state: TetraState): { lines: number; garbageLines: number } {
  const kept: number[] = [];
  let lines = 0;
  let garbageLines = 0;
  for (let y = 0; y < TETRA_HEIGHT; y++) {
    const row = state.cells.slice(y * TETRA_WIDTH, (y + 1) * TETRA_WIDTH);
    if (row.includes(Tile.Empty)) kept.push(...row);
    else {
      lines++;
      if (row.includes(Tile.TetraGarbage)) garbageLines++;
    }
  }
  if (lines === 0) return { lines, garbageLines };
  while (kept.length < state.cells.length) kept.push(Tile.Empty);
  state.cells = kept;
  return { lines, garbageLines };
}

/** Rows with one shared hole. */
function garbageRows(units: number, roll: number): number[] {
  const hole = roll % TETRA_WIDTH;
  return Array.from({ length: (units / UNITS_PER_ROW) * TETRA_WIDTH }, (_, i) =>
    i % TETRA_WIDTH === hole ? Tile.Empty : Tile.TetraGarbage,
  );
}

/** Pushes waiting rows in from below. False means blocks were pushed past the hidden rows. */
function landGarbage(state: TetraState, context: BoardContext): boolean {
  for (const { units, roll } of context.takeGarbage()) {
    const added = garbageRows(units, roll);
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

export const tetraBoard: GameModule<TetraState> = {
  rulePresets: ["classic", "modern"],
  create,
  step,
  activity: (state) => (state.rest ? "rest" : "piece"),
  garbageShape: ({ units, roll }) => ({
    width: TETRA_WIDTH,
    height: units / UNITS_PER_ROW,
    cells: garbageRows(units, roll).flatMap((tile, i) =>
      tile === Tile.Empty ? [] : [{ x: i % TETRA_WIDTH, y: Math.floor(i / TETRA_WIDTH), tile }],
    ),
  }),
  stackHeight: (state) => ({ rows: rowsUsed(state.cells, TETRA_WIDTH), of: TETRA_VISIBLE_HEIGHT }),
  view(state) {
    const f = state.falling;
    const { holdGhostHardDrop, nextShown } = rulesOf(state);
    const { tile, rotations } = TETRA_PIECES[f.piece]!;
    const falling: PlacedTile[] = state.rest ? [] : rotations[f.rotation]!.map(([cx, cy]) => ({ x: f.x + cx, y: f.y + cy, tile }));
    const drop = holdGhostHardDrop && !state.rest ? dropDistance(state) : 0;
    const { combo, backToBack } = state.streaks;
    return {
      width: TETRA_WIDTH,
      height: TETRA_HEIGHT,
      visibleHeight: TETRA_VISIBLE_HEIGHT,
      cells: Uint8Array.from(state.cells),
      falling,
      ghost: holdGhostHardDrop ? falling.map((c) => ({ ...c, y: c.y - drop })) : [],
      clearing: [],
      next: state.next.slice(0, nextShown).map(preview),
      hold: holdGhostHardDrop
        ? { piece: state.held === null ? null : preview(state.held), available: !state.holdUsed }
        : null,
      // One clear isn't a combo yet, but one quad or spin already makes the next one stronger.
      streaks: [
        ...(combo >= 2 ? [{ kind: "combo" as const, length: combo }] : []),
        ...(backToBack >= 1 ? [{ kind: "backToBack" as const, length: backToBack }] : []),
      ],
    };
  },
};
