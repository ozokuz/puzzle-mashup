/**
 * Standard SRS kicks as [dx, dy], y up. A turn tries them in order and takes the first that fits.
 * Keys are "from>to" rotations: 0 spawn, 1 clockwise, 2 half turn, 3 counterclockwise.
 */
type Kicks = readonly (readonly [number, number])[];
export type KickTable = Readonly<Record<string, Kicks>>;

/** SRS defines no half turns. These are the ones most used by current games. */
const JLSTZ: KickTable = {
  "0>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "1>0": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "1>2": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "2>1": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "2>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "3>2": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "3>0": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "0>3": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "0>2": [[0, 0], [0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]],
  "2>0": [[0, 0], [0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]],
  "1>3": [[0, 0], [1, 0], [1, 2], [1, 1], [0, 2], [0, 1]],
  "3>1": [[0, 0], [-1, 0], [-1, 2], [-1, 1], [0, 2], [0, 1]],
};

const I: KickTable = {
  "0>1": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "1>0": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "1>2": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  "2>1": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "2>3": [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  "3>2": [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  "3>0": [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  "0>3": [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  "0>2": [[0, 0], [0, 1]],
  "2>0": [[0, 0], [0, -1]],
  "1>3": [[0, 0], [1, 0]],
  "3>1": [[0, 0], [-1, 0]],
};

const NONE: Kicks = [[0, 0]];

/** The O looks the same in every rotation and never needs a kick. */
export function kicksFor(letter: string, from: number, to: number): Kicks {
  if (letter === "O") return NONE;
  return (letter === "I" ? I : JLSTZ)[`${from}>${to}`] ?? NONE;
}

const LAST_QUARTER_KICK = 4;

/** Whether this is the kick that always makes a full T-spin: the last one of a quarter turn. */
export function isLastKick(quarters: number, kick: number): boolean {
  return quarters !== 2 && kick === LAST_QUARTER_KICK;
}
