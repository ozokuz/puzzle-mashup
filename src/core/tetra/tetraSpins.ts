import type { ClearDetails } from "../events";

/** Where a piece is: its rotation, and the bottom-left of its box. */
interface Pose {
  rotation: number;
  x: number;
  y: number;
}

/** Judges a piece that locks here right after a turn. Any but the T has to be stuck: `canMove` says whether it has room that far away. */
export function judgeSpin(
  letter: string,
  pose: Pose,
  lastKick: boolean,
  canMove: (dx: number, dy: number) => boolean,
  isSolid: (x: number, y: number) => boolean,
): ClearDetails["spin"] {
  if (letter === "T") return judgeTSpin(isSolid, pose, lastKick);
  return canMove(-1, 0) || canMove(1, 0) || canMove(0, 1) || canMove(0, -1) ? "none" : "other";
}

/**
 * Judges a T whose last move was a turn, in a box at x, y. The corners around its center count, clockwise
 * from the top left, and the two beside its point come first.
 */
function judgeTSpin(
  isSolid: (x: number, y: number) => boolean,
  { rotation, x, y }: Pose,
  lastKick: boolean,
): ClearDetails["spin"] {
  const corners = [isSolid(x, y + 2), isSolid(x + 2, y + 2), isSolid(x + 2, y), isSolid(x, y)];
  if (corners.filter(Boolean).length < 3) return "none";
  const bothFront = corners[rotation]! && corners[(rotation + 1) & 3]!;
  return bothFront || lastKick ? "tSpin" : "mini";
}
