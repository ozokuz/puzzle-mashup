import { nextUint32, type RandomStream } from "./random";
import type { GarbageGame } from "./tuning";

export const UNITS_PER_ROW = 6;

/** Garbage for one seat, stamped with the round frame it takes effect on. */
export interface GarbageDelivery {
  seat: number;
  /** The seat that sent it. Left out for garbage from nobody. Between two players that means the opponent. */
  from?: number;
  /** Which of the sender's boards it came from. Only when the sender has several. */
  fromBoard?: number;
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
  /** The seat that sent it, for the seat's own rules. Left out for garbage from nobody. A board never gets it. */
  from?: number;
  fromBoard?: number;
}

/** Who sent garbage: the fields that waiting garbage and deliveries share, without those that are left out. */
export type GarbageOrigin = Pick<WaitingGarbage, "from" | "fromBoard">;

export function originOf({ from, fromBoard }: GarbageOrigin): GarbageOrigin {
  return { ...(from === undefined ? {} : { from }), ...(fromBoard === undefined ? {} : { fromBoard }) };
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

export function acceptGarbage(waiting: WaitingGarbage[], units: number, readyFrame: number, stream: RandomStream, origin: GarbageOrigin = {}): void {
  waiting.push({ units, roll: nextUint32(stream), readyFrame, ...originOf(origin) });
}

export function totalUnits(waiting: readonly { units: number }[]): number {
  return waiting.reduce((sum, w) => sum + w.units, 0);
}

export function dropSpent(waiting: WaitingGarbage[]): void {
  for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i]!.units === 0) waiting.splice(i, 1);
}

/**
 * Takes what may land on this frame, oldest first, in the receiver's shapes. An attack's rest lands with
 * the next attack, or waits for one. With `exactly`, it takes that many units regardless of the limit, or
 * nothing if fewer are ready. The limit doesn't count garbage that `isUnlimited`, which also passes by what waits for the limit.
 */
export function takeGarbage(
  waiting: WaitingGarbage[],
  shape: GarbageShape,
  limit: number,
  frame: number,
  exactly?: number,
  isUnlimited: (garbage: WaitingGarbage) => boolean = () => false,
): WaitingGarbage[] {
  const landing: WaitingGarbage[] = [];
  const ready = waiting.filter((w) => w.readyFrame <= frame);
  if (exactly !== undefined && totalUnits(ready) < exactly) return landing;
  let room = exactly ?? limit;
  /** What earlier attacks left that is too small to land alone. */
  let rests: WaitingGarbage[] = [];
  for (const attack of ready) {
    const unlimited = isUnlimited(attack);
    if (!unlimited && room < shape.smallest) continue;
    const units = landable(totalUnits(rests) + (unlimited ? attack.units : Math.min(attack.units, room - limitedUnits(rests))), shape);
    if (units > 0) {
      landing.push({ units, roll: attack.roll, readyFrame: attack.readyFrame });
      let missing = units;
      for (const part of [...rests, attack]) {
        const taken = Math.min(part.units, missing);
        part.units -= taken;
        missing -= taken;
        if (!isUnlimited(part)) room -= taken;
      }
    }
    // Too much for the limit: it waits, and so does everything younger that the limit counts.
    if (landable(totalUnits(rests) + attack.units, shape) > 0) room = 0;
    else rests = joinRest(rests, attack);
    if (room < shape.smallest) rests = rests.filter(isUnlimited);
  }
  dropSpent(waiting);
  return landing;

  function limitedUnits(parts: readonly WaitingGarbage[]): number {
    return totalUnits(parts.filter((part) => !isUnlimited(part)));
  }
}

/** Rests from the same board of the same sender become one. Others stay apart, because each is cancelled by its sender's table. */
function joinRest(rests: WaitingGarbage[], attack: WaitingGarbage): WaitingGarbage[] {
  const last = rests.at(-1);
  if (last && last.from === attack.from && last.fromBoard === attack.fromBoard) {
    attack.units += last.units;
    last.units = 0;
  }
  return [...rests, attack].filter((rest) => rest.units > 0);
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
