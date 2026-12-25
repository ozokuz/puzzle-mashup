/**
 * What one seat pressed in a round, as text: a mask and how many frames it was held, over and over. Buttons rarely
 * change from one frame to the next, so this is short. Each number is written in digits of 5 bits, the lowest first,
 * and every digit but the last has the sixth bit set.
 */
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
const VALUES = new Map([...DIGITS].map((digit, value) => [digit, value]));
const MORE = 32;
/** Enough for any number of frames, and exact in 32 bits. */
const MOST_DIGITS = 6;

function write(value: number): string {
  let text = "";
  for (; value >= MORE; value >>>= 5) text += DIGITS[(value & (MORE - 1)) | MORE];
  return text + DIGITS[value];
}

/** Writes runs, one frame at a time. */
export class RunWriter {
  private readonly masks: number[] = [];
  private readonly lengths: number[] = [];

  add(mask: number): void {
    const last = this.masks.length - 1;
    if (this.masks[last] === mask) this.lengths[last]!++;
    else {
      this.masks.push(mask);
      this.lengths.push(1);
    }
  }

  /** Only the first `frames`. */
  text(frames = Infinity): string {
    let text = "";
    let left = frames;
    for (let i = 0; i < this.masks.length && left > 0; i++) {
      const length = Math.min(left, this.lengths[i]!);
      text += write(this.masks[i]!) + write(length);
      left -= length;
    }
    return text;
  }
}

/** Runs to look up. They take little more memory than their text, however long the round was. */
export interface Runs {
  frames: number;
  /** The mask on a frame. Nothing is held after the last run. */
  at(frame: number): number;
}

/** Null for anything that `RunWriter` can't have written. */
export function readRuns(text: string): Runs | null {
  const numbers: number[] = [];
  let value = 0;
  let digits = 0;
  for (const letter of text) {
    const digit = VALUES.get(letter);
    if (digit === undefined || digits === MOST_DIGITS) return null;
    value += (digit & (MORE - 1)) * 2 ** (5 * digits++);
    if (digit >= MORE) continue;
    numbers.push(value);
    value = digits = 0;
  }
  if (digits > 0 || numbers.length % 2 !== 0) return null;
  const masks: number[] = [];
  /** The frame after each run. */
  const ends: number[] = [];
  let frames = 0;
  for (let i = 0; i < numbers.length; i += 2) {
    if (numbers[i + 1] === 0) return null;
    masks.push(numbers[i]!);
    ends.push((frames += numbers[i + 1]!));
  }
  /** Nearly always the same run as last time, or the next. */
  let run = 0;
  const at = (frame: number): number => {
    if (frame >= frames) return 0;
    if (frame >= ends[run]!) run++;
    if (frame >= ends[run]! || frame < (ends[run - 1] ?? 0)) {
      let [low, high] = [0, ends.length - 1];
      while (low < high) {
        const middle = (low + high) >> 1;
        if (frame < ends[middle]!) high = middle;
        else low = middle + 1;
      }
      run = low;
    }
    return masks[run]!;
  };
  return { frames, at };
}
