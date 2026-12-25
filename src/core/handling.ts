import { Button } from "./buttons";
import type { BoardEvent } from "./events";
import { fields } from "./plainData";

/**
 * How a player's falling pieces answer the buttons (GDD 6.5). Times are in tenths of a frame, so that all of it is plain
 * integers. Seats without it, as those of CPUs, use the times of their game's rules.
 */
export interface Handling {
  /** Auto repeat rate: from one automatic move to the next. 0 goes to the wall at once. */
  arr: number;
  /** Delayed auto shift: from the press to the first automatic move. */
  das: number;
  /** DAS cut delay: how long automatic moves pause after a piece turns, and at the start of the one after a lock. */
  dcd: number;
  /** Soft drop factor: how many times faster than gravity. "instant" goes to the floor at once. */
  sdf: number | "instant";
  /** No hard drop for a moment after a piece has locked by itself. */
  guardHardDrop: boolean;
  /** Changing direction starts the DAS anew. */
  cancelDas: boolean;
  /** Where soft drop is faster than a row per frame, the piece falls before it moves. */
  preferSoftDrop: boolean;
}

export const DEFAULT_HANDLING: Handling = { arr: 20, das: 100, dcd: 0, sdf: 20, guardHardDrop: true, cancelDas: false, preferSoftDrop: true };

/** The least and the most of every number. */
export const HANDLING_LIMITS = { arr: [0, 50], das: [10, 200], dcd: [0, 200], sdf: [5, 40] } as const;

const CHECKS: { [K in keyof Handling]: (value: unknown) => boolean } = {
  arr: isWithin(HANDLING_LIMITS.arr),
  das: isWithin(HANDLING_LIMITS.das),
  dcd: isWithin(HANDLING_LIMITS.dcd),
  sdf: (value) => value === "instant" || isWithin(HANDLING_LIMITS.sdf)(value),
  guardHardDrop: isFlag,
  cancelDas: isFlag,
  preferSoftDrop: isFlag,
};
export const HANDLING_KEYS = Object.keys(CHECKS) as (keyof Handling)[];

function isWithin([least, most]: readonly [number, number]): (value: unknown) => boolean {
  return (value) => Number.isSafeInteger(value) && Number(value) >= least && Number(value) <= most;
}

function isFlag(value: unknown): boolean {
  return typeof value === "boolean";
}

/** Whether untrusted data is a valid value of this setting. */
export function isHandlingValue(key: keyof Handling, value: unknown): boolean {
  return CHECKS[key](value);
}

/** Whether untrusted data is a handling with every setting and nothing else. */
export function isHandling(raw: unknown): raw is Handling {
  const values = fields(raw);
  return Object.keys(values).length === HANDLING_KEYS.length && HANDLING_KEYS.every((key) => isHandlingValue(key, values[key]));
}

/** A frame in the unit of the times. */
const FRAME = 10;

/** How long hard drops do nothing after a piece has locked by itself. In frames. */
const GUARD_FRAMES = 6;

/** What a seat remembers between frames. In Swap it goes on from board to board. */
export interface HandlingState {
  /** Left and right as they were on the frame before. */
  held: number;
  /** -1, 0 or 1. */
  direction: number;
  /** Until the next automatic move. */
  wait: number;
  /** The DAS is over, so the piece moves by itself. */
  charged: boolean;
  /** A piece has locked, and the DAS cut delay waits for the next one to be in play. */
  cutsNext: boolean;
  /** Frames on which a hard drop still does nothing. */
  guard: number;
}

export const newHandlingState = (): HandlingState => ({ held: 0, direction: 0, wait: 0, charged: false, cutsNext: false, guard: 0 });

/** One frame of a seat with handling, as its board sees it. */
export class FrameHandling {
  /** The move that comes with a press, and those that come by themselves. */
  private readonly pressed: number;
  private automatic: number;
  /** A piece has locked by itself just before, so a hard drop was probably meant for that one. */
  readonly blocksHardDrop: boolean;
  private hardDropped = false;

  constructor(private readonly own: Handling, private readonly state: HandlingState, buttons: number) {
    const held = buttons & (Button.Left | Button.Right);
    const direction = directionOf(state.direction, held, held & ~state.held);
    const isNew = direction !== state.direction;
    const goesOn = state.direction !== 0 && !(isNew && own.cancelDas);
    this.pressed = isNew && direction !== 0 ? 1 : 0;
    Object.assign(state, { held, direction });
    this.blocksHardDrop = state.guard > 0;
    if (state.guard > 0) state.guard--;
    this.automatic = direction === 0 || !goesOn ? this.restart() : this.advance();
    // The press takes the place of a move that was about to come.
    if (this.pressed && state.charged) state.wait = Math.max(state.wait, own.arr);
  }

  /**
   * How many cells the piece in play should move, to the left if it is below 0. Without an end when it goes to the wall.
   * Boards ask on every frame with a piece in play and on no other, so the first time after a lock is the next piece's first frame.
   */
  takeMoves(): number {
    if (this.state.cutsNext) this.cut();
    this.state.cutsNext = false;
    return Math.max(this.pressed, this.automatic) * this.state.direction;
  }

  get softDropFactor(): Handling["sdf"] {
    return this.own.sdf;
  }

  /** Whether a soft drop comes before moving sideways, because it is preferred and faster than a row per frame. */
  dropsFirst(gravity: number, speed: number): boolean {
    const { sdf, preferSoftDrop } = this.own;
    return preferSoftDrop && (sdf === "instant" || sdf * speed > gravity * FRAME);
  }

  /** What happened to the piece in play, as the board tells it. */
  notice(event: BoardEvent["type"]): void {
    if (event === "hardDropped") this.hardDropped = true;
    if (event === "pieceRotated") this.cut();
    if (event === "pieceLocked") this.state.cutsNext = true;
    if (event === "pieceLocked" && !this.hardDropped && this.own.guardHardDrop) this.state.guard = GUARD_FRAMES;
  }

  /** Left and right are needed for something else on this frame. What is still held afterwards counts as a new press. */
  release(): void {
    this.state.direction = 0;
  }

  private cut(): void {
    const { state, own } = this;
    if (!state.charged || own.dcd === 0) return;
    state.wait = Math.max(state.wait, own.dcd);
    this.automatic = 0;
  }

  private restart(): number {
    Object.assign(this.state, { wait: this.own.das, charged: false });
    return 0;
  }

  private advance(): number {
    const { state, own } = this;
    state.wait -= FRAME;
    if (state.wait > 0) return 0;
    state.charged = true;
    if (own.arr === 0) {
      state.wait = 0;
      return Infinity;
    }
    let moves = 0;
    for (; state.wait <= 0; state.wait += own.arr) moves++;
    return moves;
  }
}

/** The direction pressed last wins. Releasing it hands over to the other. */
function directionOf(before: number, held: number, pressed: number): number {
  if (pressed & Button.Right) return 1;
  if (pressed & Button.Left) return -1;
  if (held === (Button.Left | Button.Right)) return before || 1;
  return held === 0 ? 0 : held === Button.Left ? -1 : 1;
}

/** Moves a piece sideways, as far as its player's handling says, or else by `cells`. False if it stayed where it was. */
export function moveSideways(handling: FrameHandling | null, cells: number, tryMove: (dx: number) => boolean): boolean {
  const wanted = handling ? handling.takeMoves() : cells;
  let moved = 0;
  while (moved < Math.abs(wanted) && tryMove(Math.sign(wanted))) moved++;
  return moved > 0;
}
