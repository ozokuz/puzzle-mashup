import { Button } from "../../core/buttons";

/** Turns changes in what is held into one mask per frame, without losing taps shorter than a frame. */
export class HeldButtons {
  private held = 0;
  /** Pressed since the last frame. */
  private tapped = 0;
  /** Let go and pressed again since the last frame. The match sees them up for one frame, so the press counts. */
  private repressed = 0;
  private last = 0;

  set(held: number): void {
    const pressed = held & ~this.held;
    this.tapped |= pressed;
    this.repressed |= pressed & this.last;
    this.held = held;
  }

  /** The mask of the frame before. */
  get given(): number {
    return this.last;
  }

  /** The mask for the next frame. */
  next(): number {
    this.last = (this.held | this.tapped) & ~this.repressed;
    this.tapped = this.repressed;
    this.repressed = 0;
    return this.last;
  }
}

const SIDEWAYS = Button.Left | Button.Right;

/**
 * The same for a player with one or more boards. An input can mean something else in each game, so it takes one mask
 * for every board. Whatever was down before a swap does nothing after it until it is pressed again, except a
 * direction that means the same on both boards.
 */
export class SeatButtons {
  private readonly boards: HeldButtons[];
  private active = 0;
  /** On the active board, down since before the swap. */
  private quiet = 0;

  constructor(boards: number) {
    this.boards = Array.from({ length: boards }, () => new HeldButtons());
  }

  /** How many boards the seat has. */
  get count(): number {
    return this.boards.length;
  }

  /** One mask per board, in the seat's order. */
  set(held: readonly number[]): void {
    this.boards.forEach((board, i) => board.set(held[i] ?? 0));
  }

  /** The mask for the next frame, on which this board is active. */
  next(active: number): number {
    if (active !== this.active) {
      const [before, after] = [this.boards[this.active]!.given, this.boards[active]!.given];
      this.quiet = after & ~(before & SIDEWAYS);
      this.active = active;
    }
    const mask = this.boards.map((board) => board.next())[active]!;
    this.quiet &= mask;
    return mask & ~this.quiet;
  }
}
