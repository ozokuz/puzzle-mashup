import type { PlacedTile } from "./boardView";
import type { FallenTile } from "./falls";
import type { GameMode } from "./gameModes";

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

/** One link of a Blob chain. */
export interface PopDetails {
  /** The link's place in the chain, from 1. */
  chain: number;
  blobs: number;
  /** Garbage that disappeared beside the pop. */
  garbage: number;
  points: number;
  /** The board is empty now, under rules that reward it. */
  allClear: boolean;
}

/** One link of a Capsule move. */
export interface CapsuleClearDetails {
  /** The link's place in the cascade, from 1. */
  chain: number;
  lines: number;
  /** Lines of the whole move so far, this link included. */
  totalLines: number;
  viruses: number;
  /** Halves and viruses that this link removed. */
  tiles: number;
  /** The last virus is gone. */
  emptied: boolean;
}

/** Panels that clear together. */
export interface PanelClearDetails {
  panels: number;
  /** The clear's place in the chain, from 1. Also 1 for a clear that has nothing to do with the chain. */
  chain: number;
  /** Garbage blocks that turn a row into panels. */
  blocks: number;
  /** Units of garbage in those rows. */
  garbage: number;
}

/** One link of a Fusion chain: everything that clears together, whichever games' rules it follows. */
export interface FusionClearDetails {
  /** The link's place in the shared chain, from 1. */
  chain: number;
  /** The games whose clear rules matched. */
  games: GameMode[];
  /** Full lines, with Tetra. */
  lines: number;
  /** Tetra blocks and loose pieces that this link removed, without garbage. */
  tiles: number;
  /** Garbage that disappeared beside the clear. */
  garbage: number;
  /** Viruses among the tiles. */
  viruses: number;
}

/** What a board can report. It knows nothing about opponents: attacks are at full strength and unrouted. */
export type BoardEvent =
  | { type: "pieceMoved" }
  | { type: "pieceRotated" }
  /** A shifter shows its next shape. */
  | { type: "pieceShifted" }
  | { type: "pieceHeld" }
  /**
   * `rows` is how far the piece fell. The same for a soft drop, which comes once for each frame on which it fell. `cells`
   * is where a hard drop ends, in Fusion after sinking. Halves that go on falling by themselves do so from there.
   */
  | { type: "hardDropped"; rows: number; cells: PlacedTile[] }
  | { type: "softDropped"; rows: number }
  | { type: "pieceLocked" }
  /** `garbageLines` says how many of the lines were garbage rows. */
  | ({ type: "linesCleared"; garbageLines: number } & ClearDetails)
  | ({ type: "blobsPopped" } & PopDetails)
  | ({ type: "capsulesCleared" } & CapsuleClearDetails)
  /** A row with this many viruses came in at the bottom of a Capsule or Fusion board. `garbage` marks a garbage row, not a raise. */
  | { type: "virusesRaised"; viruses: number; garbage?: true }
  /**
   * Two cells traded places. Counts as Panel's placement for opener protection. x and y are the left one's, and `tiles`
   * what is in both now, before anything falls.
   */
  | { type: "panelsSwapped"; x: number; y: number; tiles: [left: number, right: number] }
  /** These have fallen and lie still now. Only in Panel. */
  | { type: "panelsLanded"; cells: PlacedTile[] }
  /**
   * What is loose has come to rest, which the rules do at once. Only in Blob, Capsule and Fusion. `frames` is how long the board
   * now waits before it does anything else, or 0 if it doesn't or if a Tetra piece
   * sinks on first. `clears` says whether something clears then. `gone` has just cleared.
   */
  | { type: "tilesSettled"; frames: number; clears: boolean; fell: FallenTile[]; gone: PlacedTile[] }
  /** Rows came in at the bottom, and everything on the board moved up. */
  | { type: "stackMovedUp"; rows: number }
  /** A sinking Tetra piece in Fusion moved into these cells, garbage among them. */
  | { type: "piecesCrushed"; cells: PlacedTile[] }
  /** What it crushed came back in from the top and lies here now. */
  | { type: "piecesReturned"; cells: PlacedTile[] }
  | ({ type: "fusionCleared" } & FusionClearDetails)
  | ({ type: "panelsCleared"; cells: PlacedTile[] } & PanelClearDetails)
  /**
   * `sameGame` is what an opponent playing the same game gets instead, where that differs. Its parts
   * arrive as separate pieces of garbage.
   */
  | { type: "attack"; units: number; sameGame?: number[] }
  | { type: "garbageLanded"; units: number }
  | { type: "toppedOut" };

/** What happens to one player, the garbage around their board included. */
export type SeatEvent = (BoardEvent | { type: "garbageCancelled"; units: number } | { type: "swapped" }) & {
  /** Only in Swap: which of the player's boards it happened on. For a swap, the board that is active now. */
  board?: number;
};

export type MatchEvent =
  | (SeatEvent & { seat: number })
  /** Garbage set off for another seat, scaled and after same-frame cancelling. */
  | { type: "garbageSent"; seat: number; to: number; units: number }
  /** `finish` is everyone who played, best first and in groups that share a position. */
  | { type: "roundOver"; winners: number[]; finish: number[][] };
