/** What a board can report. It knows nothing about opponents: attacks are at full strength and unrouted. */
export type BoardEvent =
  | { type: "pieceMoved" }
  | { type: "pieceRotated" }
  | { type: "pieceLocked" }
  | { type: "linesCleared"; lines: number }
  | { type: "attack"; units: number }
  | { type: "garbageLanded"; units: number }
  | { type: "toppedOut" };

export type MatchEvent = (BoardEvent & { seat: number }) | { type: "roundOver"; winners: number[] };
