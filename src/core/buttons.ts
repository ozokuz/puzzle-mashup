/**
 * One player's input for one frame is a bitmask of the buttons held. People, CPUs, the network and
 * tests all supply the same masks. Boards work out presses and repeats themselves.
 * Pause isn't here: pausing means not stepping the match.
 */
export const Button = {
  Left: 1 << 0,
  Right: 1 << 1,
  Up: 1 << 2,
  SoftDrop: 1 << 3, // also "down" for a cursor
  RotateCw: 1 << 4,
  RotateCcw: 1 << 5,
  Rotate180: 1 << 6,
  HardDrop: 1 << 7,
  Hold: 1 << 8,
  Swap: 1 << 9,
  Raise: 1 << 10,
  ChangeShifter: 1 << 11,
  FreezePiece: 1 << 12,
} as const;

export type ButtonName = keyof typeof Button;

export const ALL_BUTTONS = (1 << 13) - 1;
