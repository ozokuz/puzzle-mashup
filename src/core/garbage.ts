import type { GameMode } from "./gameModes";
import { nextUint32, type RandomStream } from "./random";

export const UNITS_PER_ROW = 6;

/** Garbage for one seat, stamped with the round frame it takes effect on. */
export interface GarbageDelivery {
  seat: number;
  units: number;
  frame: number;
}

/** One attack in a player's waiting garbage. */
export interface WaitingGarbage {
  units: number;
  /** Drawn from the garbage stream on arrival. The board turns it into a hole or columns. */
  roll: number;
}

/** GDD 3.3, "Most at once", in units. A game mode is added here when it is built. */
export const LANDING_LIMIT: Partial<Record<GameMode, number>> = {
  tetra: 8 * UNITS_PER_ROW,
  blob: 24,
};

export function acceptGarbage(waiting: WaitingGarbage[], units: number, stream: RandomStream): void {
  waiting.push({ units, roll: nextUint32(stream) });
}

/**
 * Takes what may land now, oldest first, in whole pieces of `pieceUnits`. An attack's leftover
 * joins the next attack, or waits for one.
 */
export function takeGarbage(waiting: WaitingGarbage[], pieceUnits: number, limit: number): WaitingGarbage[] {
  const landing: WaitingGarbage[] = [];
  let room = limit;
  while (waiting.length > 0 && room >= pieceUnits) {
    const oldest = waiting[0]!;
    const units = Math.min(oldest.units - (oldest.units % pieceUnits), room - (room % pieceUnits));
    if (units > 0) {
      landing.push({ units, roll: oldest.roll });
      oldest.units -= units;
      room -= units;
    }
    if (oldest.units >= pieceUnits) break;
    if (oldest.units === 0) waiting.shift();
    else if (waiting.length > 1) {
      waiting[1]!.units += oldest.units;
      waiting.shift();
    } else break;
  }
  return landing;
}
