import type { BoardGame, RulePreset } from "./gameModes";

/** A tile at a position. x counts from the left, y from the bottom row. */
export interface PlacedTile {
  x: number;
  y: number;
  tile: number;
}

/** The pieces that Fusion deals besides those of its bag (GDD 4.3). */
export type HelperKind = "filler" | "shifter";

export interface PiecePreview {
  width: number;
  height: number;
  cells: PlacedTile[];
  /** Left out for an ordinary piece. */
  helper?: HelperKind;
  /** Only for a shifter: its other shapes, the one after the next change first. */
  becomes?: PiecePreview[];
}

export interface Streak {
  kind: "combo" | "backToBack" | "chain";
  length: number;
}

/** Waiting garbage as it will arrive. */
export interface IncomingGarbage {
  units: number;
  /** Otherwise it lands at the next chance. */
  onTheWay: boolean;
  shape: PiecePreview;
}

/**
 * Everything a person can see of one board, in the same form for every game. The renderer and CPUs
 * read this and nothing else, so nothing hidden (random state, unseen pieces) may be added here.
 */
export interface BoardView {
  gameMode: BoardGame;
  /** Null in Fusion, which has one ruleset of its own. */
  rulePreset: RulePreset | null;
  width: number;
  /** All rows, hidden ones included. Rows from visibleHeight up are hidden rows. */
  height: number;
  visibleHeight: number;
  /** Locked tiles, bottom row first. */
  cells: Uint8Array;
  /** The piece in play. Empty while the board settles or clears. Blob lists the pivot first. */
  falling: PlacedTile[];
  /** What `helper` is for the next pieces, for the piece in play. */
  fallingHelper?: HelperKind;
  /** And what `becomes` is for them. */
  fallingBecomes?: PiecePreview[];
  ghost: PlacedTile[];
  /** Locked tiles about to clear. */
  clearing: PlacedTile[];
  next: PiecePreview[];
  /** Null when the rules have no hold. Not available means it was used for this piece. */
  hold: { piece: PiecePreview | null; available: boolean } | null;
  /** The cells a cursor covers, for games without a falling piece, and in Fusion while swapping. */
  cursor?: { x: number; y: number; width: number };
  /**
   * Only in Fusion, while a Tetra piece passes through loose ones: the piece, which is among the cells
   * too, and what it has crushed so far that will come back from the top. There, y counts up from the
   * one that lands first in its column.
   */
  sinking?: { piece: PlacedTile[]; crushed: PlacedTile[] };
  /** Fusion's shared chain from its first link on, with the frames left to extend it, of how many. */
  sharedChain?: { length: number; left: number; full: number };
  /** With Panel in Fusion: the frames left for swapping, of how many. */
  swapMeter?: { left: number; full: number };
  /**
   * For a stack that rises by itself: how far it is above its place, in sixteenths of a row, and the
   * row coming in below. That row is left out while none of it shows.
   */
  rising?: { sixteenths: number; row: number[] };
  /** Active streaks only, counting every clear in them. */
  streaks: Streak[];
  /** Units accepted but not landed. */
  waitingGarbage: number;
  /** Only in Swap: garbage waits that comes to less than a unit on this board, so `waitingGarbage` is 0. For the screen alone. No CPU goes by it. */
  waitingFraction?: true;
  /** The same garbage in the shapes it will land in, soonest first. Too little for any shape is left out. */
  incoming: IncomingGarbage[];
  alive: boolean;
  /** Only in Swap. Everything above is about the active board. */
  swap?: SwapView;
}

export interface SwapView {
  /** The active board's place in the order the player chose, from 0. */
  active: number;
  /** Frames to play until everyone swaps. 0 when the next frame begins with it. */
  framesLeft: number;
  /** Frames from one swap to the next. */
  interval: number;
  /** The player's other boards. The first comes next. They show no garbage, because it waits for the active board. Empty if they were left out. */
  others: BoardView[];
  /** The swap combo and the frames left to go on with it. Null without one. */
  combo: { bonusPercent: number; framesLeft: number } | null;
}
