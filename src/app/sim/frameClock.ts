import { FRAMES_PER_SECOND } from "../../core/match";

const FRAME_MS = 1000 / FRAMES_PER_SECOND;
/** After a stall longer than this, play continues from now instead of racing to catch up. */
const MAX_CATCH_UP_FRAMES = 6;

/** Runs `onDue` with the number of frames that are due, 60 per second. */
export class FrameClock {
  private nextFrameAt = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly onDue: (frames: number) => void) {}

  /** The first frame is due at once. */
  start(): void {
    this.stop();
    this.nextFrameAt = performance.now();
    this.run();
  }

  stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private run(): void {
    const now = performance.now();
    if (now - this.nextFrameAt > MAX_CATCH_UP_FRAMES * FRAME_MS) this.nextFrameAt = now;
    let due = 0;
    for (; this.nextFrameAt <= now; this.nextFrameAt += FRAME_MS) due++;
    // Set first, so that onDue can stop the clock.
    this.timer = setTimeout(() => this.run(), this.nextFrameAt - performance.now());
    if (due > 0) this.onDue(due);
  }
}
