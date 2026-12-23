/** Falling and locking, shared by the games whose pieces lock after some frames on the ground. */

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
export interface FrameOnGround {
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
export function lockDelayOver(delay: LockDelay, { groundedFrames, maxResets }: LockLimits, frame: FrameOnGround): boolean {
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
