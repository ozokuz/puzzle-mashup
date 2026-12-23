import { nextUint32, type RandomStream } from "./random";
import type { GarbageGame } from "./tuning";

export const UNITS_PER_ROW = 6;

/** Garbage for one seat, stamped with the round frame it takes effect on. */
export interface GarbageDelivery {
  seat: number;
  units: number;
  /** The seat sees it, and can cancel it, from this frame. */
  frame: number;
  /** It can land from this frame. The same as `frame` when left out. */
  readyFrame?: number;
}

/** One attack in a player's waiting garbage. */
export interface WaitingGarbage {
  units: number;
  /** Drawn from the garbage stream on arrival. The board turns it into a hole or columns. */
  roll: number;
  /** Until this frame it is on the way. After that it is about to land. */
  readyFrame: number;
}

/**
 * GDD 3.1, "What arrives": pieces of `whole` units, plus a smaller piece for a rest of at least
 * `smallest`. A rest below that waits.
 */
export interface GarbageShape {
  whole: number;
  smallest: number;
}

export const GARBAGE_SHAPES: Record<GarbageGame, GarbageShape> = {
  tetra: { whole: UNITS_PER_ROW, smallest: UNITS_PER_ROW },
  blob: { whole: 1, smallest: 1 },
  capsule: { whole: 1, smallest: 1 },
  panel: { whole: UNITS_PER_ROW, smallest: 3 },
  fusion: { whole: 1, smallest: 1 },
};

function landable(units: number, { whole, smallest }: GarbageShape): number {
  const rest = units % whole;
  return rest >= smallest ? units : units - rest;
}

export function acceptGarbage(waiting: WaitingGarbage[], units: number, readyFrame: number, stream: RandomStream): void {
  waiting.push({ units, roll: nextUint32(stream), readyFrame });
}

export function totalUnits(waiting: readonly { units: number }[]): number {
  return waiting.reduce((sum, w) => sum + w.units, 0);
}

function dropSpent(waiting: WaitingGarbage[]): void {
  for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i]!.units === 0) waiting.splice(i, 1);
}

/**
 * Takes what may land on this frame, oldest first, in the receiver's shapes. An attack's rest joins
 * the next attack, or waits for one.
 */
export function takeGarbage(waiting: WaitingGarbage[], shape: GarbageShape, limit: number, frame: number): WaitingGarbage[] {
  const landing: WaitingGarbage[] = [];
  const ready = waiting.filter((w) => w.readyFrame <= frame);
  let room = limit;
  for (const [i, attack] of ready.entries()) {
    const units = landable(Math.min(attack.units, room), shape);
    if (units > 0) {
      landing.push({ ...attack, units });
      attack.units -= units;
      room -= units;
    }
    const next = ready[i + 1];
    if (!next || room < shape.smallest || landable(attack.units, shape) > 0) break;
    next.units += attack.units;
    attack.units = 0;
  }
  dropSpent(waiting);
  return landing;
}

/** Takes exactly this many units, however much may land at once, or nothing if fewer are ready. */
export function takeExactly(waiting: WaitingGarbage[], shape: GarbageShape, units: number, frame: number): WaitingGarbage[] {
  const ready = totalUnits(waiting.filter((w) => w.readyFrame <= frame));
  return ready >= units ? takeGarbage(waiting, shape, units, frame) : [];
}

/** Removes up to this many units, oldest attack first, whether on the way or about to land. */
export function cancelGarbage(waiting: WaitingGarbage[], units: number): void {
  for (const attack of waiting) {
    const cancelled = Math.min(attack.units, units);
    attack.units -= cancelled;
    units -= cancelled;
  }
  dropSpent(waiting);
}

/** A copy of the waiting garbage in the order it can land. */
export function inLandingOrder(waiting: readonly WaitingGarbage[], frame: number): WaitingGarbage[] {
  const isReady = (w: WaitingGarbage) => w.readyFrame <= frame;
  return [...waiting.filter(isReady), ...waiting.filter((w) => !isReady(w))].map((w) => ({ ...w }));
}

/** All waiting garbage as the pieces it would land in, soonest first, with no limit. */
export function piecesWaiting(waiting: readonly WaitingGarbage[], shape: GarbageShape, frame: number): WaitingGarbage[] {
  if (waiting.length === 0) return [];
  return takeGarbage(inLandingOrder(waiting, frame), shape, Infinity, Infinity);
}

export function sumOf(parts: readonly number[]): number {
  return parts.reduce((total, part) => total + part, 0);
}

/** Takes this many units off the parts, first part first. */
export function takeFrom(parts: readonly number[], units: number): number[] {
  return parts.map((part) => {
    const taken = Math.min(part, units);
    units -= taken;
    return part - taken;
  });
}
