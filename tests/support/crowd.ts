import type { BoardSetup } from "../../src/core/board";
import type { MatchEvent } from "../../src/core/events";
import type { WaitingGarbage } from "../../src/core/garbage";
import { createMatch, restoreMatch, type Match, type MatchSetup } from "../../src/core/match";
import { DEFAULT_TUNING, type MatchTuning } from "../../src/core/tuning";

/** Three or more boards against each other, by frame. */
export class CrowdDriver {
  match: Match;
  readonly events: MatchEvent[] = [];

  constructor(boards: readonly BoardSetup[], tuning: Partial<MatchTuning> = {}, seed = 1) {
    const matchType = boards[0]!.gameMode === "fusion" ? "fusion" : "versus";
    const setup: MatchSetup = { matchType, seats: boards.map((board) => ({ board })), tuning: { ...DEFAULT_TUNING, ...tuning } };
    this.match = createMatch(setup, seed);
  }

  /** From now until the targets are next chosen, each seat aims at this one. */
  aim(targets: number[]): this {
    const saved = this.match.save();
    saved.state.round.referee.targets = targets;
    this.match = restoreMatch(saved);
    return this;
  }

  /** One frame. `buttons` by seat. */
  press(buttons: Record<number, number> = {}): this {
    this.events.push(...this.match.step(this.match.setup.seats.map((_, seat) => buttons[seat] ?? 0)));
    return this;
  }

  frames(count: number): this {
    for (let i = 0; i < count; i++) this.press();
    return this;
  }

  /** Garbage from another seat, or from nobody. It may land at once. */
  give(seat: number, units: number, from?: number): this {
    const garbage = { seat, units, frame: this.match.roundFrame, ...(from === undefined ? {} : { from }) };
    this.events.push(...this.match.step([], [garbage]));
    return this;
  }

  until(done: () => boolean, limit = 2000): this {
    for (let i = 0; !done(); i++) {
      if (i === limit) throw new Error("It never happened");
      this.press();
    }
    return this;
  }

  of<T extends MatchEvent["type"]>(type: T): Extract<MatchEvent, { type: T }>[] {
    return this.events.filter((e): e is Extract<MatchEvent, { type: T }> => e.type === type);
  }

  /** Everything sent so far as "sender > receiver: units". */
  get sent(): string[] {
    return this.of("garbageSent").map(({ seat, to, units }) => `${seat} > ${to}: ${units}`);
  }

  /** What a seat has let in, by sender. */
  waiting(seat: number): Pick<WaitingGarbage, "from" | "units">[] {
    return this.match.save().state.round.seats[seat]!.waiting.map(({ from, units }) => ({ ...(from === undefined ? {} : { from }), units }));
  }
}
