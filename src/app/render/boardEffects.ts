import type { PlacedTile } from "../../core/boardView";
import type { MatchEvent } from "../../core/events";

/** A tile that was crushed, still shown where that happened. */
export interface CrushedTile extends PlacedTile {
  /** 0 at first, 1 when it is gone. */
  progress: number;
}

/** A crushed tile that is back on the board. */
export interface ReturnedTile extends PlacedTile {
  /** How many came back below it in its column at the same time. */
  order: number;
  /** 0 at the top of the board, 1 once it has arrived. */
  fallen: number;
  /** Marks where it landed: 1 at first, fading to 0. */
  mark: number;
}

/** What one board shows for a moment besides its view. */
export interface BoardEffects {
  crushed: readonly CrushedTile[];
  returned: readonly ReturnedTile[];
}

const CRUSH_FRAMES = 20;
/** Shorter than the board's pause before it clears anything, so that everything has arrived by then. */
const FALL_FRAMES = 14;
const MARK_FRAMES = 30;
const NONE: BoardEffects = { crushed: [], returned: [] };

/** Turns events into short animations. They only follow what the rules have already done. Ages in match frames, so pausing holds them. */
export class EffectTimeline {
  private crushed: { seat: number; frame: number; cells: PlacedTile[] }[] = [];
  private returned: { seat: number; frame: number; cells: PlacedTile[] }[] = [];

  add(events: readonly MatchEvent[], frame: number): void {
    this.crushed = this.crushed.filter((own) => frame - own.frame < CRUSH_FRAMES);
    this.returned = this.returned.filter((own) => frame - own.frame < FALL_FRAMES + MARK_FRAMES);
    for (const event of events) {
      if (event.type === "piecesCrushed") this.crushed.push({ seat: event.seat, frame, cells: event.cells });
      if (event.type === "piecesReturned") this.returned.push({ seat: event.seat, frame, cells: event.cells });
    }
  }

  at(frame: number, seats: number): BoardEffects[] {
    return Array.from({ length: seats }, (_, seat) => {
      const own = <T extends { seat: number }>(all: T[]) => all.filter((one) => one.seat === seat);
      const crushed = own(this.crushed).flatMap(({ cells, frame: from }) => cells.map((cell) => ({ ...cell, progress: Math.min(1, (frame - from) / CRUSH_FRAMES) })));
      const returned = own(this.returned).flatMap(({ cells, frame: from }) => {
        const age = frame - from;
        return cells.map((cell) => ({
          ...cell,
          order: cells.filter(({ x, y }) => x === cell.x && y < cell.y).length,
          fallen: Math.min(1, age / FALL_FRAMES),
          mark: Math.min(1, Math.max(0, 1 - (age - FALL_FRAMES) / MARK_FRAMES)),
        }));
      });
      return crushed.length + returned.length > 0 ? { crushed, returned } : NONE;
    });
  }
}
