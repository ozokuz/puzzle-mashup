import { boardKind, wholeUnits } from "./attack";
import { sumOf, takeFrom, type GarbageDelivery } from "./garbage";
import type { MatchSetup } from "./match";
import { createStream, mixSeed } from "./random";
import type { SeatAttack, SeatReport } from "./seat";
import { activeBoard, activeSetup, boardsOf } from "./swap";
import { choose, chooseTargets, rememberAttackers, type TargetingChoice, type TargetingState } from "./targeting";
import { DEFAULT_TUNING } from "./tuning";

/** Players who fell on the same frame. */
export interface Elimination {
  frame: number;
  seats: number[];
}

/**
 * Everything between players: targets, cancelling on the same frame, travel and eliminations. Offline the match asks it
 * after every frame. Online only the host does, once it has every seat's report for that frame.
 */
export interface RefereeState extends TargetingState {
  /** Per seat, what scaling the garbage it sent left over, in parts of a unit. */
  fractions: number[];
  /** In the order they fell. */
  eliminations: Elimination[];
}

export interface Ruling {
  deliveries: GarbageDelivery[];
  /** One entry for each delivery, so a guest who only hears of deliveries counts the same. */
  sent: { seat: number; to: number; units: number }[];
  /** Who fell on this frame. */
  eliminated: number[];
  /** Null while the round goes on. Alone, nobody wins. */
  winners: number[] | null;
}

/** `seed` comes from `refereeSeed`. */
export function createReferee(setup: MatchSetup, seed: number): RefereeState {
  const perSeat = (value: number) => setup.seats.map(() => value);
  const state: RefereeState = {
    alive: setup.seats.map(() => true),
    choices: setup.seats.map(() => "even"),
    received: perSeat(0),
    lastAttackers: perSeat(-1),
    targets: perSeat(-1),
    tieStream: createStream(seed),
    randomStream: createStream(mixSeed(seed, 1)),
    fractions: perSeat(0),
    eliminations: [],
  };
  chooseTargets(state);
  return state;
}

/**
 * Judges one frame from every living seat's report. All attacks go by the targets from before the frame, so the
 * order of the seats makes no difference. `nextFrame` is the first frame a seat hasn't played yet, for receivers
 * that are ahead: garbage is never stamped earlier than that. `choices` has what players chose on this frame, by
 * seat. It counts from the next attack on.
 */
export function judgeFrame(
  state: RefereeState,
  setup: MatchSetup,
  frame: number,
  reports: readonly (SeatReport | undefined)[],
  nextFrame: (seat: number) => number = () => frame + 1,
  choices: ReadonlyMap<number, TargetingChoice> = new Map(),
): Ruling {
  const tuning = setup.tuning ?? DEFAULT_TUNING;
  const before = state.alive.flatMap((alive, seat) => (alive ? [seat] : []));
  const eliminated = before.filter((seat) => reports[seat]!.toppedOut);
  for (const seat of eliminated) state.alive[seat] = false;
  if (eliminated.length > 0) state.eliminations.push({ frame, seats: eliminated });

  /** By sender. */
  const attacks = new Map<number, { to: number; parts: number[]; reported: SeatAttack[] }>();
  // In Swap each attack stays in one piece, because the receiver splits it for whichever board is active.
  const inSwap = setup.swapFrames !== undefined;
  for (const seat of before) {
    const to = state.targets[seat]!;
    const { attacks: reported } = reports[seat]!;
    if (to < 0 || reported.length === 0) continue;
    const kind = boardKind(activeSetup(setup, to, frame));
    const { units, fraction } = wholeUnits(reported.flatMap(({ amounts }) => (inSwap ? sumOf(amounts[kind]!) : amounts[kind]!)), state.fractions[seat]!);
    state.fractions[seat] = fraction;
    if (sumOf(units) > 0) attacks.set(seat, { to, parts: units, reported });
  }

  for (const [seat, attack] of attacks) {
    const answer = attacks.get(attack.to);
    if (answer?.to !== seat || attack.to < seat) continue;
    const cancelled = Math.min(sumOf(attack.parts), sumOf(answer.parts));
    attack.parts = takeFrom(attack.parts, cancelled);
    answer.parts = takeFrom(answer.parts, cancelled);
  }

  const attackersOf = new Map<number, number[]>();
  const ruling: Ruling = { deliveries: [], sent: [], eliminated, winners: null };
  for (const [seat, { to, parts, reported }] of attacks) {
    if (!state.alive[to] || sumOf(parts) === 0) continue;
    attackersOf.set(to, [...(attackersOf.get(to) ?? []), seat]);
    const effective = Math.max(frame + 1, nextFrame(to));
    const readyFrame = Math.max(frame + tuning.travelFrames, effective);
    for (const [i, units] of parts.entries()) {
      if (units === 0) continue;
      state.received[to]! += units;
      ruling.sent.push({ seat, to, units });
      const { board: fromBoard, attack } = reported[inSwap ? i : 0]!;
      const forSwap = inSwap ? { fromBoard, forBoard: activeBoard(setup.swapFrames, boardsOf(setup.seats[to]!).length, frame), attack } : {};
      ruling.deliveries.push({ seat: to, from: seat, ...forSwap, units, frame: effective, readyFrame });
    }
  }

  for (const [seat, attackers] of attackersOf) rememberAttackers(state, seat, attackers);
  // In the order of the seats, whatever order they came in.
  for (const seat of state.alive.keys()) if (choices.has(seat)) choose(state, seat, choices.get(seat)!);
  // Stacks can grow on any frame. Everything else that decides a target is here.
  if (eliminated.length > 0 || attacks.size > 0 || choices.size > 0 || state.choices.includes("eliminations")) {
    chooseTargets(state, { attacked: state.alive.map((_, seat) => attacks.has(seat)), stacks: reports.map((report) => report?.stack) });
  }

  // The last player standing wins. Alone, play goes on until the top-out. Falling together is a shared win.
  const standing = before.filter((seat) => state.alive[seat]);
  if (standing.length === 0 || (standing.length === 1 && setup.seats.length > 1)) {
    ruling.winners = setup.seats.length === 1 ? [] : standing.length === 1 ? standing : before;
  }
  return ruling;
}

/** Everyone who played a finished round, best first. Those in one group share a position (GDD 5.3). */
export function finishingGroups(winners: readonly number[], eliminations: readonly Elimination[]): number[][] {
  const fallen = eliminations.map(({ seats }) => seats.filter((seat) => !winners.includes(seat))).filter((seats) => seats.length > 0);
  return [...(winners.length > 0 ? [[...winners]] : []), ...fallen.reverse()];
}

/**
 * For comparing matches. Between two players everything but who is alive follows from the boards, or changes
 * nothing, so it is left out.
 */
export function comparableReferee(state: RefereeState): Partial<RefereeState> {
  return state.alive.length > 2 ? state : { alive: state.alive };
}
