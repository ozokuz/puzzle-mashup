import { nextInt, type RandomStream } from "./random";

/** What the referee knows when it picks targets. */
export interface TargetingState {
  alive: boolean[];
  /** Per seat, the units sent to it so far in the round, cancelled later or not. */
  received: number[];
  /** Per seat, who its next attack goes to. -1 for a seat that is out or has no opponent. */
  targets: number[];
  /** Breaks ties, and nothing else. */
  tieStream: RandomStream;
}

/**
 * GDD 5.2, Even: everyone aims at the living opponent who has received the least garbage. A target that is
 * still tied stays. Other ties are broken at random. The work grows with the number of seats, not its square.
 */
export function chooseTargets(state: TargetingState): void {
  const { alive, received, targets, tieStream } = state;
  const living = alive.flatMap((isAlive, seat) => (isAlive ? [seat] : []));
  const least = leastReceived(living, received);
  // Only for someone who has received the least alone. They aim at the next ones.
  const others = least.length === 1 ? leastReceived(living.filter((seat) => seat !== least[0]), received) : [];
  for (const seat of alive.keys()) {
    const candidates = least.length === 1 && least[0] === seat ? others : least;
    const current = targets[seat]!;
    if (!alive[seat] || candidates.length === 0) targets[seat] = -1;
    else if (current < 0 || !alive[current] || received[current] !== received[candidates[0]!]) targets[seat] = pickOther(candidates, seat, tieStream);
  }
}

function leastReceived(seats: readonly number[], received: readonly number[]): number[] {
  const least = Math.min(...seats.map((seat) => received[seat]!));
  return seats.filter((seat) => received[seat] === least);
}

/** One of these seats, but never `self`. */
function pickOther(seats: readonly number[], self: number, stream: RandomStream): number {
  const own = seats.indexOf(self);
  const count = seats.length - (own < 0 ? 0 : 1);
  const choice = count === 1 ? 0 : nextInt(stream, count);
  return seats[own >= 0 && choice >= own ? choice + 1 : choice]!;
}
