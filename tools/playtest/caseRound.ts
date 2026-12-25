import type { MatchEvent } from "../../src/core/events";
import type { CpuObserver } from "../../src/core/cpu/cpuPlayer";
import type { RoundOfMatch } from "../../src/core/cpu/cpuThreads";
import type { BoardView } from "../../src/core/boardView";
import type { GarbageDelivery } from "../../src/core/garbage";
import { createStream, mixSeed, nextInt, type RandomStream } from "../../src/core/random";
import { TARGETING_STRATEGIES, type TargetingChoice, type TargetingInput } from "../../src/core/targeting";
import { createMatch, type Match } from "../../src/core/match";
import type { PlaytestCase, Pressure } from "./playRound";
import { createPlayer, type Player } from "./players";

/** Everything that goes into one frame. */
interface FrameInput {
  buttons: number[];
  garbage: GarbageDelivery[];
  targeting: TargetingInput[];
}

/**
 * One round of a case on one computer, played frame by frame. The playtest and `pnpm inspect` both use it,
 * so they play the same rounds.
 */
export class CaseRound {
  readonly match: Match;
  views: BoardView[];
  /** What each seat's board reported on the last frame. */
  events: MatchEvent[][];
  /** Everything that happened on it. */
  allEvents: MatchEvent[] = [];
  private readonly players: Player[];
  /** For what players choose to target. */
  private readonly random: RandomStream;

  /** Without `of`, the round is a match of its own. */
  constructor(private readonly test: PlaytestCase, seed: number, { observerFor, of }: { observerFor?: (seat: number) => CpuObserver; of?: RoundOfMatch } = {}) {
    const { match: setup, players } = test;
    this.match = createMatch(setup, seed);
    this.players = players.map((spec, i) => {
      const observer = observerFor?.(i);
      return createPlayer(spec, setup.seats[i]!, seed, i, { ...(observer && { observer }), ...(of && { identity: { matchSeed: of.matchSeed, seat: of.players[i]! } }) });
    });
    this.random = createStream(mixSeed(seed, 0x7a29));
    this.views = this.match.views();
    this.events = players.map(() => []);
  }

  /** What the players press on the next frame, and garbage from nobody. Ask once per frame. */
  choose(): FrameInput {
    const { pressure } = this.test;
    const frame = this.match.roundFrame;
    return {
      buttons: this.players.map((player, i) => (this.views[i]!.alive ? player.buttons(this.views[i]!, this.events[i]!) : 0)),
      garbage: pressure ? pressureAt(pressure, frame, this.players.length) : [],
      targeting: this.choices(frame),
    };
  }

  private choices(frame: number): TargetingInput[] {
    const { targeting = [], choosing } = this.test;
    if (frame === 0) return targeting.map((choice, seat) => ({ seat, frame, choice }));
    if (!choosing) return [];
    return this.views.flatMap((view, seat) => (view.alive && nextInt(this.random, choosing) === 0 ? [{ seat, frame, choice: anyChoice(this.random, seat, this.views.length) }] : []));
  }

  play({ buttons, garbage, targeting }: FrameInput): void {
    this.events = this.players.map(() => []);
    this.allEvents = this.match.step(buttons, garbage, targeting);
    for (const event of this.allEvents) if ("seat" in event) this.events[event.seat]!.push(event);
    // A board that is out stays as it was. `playRound` makes sure of that.
    this.views = this.views.map((view, seat) => (view.alive ? this.match.view(seat) : view));
  }
}

/** One of the strategies or of the opponents, who may be out already. */
export function anyChoice(random: RandomStream, seat: number, seats: number): TargetingChoice {
  return TARGETING_STRATEGIES[nextInt(random, TARGETING_STRATEGIES.length + 1)] ?? (seat + 1 + nextInt(random, seats - 1)) % seats;
}

/** Every seat gets the same amount, staggered so that they don't all land at once. */
function pressureAt({ everyFrames, units, growth }: Pressure, frame: number, seats: number): GarbageDelivery[] {
  const garbage: GarbageDelivery[] = [];
  for (let seat = 0; seat < seats; seat++) {
    const played = frame - Math.floor((seat * everyFrames) / seats);
    if (played <= 0 || played % everyFrames !== 0) continue;
    garbage.push({ seat, units: units + growth * (played / everyFrames - 1), frame });
  }
  return garbage;
}
