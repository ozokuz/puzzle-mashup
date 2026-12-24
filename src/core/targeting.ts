import { nextInt, type RandomStream } from "./random";

/** GDD 5.2, in its order. */
export const TARGETING_STRATEGIES = ["even", "eliminations", "random", "payback"] as const;
export type TargetingStrategy = (typeof TARGETING_STRATEGIES)[number];

/** A strategy, or the seat of one opponent. */
export type TargetingChoice = TargetingStrategy | number;

/**
 * A player's choice, stamped with the frame it was made on. It counts once that frame is judged, so attacks of the
 * same frame still go to the target that was shown.
 */
export interface TargetingInput {
  seat: number;
  frame: number;
  choice: TargetingChoice;
}

/** For the screen: who aims at whom after a frame, by seat of the round. */
export interface TargetingFrame {
  /** Who the next attack goes to, or -1. */
  targets: readonly number[];
  choices: readonly TargetingChoice[];
  /** Only for the seats of people here: whose garbage waits for them. Empty for all others. */
  attackers: readonly (readonly number[])[];
}

/** How high a stack is, and its board without the hidden rows. */
export interface StackHeight {
  rows: number;
  of: number;
}

/** What the referee knows when it picks targets. */
export interface TargetingState {
  alive: boolean[];
  /** Per seat, how it wants its targets chosen. */
  choices: TargetingChoice[];
  /** Per seat, the units sent to it so far in the round, cancelled later or not. */
  received: number[];
  /** Per seat, the living opponent whose garbage it was sent last. -1 for nobody. */
  lastAttackers: number[];
  /** Per seat, who its next attack goes to. -1 for a seat that is out or has no opponent. */
  targets: number[];
  /** Breaks ties, and nothing else. */
  tieStream: RandomStream;
  /** Picks targets for Random, and nothing else. */
  randomStream: RandomStream;
}

/** What happened on the frame that was just judged. */
export interface TargetingNews {
  /** Per seat, whether it attacked. Random then picks again. */
  attacked: readonly boolean[];
  /** Per seat. Those of seats that are out don't matter. */
  stacks: readonly (StackHeight | undefined)[];
}

/** Whether untrusted data is a choice that this seat could make. The opponent may be out by now, which `choose` allows for. */
export function isTargetingChoice(raw: unknown, seat: number, seats: number): raw is TargetingChoice {
  if (typeof raw === "number") return Number.isInteger(raw) && raw >= 0 && raw < seats && raw !== seat;
  return (TARGETING_STRATEGIES as readonly unknown[]).includes(raw);
}

/** Takes a player's choice. `chooseTargets` has to follow. Someone who is out no longer has one. */
export function choose(state: TargetingState, seat: number, choice: TargetingChoice): void {
  if (!isTargetingChoice(choice, seat, state.alive.length)) throw new Error(`Seat ${seat} can't target ${choice}`);
  if (!state.alive[seat] || state.choices[seat] === choice) return;
  state.choices[seat] = choice;
  // A target that is random from now on is a new one.
  if (choice === "random" || choice === "payback") state.targets[seat] = -1;
}

/** Remembers whose garbage was sent to a seat, for Payback. Of several on one frame, the one who already was the last stays. */
export function rememberAttackers(state: TargetingState, seat: number, attackers: readonly number[]): void {
  const living = attackers.filter((attacker) => state.alive[attacker]);
  if (living.length === 0 || living.includes(state.lastAttackers[seat]!)) return;
  state.lastAttackers[seat] = pickOther(living, seat, state.tieStream);
}

/**
 * GDD 5.2. Brings every seat's target up to date, so that it is always the one its next attack hits. Even and
 * Eliminations keep a target that is still tied, and break other ties at random. Random keeps its target until it
 * has attacked. The work grows with the number of seats, not its square.
 */
export function chooseTargets(state: TargetingState, { attacked, stacks }: TargetingNews = { attacked: [], stacks: [] }): void {
  const { alive, choices, received, lastAttackers, targets, tieStream, randomStream } = state;
  const living = alive.flatMap((isAlive, seat) => (isAlive ? [seat] : []));
  const leastReceived = lazily(() => leadersOf(living, (seat) => -received[seat]!));
  // Equal fractions are equal numbers, whatever the boards' heights.
  const tallest = lazily(() => leadersOf(living, (seat) => (stacks[seat] ? stacks[seat].rows / stacks[seat].of : 0)));
  const isLiving = (seat: number) => seat >= 0 && alive[seat]!;

  for (const seat of alive.keys()) {
    if (!isLiving(lastAttackers[seat]!)) lastAttackers[seat] = -1;
    const picked = choices[seat]!;
    if (typeof picked === "number" && !alive[picked]) choices[seat] = "random";
    const choice = choices[seat]!;
    const current = targets[seat]!;
    if (!alive[seat] || living.length < 2) targets[seat] = -1;
    else if (typeof choice === "number") targets[seat] = choice;
    else if (choice === "payback" && lastAttackers[seat]! >= 0) targets[seat] = lastAttackers[seat]!;
    else if (choice === "even" || choice === "eliminations") {
      const candidates = (choice === "even" ? leastReceived() : tallest()).against(seat);
      if (!candidates.has(current)) targets[seat] = pickOther([...candidates], seat, tieStream);
    } else if (!isLiving(current) || attacked[seat]) targets[seat] = pickOther(living, seat, randomStream);
  }
}

/** Who leads by this value, for each seat's view of the others. */
function leadersOf(living: readonly number[], valueOf: (seat: number) => number): { against(seat: number): ReadonlySet<number> } {
  const lead = (seats: readonly number[]) => {
    const values = seats.map(valueOf);
    const best = Math.max(...values);
    return new Set(seats.filter((_, i) => values[i] === best));
  };
  const first = lead(living);
  // Only for someone who leads alone. They aim at the next ones.
  const others = first.size === 1 ? lead(living.filter((seat) => !first.has(seat))) : first;
  return { against: (seat) => (first.size === 1 && first.has(seat) ? others : first) };
}

function lazily<T>(make: () => T): () => T {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
}

/** One of these seats, but never `self`. */
function pickOther(seats: readonly number[], self: number, stream: RandomStream): number {
  const own = seats.indexOf(self);
  const count = seats.length - (own < 0 ? 0 : 1);
  const choice = count === 1 ? 0 : nextInt(stream, count);
  return seats[own >= 0 && choice >= own ? choice + 1 : choice]!;
}
