import type { SeatEvent } from "./events";
import { UNITS_PER_ROW } from "./garbage";
import type { BoardGame } from "./gameModes";
import { FRAMES_PER_SECOND } from "./longRounds";

/**
 * What a player has done in the round so far, in whole numbers. It is part of the seat's state, so saving, repairing and
 * replaying a board carry it along, and no frame counts twice. Nothing in the game depends on it.
 */
export interface RoundTally {
  /** Frames played on boards with falling pieces, and on Panel's. Only in Swap can both be above 0. */
  pieceFrames: number;
  swapFrames: number;
  /** Pieces locked, and swaps in Panel. */
  pieces: number;
  swaps: number;
  /** Units of garbage set off for others. Whoever plays the referee's part adds them, because the seat can't know them. */
  sent: number;
  /** Units of garbage that the player got rid of: cancelled while waiting, or cleared away on the board. */
  removed: number;
  score: number;
}

/** What the HUD shows of it. */
export interface RoundStats {
  /** Per second, on the active board. */
  pace: number;
  paceOf: "pieces" | "swaps";
  score: number;
  /** Rows sent per minute. */
  apm: number;
  /** Rows sent and removed per 100 pieces. */
  vs: number;
}

export const newTally = (): RoundTally => ({ pieceFrames: 0, swapFrames: 0, pieces: 0, swaps: 0, sent: 0, removed: 0, score: 0 });

const paceOf = (game: BoardGame) => (game === "panel" ? "swaps" : "pieces");

/** Counts a frame on the board that is active. */
export function countFrame(tally: RoundTally, game: BoardGame): void {
  if (paceOf(game) === "swaps") tally.swapFrames++;
  else tally.pieceFrames++;
}

/** `game` is that of the board on which it happened. */
export function countEvent(tally: RoundTally, game: BoardGame, event: SeatEvent): void {
  if (event.type === "pieceLocked") tally.pieces++;
  // In Fusion, swaps come on top of the pieces.
  if (event.type === "panelsSwapped" && game === "panel") tally.swaps++;
  tally.removed += removedUnits(event);
  tally.score += pointsFor(event);
}

function removedUnits(event: SeatEvent): number {
  switch (event.type) {
    case "garbageCancelled":
      return event.units;
    case "linesCleared":
      return event.garbageLines * UNITS_PER_ROW;
    case "blobsPopped":
    case "fusionCleared":
    case "panelsCleared":
      return event.garbage;
    default:
      return 0;
  }
}

/** GDD 7, "Score". By the number of lines. */
const LINE_POINTS = [0, 100, 300, 500, 800];
const T_SPIN_POINTS = [0, 800, 1200, 1600];
const COMBO_POINTS = 50;
/** Also for Blob's all clear and Capsule's last virus. */
const EMPTY_BOARD_POINTS = 2000;
const VIRUS_POINTS = 100;
const TILE_POINTS = 10;
/** For each panel after the third. */
const EXTRA_PANEL_POINTS = 20;
const DROP_POINTS = { soft: 1, hard: 2 } as const;

const linePoints = (lines: number) => LINE_POINTS[Math.min(lines, 4)]!;

function pointsFor(event: SeatEvent): number {
  switch (event.type) {
    case "softDropped":
      return event.rows * DROP_POINTS.soft;
    case "hardDropped":
      return event.rows * DROP_POINTS.hard;
    case "linesCleared": {
      const { lines, spin, combo, backToBack, perfectClear } = event;
      const plain = spin === "tSpin" ? T_SPIN_POINTS[lines]! : linePoints(lines) * (spin === "none" ? 1 : 2);
      // Every number in the tables is even, so half as much again is whole.
      const clear = backToBack >= 2 ? (plain * 3) / 2 : plain;
      return clear + COMBO_POINTS * Math.max(0, combo - 1) + (perfectClear ? EMPTY_BOARD_POINTS : 0);
    }
    case "blobsPopped":
      return event.points + (event.allClear ? EMPTY_BOARD_POINTS : 0);
    case "capsulesCleared":
      return (linePoints(event.lines) + VIRUS_POINTS * event.viruses) * event.chain + (event.emptied ? EMPTY_BOARD_POINTS : 0);
    case "panelsCleared":
      return (TILE_POINTS * event.panels + EXTRA_PANEL_POINTS * (event.panels - 3)) * event.chain;
    case "fusionCleared":
      return (TILE_POINTS * event.tiles + linePoints(event.lines) + VIRUS_POINTS * event.viruses) * event.chain;
    default:
      return 0;
  }
}

/** `game` is that of the active board. */
export function statsOf(tally: RoundTally, game: BoardGame): RoundStats {
  const { pieceFrames, swapFrames, pieces, swaps, sent, removed, score } = tally;
  const per = (count: number, frames: number, seconds: number) => (frames === 0 ? 0 : (count * seconds * FRAMES_PER_SECOND) / frames);
  const placements = pieces + swaps;
  const unit = paceOf(game);
  return {
    pace: unit === "swaps" ? per(swaps, swapFrames, 1) : per(pieces, pieceFrames, 1),
    paceOf: unit,
    score,
    apm: per(sent / UNITS_PER_ROW, pieceFrames + swapFrames, 60),
    vs: placements === 0 ? 0 : ((sent + removed) * 100) / UNITS_PER_ROW / placements,
  };
}
