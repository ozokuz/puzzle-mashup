import { attackParts, rescale, UNIT, type AttackTable } from "./attack";
import { sumOf, takeFrom, totalUnits, type GarbageOrigin, type WaitingGarbage } from "./garbage";
import { createStream, nextUint32 } from "./random";

/**
 * Waiting garbage in Swap (GDD 4.2). Every attack keeps its original strength and how much of it is `left`. A swap
 * changes neither, only how many `units` that comes to. So nothing is lost or gained however often a player swaps.
 *
 * What is left of an attack is seldom a whole number of units for every board. Fractions of waiting attacks add up,
 * oldest first: with 2.5 and 2.5 units waiting, the first counts for 2 and the second for 3.
 */

/** How garbage counts for each of the player's boards. */
type Boards = readonly { incomingTable(origin: GarbageOrigin): AttackTable }[];

/** What is left of an attack on one of the player's boards, in parts of a unit. */
function leftOn(garbage: WaitingGarbage, boards: Boards, board: number): number {
  const { attack, forBoard, left = garbage.units * UNIT } = garbage;
  // Garbage that no attack brought counts the same everywhere.
  if (!attack || forBoard === undefined || forBoard === board) return left;
  const whole = (index: number) => sumOf(attackParts(attack, boards[index]!.incomingTable(garbage)));
  return rescale(left, whole(forBoard), whole(board));
}

/** Sets `units` for the board that is active. Garbage that has just arrived gets its `left`. */
export function measureGarbage(waiting: WaitingGarbage[], boards: Boards, active: number): void {
  let sum = 0;
  for (const garbage of waiting) {
    garbage.left ??= garbage.units * UNIT;
    const before = Math.floor(sum / UNIT);
    sum += leftOn(garbage, boards, active);
    garbage.units = Math.floor(sum / UNIT) - before;
  }
}

/** Whether something waits that isn't a whole unit on the active board. It counts again on a board where it is. */
export function isOnlyFraction(waiting: readonly WaitingGarbage[]): boolean {
  return totalUnits(waiting) === 0 && waiting.some(({ left = 0 }) => left > 0);
}

/** The waiting garbage as separate pieces: an attack from the active board's own game can bring several. */
export function piecesInSwap(waiting: readonly WaitingGarbage[], boards: Boards, active: number): WaitingGarbage[] {
  return pieces(waiting, boards, active).flat();
}

function pieces(waiting: readonly WaitingGarbage[], boards: Boards, active: number): WaitingGarbage[][] {
  let sum = 0;
  return waiting.map((garbage) => {
    const { attack } = garbage;
    const left = leftOn(garbage, boards, active);
    const whole = attack ? attackParts(attack, boards[active]!.incomingTable(garbage)) : [left];
    // An attack is used up from its first piece on. A fraction from the sender's earlier attacks makes that one larger.
    const used = sumOf(whole) - left;
    const parts = used > 0 ? takeFrom(whole, used) : [whole[0]! - used, ...whole.slice(1)];
    const rolls = createStream(garbage.roll);
    return parts.map((part, i) => {
      const before = Math.floor(sum / UNIT);
      sum += part;
      return { ...garbage, units: Math.floor(sum / UNIT) - before, roll: i === 0 ? garbage.roll : nextUint32(rolls) };
    }).filter(({ units }) => units > 0);
  });
}

/** Lets `take` use up units of the waiting garbage, by landing or cancelling, and takes the same off what is left. */
export function takeInSwap<T>(waiting: WaitingGarbage[], boards: Boards, active: number, take: (pieces: WaitingGarbage[]) => T): T {
  const offered = pieces(waiting, boards, active);
  const before = offered.map(totalUnits);
  const result = take(offered.flat());
  for (const [i, parts] of offered.entries()) {
    let owed = (before[i]! - totalUnits(parts)) * UNIT;
    // Its own part first. What is missing for a whole unit are fractions of older attacks.
    for (const garbage of owed > 0 ? [waiting[i]!, ...waiting.slice(0, i)] : []) {
      const left = leftOn(garbage, boards, active);
      const paid = Math.min(left, owed);
      if (paid === 0) continue;
      Object.assign(garbage, { left: left - paid, ...(garbage.attack && { forBoard: active }) });
      owed -= paid;
    }
  }
  if (totalUnits(offered.flat()) === sumOf(before)) return result;
  waiting.splice(0, waiting.length, ...waiting.filter((garbage) => garbage.left! > 0));
  measureGarbage(waiting, boards, active);
  return result;
}
