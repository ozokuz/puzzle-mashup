/**
 * What a seat did on frames in a row, as few numbers: `buttons, frames` pairs, because buttons rarely change from
 * one frame to the next. A negative number before a pair says how many of the host's deliveries were let in at the
 * start of the pair's first frame.
 */
export class InputWriter {
  private code: number[] = [];

  add(buttons: number, garbage: number): void {
    const { code } = this;
    if (garbage > 0) code.push(-garbage, buttons, 1);
    else if (code.at(-2) === buttons) code[code.length - 1]!++;
    else code.push(buttons, 1);
  }

  /** Everything since the last call. */
  take(): number[] {
    const { code } = this;
    this.code = [];
    return code;
  }
}

export interface InputFrame {
  buttons: number;
  /** How many deliveries were let in. */
  garbage: number;
}

/** Null for anything `InputWriter` can't have written, and for more frames than `most`. */
export function readInputs(code: readonly number[], most: number): InputFrame[] | null {
  const frames: InputFrame[] = [];
  for (let i = 0; i < code.length; i += 2) {
    const garbage = code[i]! < 0 ? -code[i++]! : 0;
    const [buttons, count] = [code[i], code[i + 1]];
    if (buttons === undefined || count === undefined || buttons < 0 || count < 1 || frames.length + count > most) return null;
    for (let n = 0; n < count; n++) frames.push({ buttons, garbage: n === 0 ? garbage : 0 });
  }
  return frames;
}
