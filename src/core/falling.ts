/** Falling and locking, shared by the games whose pieces lock after some frames on the ground. */
import type { BoardContext } from "./board";
import { Button } from "./buttons";
import { moveSideways } from "./handling";

/** Progress towards the next row, in tenths of a frame. */
export interface FallClock {
  fallProgress: number;
}

/** Advances the fall clock. True means the piece is due to fall one row. */
export function fallDue(clock: FallClock, framesPerRow: number, speed: number): boolean {
  clock.fallProgress += speed;
  if (clock.fallProgress < framesPerRow * 10) return false;
  clock.fallProgress = Math.min(clock.fallProgress - framesPerRow * 10, speed - 1);
  return true;
}

/** Frames per row, from a game's rules. */
export interface FallRules {
  gravity: number;
  /** For players without their own handling. */
  softDrop: number;
}

/** One frame of falling, by `tryFall`, which moves the piece down a row if it can. False if it was due to fall and had no room. */
function fall(clock: FallClock, buttons: number, { gravity, softDrop }: FallRules, { speed, handling, emit }: BoardContext, tryFall: () => boolean): boolean {
  const softDropping = (buttons & Button.SoftDrop) !== 0;
  if (!softDropping || !handling) {
    if (!fallDue(clock, softDropping ? softDrop : gravity, speed)) return true;
    if (!tryFall()) return false;
    if (softDropping) emit({ type: "softDropped", rows: 1 });
    return true;
  }
  const factor = handling.softDropFactor;
  const perRow = gravity * 10;
  if (factor !== "instant") clock.fallProgress += speed * factor;
  let rows = 0;
  let hasRoom = true;
  while (hasRoom && (factor === "instant" || clock.fallProgress >= perRow)) {
    hasRoom = tryFall();
    if (!hasRoom) clock.fallProgress = 0;
    else {
      rows++;
      if (factor !== "instant") clock.fallProgress -= perRow;
    }
  }
  if (rows > 0) emit({ type: "softDropped", rows });
  // A piece that has just landed gets at least one more frame.
  return hasRoom || rows > 0;
}

/** Whether the piece falls before it moves on this frame. One on the ground can always move first. */
function fallsFirst(buttons: number, { gravity }: FallRules, { speed, handling }: BoardContext, grounded: boolean): boolean {
  return !grounded && (buttons & Button.SoftDrop) !== 0 && (handling?.dropsFirst(gravity, speed) ?? false);
}

export interface LockLimits {
  groundedFrames: number;
  maxResets: number;
}

/** Progress towards locking, for rules that count grounded frames. */
export interface LockDelay {
  /** The piece has been on the ground since it last reached a new lowest row. */
  touched: boolean;
  frames: number;
  resets: number;
  lowestRow: number;
}

export function newLockDelay(lowestRow: number): LockDelay {
  return { touched: false, frames: 0, resets: 0, lowestRow };
}

/** What a piece did during a frame. */
interface FrameOnGround {
  /** Its lowest row now. */
  row: number;
  /** It was on the ground at the start of the frame or after its moves. */
  wasGrounded: boolean;
  /** It moved sideways or turned. */
  acted: boolean;
  /** It is on the ground now. */
  grounded: boolean;
}

/**
 * True means the piece locks. Counts grounded frames, but not the one the piece landed on or one that
 * reset the count. A piece that a kick lifts still pays for the frame, so kicks can't keep it up forever.
 */
function lockDelayOver(delay: LockDelay, { groundedFrames, maxResets }: LockLimits, frame: FrameOnGround): boolean {
  if (frame.row < delay.lowestRow) {
    Object.assign(delay, newLockDelay(frame.row));
  } else if (frame.acted && delay.touched && delay.resets < maxResets) {
    delay.resets++;
    delay.frames = 0;
  } else if (frame.wasGrounded) {
    delay.frames++;
  }
  delay.touched ||= frame.grounded;
  return frame.grounded && delay.frames >= groundedFrames;
}

/** The piece in play, as the shared part of its frame needs it. */
export interface MovingPiece {
  /** By this many columns and rows. False if it has no room there, and stays. */
  tryMove(columns: number, rows: number): boolean;
  canFall(): boolean;
  lowestRow(): number;
}

/** What has happened to the piece on this frame before `fallOrLock`. */
export interface Moves {
  /** It has had its fall already. */
  fellFirst: boolean;
  /** It moved sideways. */
  moved: boolean;
}

/** Moves the piece sideways, after its fall if that comes first. `dx` is for players without their own handling. */
export function moveInPlay(clock: FallClock, buttons: number, dx: number, rules: FallRules, context: BoardContext, piece: MovingPiece): Moves {
  const fellFirst = fallsFirst(buttons, rules, context, !piece.canFall());
  if (fellFirst) fall(clock, buttons, rules, context, () => piece.tryMove(0, -1));
  const moved = moveSideways(context.handling, dx, (columns) => piece.tryMove(columns, 0));
  if (moved) context.emit({ type: "pieceMoved" });
  return { fellFirst, moved };
}

/** The rest of the frame, after moves, turns and hard drops. True means the piece locks. */
export function fallOrLock(
  state: FallClock & { lockDelay: LockDelay },
  buttons: number,
  /** Without limits, a piece locks on the first step down that fails. */
  rules: FallRules & { lock: LockLimits | null },
  context: BoardContext,
  piece: MovingPiece,
  { fellFirst, startedGrounded, acted }: { fellFirst: boolean; startedGrounded: boolean; acted: boolean },
): boolean {
  const tryFall = () => piece.tryMove(0, -1);
  if (!rules.lock) return !fellFirst && !fall(state, buttons, rules, context, tryFall);
  const grounded = !piece.canFall();
  if (grounded) state.fallProgress = 0;
  else if (!fellFirst) fall(state, buttons, rules, context, tryFall);
  return lockDelayOver(state.lockDelay, rules.lock, {
    row: piece.lowestRow(),
    wasGrounded: startedGrounded || (grounded && !fellFirst),
    acted,
    grounded: !piece.canFall(),
  });
}

/** The part of the state of a board that settles after every piece, as Blob's and Capsule's do. */
interface SettlingBoard {
  settling: object | null;
  rest?: true;
}

interface PieceInPlay<State> {
  spawnBlocked(state: State): boolean;
  spawn(state: State): void;
  canFall(state: State): boolean;
}

/** Deals the next piece. False means that none came: a top-out, or the player is on another board. */
export function nextPiece<State extends SettlingBoard>(state: State, context: BoardContext, { spawnBlocked, spawn }: PieceInPlay<State>): boolean {
  if (context.left) {
    state.settling = null;
    state.rest = true;
    return false;
  }
  if (spawnBlocked(state)) {
    context.emit({ type: "toppedOut" });
    return false;
  }
  spawn(state);
  return true;
}

/**
 * Wakes a board at rest with its next piece, and puts one that was left to rest once a piece that nobody touched has
 * landed. True means that no piece is in play on this frame.
 */
export function isAtRest<State extends SettlingBoard>(state: State, context: BoardContext, piece: PieceInPlay<State>): boolean {
  if (state.rest) {
    delete state.rest;
    if (!nextPiece(state, context, piece)) return true;
  }
  if (!context.left || context.left.touched || piece.canFall(state)) return false;
  state.rest = true;
  return true;
}
