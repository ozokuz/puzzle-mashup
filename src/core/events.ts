/** What made a line clear special. Classic rules only ever fill in `lines`. */
export interface ClearDetails {
  lines: number;
  /** "other" is a spin with a piece that isn't a T. */
  spin: "none" | "tSpin" | "mini" | "other";
  /** Consecutive clearing placements, this one included. */
  combo: number;
  /** Consecutive quads and spins, this one included. */
  backToBack: number;
  perfectClear: boolean;
}

/** What a board can report. It knows nothing about opponents: attacks are at full strength and unrouted. */
export type BoardEvent =
  | { type: "pieceMoved" }
  | { type: "pieceRotated" }
  | { type: "pieceHeld" }
  | { type: "hardDropped" }
  | { type: "pieceLocked" }
  | ({ type: "linesCleared" } & ClearDetails)
  | { type: "attack"; units: number }
  | { type: "garbageLanded"; units: number }
  | { type: "toppedOut" };

export type MatchEvent = (BoardEvent & { seat: number }) | { type: "roundOver"; winners: number[] };
