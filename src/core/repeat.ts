import { Button } from "./buttons";

/** Sideways auto-repeat: which way is held and how many frames until the next move. */
export interface SidewaysRepeat {
  direction: number;
  wait: number;
}

/** Advances one frame and returns -1, 0 or 1. The direction pressed last wins; releasing it hands over to the other. */
export function stepSideways(
  repeat: SidewaysRepeat,
  held: number,
  pressed: number,
  delay: number,
  interval: number,
): number {
  let direction = repeat.direction;
  if (pressed & Button.Left) direction = -1;
  if (pressed & Button.Right) direction = 1;
  const left = (held & Button.Left) !== 0;
  const right = (held & Button.Right) !== 0;
  if (direction <= 0 && !left) direction = right ? 1 : 0;
  else if (direction === 1 && !right) direction = left ? -1 : 0;

  const newPress = (pressed & (Button.Left | Button.Right)) !== 0;
  if (direction !== repeat.direction || (newPress && direction !== 0)) {
    repeat.direction = direction;
    repeat.wait = delay;
    return direction;
  }
  if (direction === 0) return 0;
  repeat.wait--;
  if (repeat.wait > 0) return 0;
  repeat.wait = interval;
  return direction;
}
