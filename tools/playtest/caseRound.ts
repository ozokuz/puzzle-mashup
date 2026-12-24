import type { MatchEvent } from "../../src/core/events";
import type { CpuObserver } from "../../src/core/cpu/cpuPlayer";
import type { BoardView } from "../../src/core/boardView";
import type { GarbageDelivery } from "../../src/core/garbage";
import type { TargetingInput } from "../../src/core/targeting";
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
  private readonly players: Player[];

  constructor(private readonly test: PlaytestCase, seed: number, observerFor?: (seat: number) => CpuObserver) {
    const { match: setup, players } = test;
    this.match = createMatch(setup, seed);
    this.players = players.map((spec, i) => createPlayer(spec, setup.seats[i]!.board, seed, i, observerFor?.(i)));
    this.views = this.match.views();
    this.events = players.map(() => []);
  }

  /** What the players press on the next frame, and garbage from nobody. Ask once per frame. */
  choose(): FrameInput {
    const { pressure, targeting = [] } = this.test;
    const frame = this.match.roundFrame;
    return {
      buttons: this.players.map((player, i) => player.buttons(this.views[i]!, this.events[i]!)),
      garbage: pressure ? pressureAt(pressure, frame, this.players.length) : [],
      targeting: frame === 0 ? targeting.map((choice, seat) => ({ seat, frame, choice })) : [],
    };
  }

  play({ buttons, garbage, targeting }: FrameInput): void {
    this.events = this.players.map(() => []);
    for (const event of this.match.step(buttons, garbage, targeting)) if ("seat" in event) this.events[event.seat]!.push(event);
    this.views = this.match.views();
  }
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
