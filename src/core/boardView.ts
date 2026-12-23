import type { GameMode, RulePreset } from "./gameModes";

/** A tile at a position. x counts from the left, y from the bottom row. */
export interface PlacedTile {
  x: number;
  y: number;
  tile: number;
}

export interface PiecePreview {
  width: number;
  height: number;
  cells: PlacedTile[];
}

/**
 * Everything a person can see of one board, in the same form for every game. The renderer and CPUs
 * read this and nothing else, so nothing hidden (random state, unseen pieces) may be added here.
 */
export interface BoardView {
  gameMode: GameMode;
  rulePreset: RulePreset;
  width: number;
  /** All rows, hidden ones included. Rows from visibleHeight up are hidden rows. */
  height: number;
  visibleHeight: number;
  /** Locked tiles, bottom row first. */
  cells: Uint8Array;
  falling: PlacedTile[];
  ghost: PlacedTile[];
  next: PiecePreview[];
  hold: PiecePreview | null;
  /** Units accepted but not landed. */
  waitingGarbage: number;
  alive: boolean;
}
