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

  /** The mask for the next frame. */
  next(): number {
    this.last = (this.held | this.tapped) & ~this.repressed;
    this.tapped = this.repressed;
    this.repressed = 0;
    return this.last;
  }
}
