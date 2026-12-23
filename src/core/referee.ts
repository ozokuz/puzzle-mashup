import { sumOf, takeFrom, type GarbageDelivery } from "./garbage";
import { strengthAt } from "./longRounds";
import type { MatchSetup } from "./match";
import { opponentOf, type SeatReport } from "./seat";
import { DEFAULT_TUNING, matchupPercent } from "./tuning";

/** 1 unit, in the parts that scaling works with: percent × percent × thousandths. */
const UNIT = 100 * 100 * 1000;

/**
 * Everything between players: scaling, cancelling, travel and eliminations. Offline the match asks it
 * after every frame. Online only the host does, once it has every seat's report for that frame.
 */
export interface RefereeState {
  alive: boolean[];
  /** Per sender, what scaling left over, in parts of a unit. */
  fractions: number[];
}

export interface Ruling {
  deliveries: GarbageDelivery[];
  /** One entry for each delivery, so a guest who only hears of deliveries counts the same. */
  sent: { seat: number; to: number; units: number }[];
  /** Null while the round goes on. Alone, nobody wins. */
  winners: number[] | null;
}

export function createReferee(setup: MatchSetup): RefereeState {
  return { alive: setup.seats.map(() => true), fractions: setup.seats.map(() => 0) };
}

/**
 * Judges one frame from every seat's report. The order of the seats makes no difference.
 * `nextFrame` is the first frame a seat hasn't played yet, for receivers that are ahead: garbage is
 * never stamped earlier than that.
 */
export function judgeFrame(
  state: RefereeState,
  setup: MatchSetup,
  frame: number,
  reports: readonly SeatReport[],
  nextFrame: (seat: number) => number = () => frame + 1,
): Ruling {
  const tuning = setup.tuning ?? DEFAULT_TUNING;
  const before = state.alive.flatMap((alive, seat) => (alive ? [seat] : []));
  for (const seat of before) if (reports[seat]!.toppedOut) state.alive[seat] = false;

  const attacks = before.flatMap((seat) => {
    const to = opponentOf(setup, seat);
    if (to === null || reports[seat]!.attacks.length === 0) return [];
    const percent = matchupPercent(tuning, setup.seats[seat]!.board.gameMode, setup.seats[to]!.board.gameMode);
    const strength = tuning.multiplierPercent * percent * strengthAt(frame);
    const parts = reports[seat]!.attacks.map((units) => {
      const scaled = units * strength + state.fractions[seat]!;
      state.fractions[seat] = scaled % UNIT;
      return Math.floor(scaled / UNIT);
    });
    return [{ seat, to, parts }];
  });

  for (const [i, attack] of attacks.entries()) {
    const answer = attacks.slice(i + 1).find((other) => other.seat === attack.to && other.to === attack.seat);
    if (!answer) continue;
    const cancelled = Math.min(sumOf(attack.parts), sumOf(answer.parts));
    attack.parts = takeFrom(attack.parts, cancelled);
    answer.parts = takeFrom(answer.parts, cancelled);
  }

  const ruling: Ruling = { deliveries: [], sent: [], winners: null };
  for (const { seat, to, parts } of attacks) {
    if (!state.alive[to]) continue;
    const effective = Math.max(frame + 1, nextFrame(to));
    const readyFrame = Math.max(frame + tuning.travelFrames, effective);
    for (const units of parts) {
      if (units === 0) continue;
      ruling.sent.push({ seat, to, units });
      ruling.deliveries.push({ seat: to, units, frame: effective, readyFrame });
    }
  }

  // The last player standing wins. Alone, play goes on until the top-out. Falling together is a shared win.
  const standing = before.filter((seat) => state.alive[seat]);
  if (standing.length === 0 || (standing.length === 1 && setup.seats.length > 1)) {
    ruling.winners = setup.seats.length === 1 ? [] : standing.length === 1 ? standing : before;
  }
  return ruling;
}
