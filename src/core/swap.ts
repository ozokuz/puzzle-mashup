import type { BoardSetup } from "./board";
import { Button } from "./buttons";
import { FRAMES_PER_SECOND } from "./longRounds";
import type { MatchSetup, SeatSetup } from "./match";
import type { SidewaysRepeat } from "./repeat";

/** GDD 4.2: seconds between swaps. */
export const SWAP_SECONDS = { least: 10, most: 120, normal: 30 } as const;
export const SWAP_WARNING_FRAMES = 3 * FRAMES_PER_SECOND;
export const SWAP_BOARDS = { least: 2, most: 4 } as const;

/** A board of a Swap seat that isn't the active one. */
export interface LeftBoard {
  state: unknown;
  /** The player moved, turned or dropped the piece in play. */
  touched: boolean;
  /** It still finishes what it was doing. A board that is at rest, or hasn't been played yet, stands still. */
  busy: boolean;
}

/** What a seat keeps in Swap besides its active board. */
export interface SwapState {
  /** Which of the seat's boards is active. `SeatState.board` is that one's state. */
  active: number;
  /** One place per board, in the order chosen. The active board's place is null. */
  left: (LeftBoard | null)[];
  /** The player moved, turned or dropped the piece in play on the active board. */
  touched: boolean;
  /** Buttons held since before a swap. They do nothing until they are released. */
  ignored: number;
}

/** All boards of a seat, in the order they take turns. */
export function boardsOf({ board, otherBoards = [] }: SeatSetup): BoardSetup[] {
  return [board, ...otherBoards];
}

/**
 * Which of `boards` boards is active on a round frame. Everyone swaps at the start of a frame, so what happened on
 * the frame before it is already decided. Pauses and countdowns aren't round frames.
 */
export function activeBoard(swapFrames: number | undefined, boards: number, frame: number): number {
  return swapFrames === undefined ? 0 : Math.floor(frame / swapFrames) % boards;
}

/** The board of a seat that garbage goes to. */
export function activeSetup({ swapFrames, seats }: MatchSetup, seat: number, frame: number): BoardSetup {
  const boards = boardsOf(seats[seat]!);
  return boards[activeBoard(swapFrames, boards.length, frame)]!;
}

/** Throws unless the seats and the interval are what the match type needs. */
export function checkBoards({ matchType, swapFrames, seats }: MatchSetup): void {
  if (matchType !== "swap") {
    if (swapFrames !== undefined || seats.some((seat) => seat.otherBoards)) throw new Error("Only Swap has several boards for a player");
    return;
  }
  if (!Number.isSafeInteger(swapFrames) || swapFrames! < 1) throw new Error(`Bad swap interval: ${swapFrames}`);
  for (const seat of seats) {
    const games = boardsOf(seat).map((board) => board.gameMode);
    if (games.length < SWAP_BOARDS.least || games.length > SWAP_BOARDS.most) throw new Error(`A Swap player has 2 to 4 boards, not ${games.length}`);
    if (new Set(games).size < games.length || games.includes("fusion")) throw new Error(`Not games for Swap: ${games.join(", ")}`);
  }
}

const SIDEWAYS = Button.Left | Button.Right;

/** Every board keeps these, so that a direction still held goes on from one board to the next. */
interface HeldInput {
  heldBefore: number;
  sideways: SidewaysRepeat;
}

/** Makes another board the active one, and returns its state. The board that was active is left. */
export function swapTo(swap: SwapState, next: number, board: unknown): unknown {
  const { state, touched } = swap.left[next]!;
  swap.left[swap.active] = { state: board, touched: swap.touched, busy: true };
  swap.left[next] = null;
  const before = board as HeldInput;
  swap.ignored = (swap.ignored | before.heldBefore) & ~SIDEWAYS;
  Object.assign(state as HeldInput, { heldBefore: before.heldBefore & SIDEWAYS, sideways: { ...before.sideways } });
  Object.assign(swap, { active: next, touched });
  return state;
}
