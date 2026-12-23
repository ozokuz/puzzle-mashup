import { createCpu } from "../../src/core/cpu/cpuPlayer";
import type { CpuLevel } from "../../src/core/cpu/levels";
import type { MatchEvent } from "../../src/core/events";
import type { MatchSetup } from "../../src/core/match";
import type { Link } from "../../src/net/link";
import { OnlineRound } from "../../src/net/onlineRound";
import { readGuestMessage, readHostMessage, type RoundMessage } from "../../src/net/protocol";
import { createSimulatedLink, type LinkQuality } from "../../src/net/simulatedLink";

export type Buttons = (frame: number) => number;

/** The two copies of one round, on a host's and a guest's computer. Seat 0 is the host's. */
export class OnlinePair {
  readonly rounds: [OnlineRound, OnlineRound];
  readonly events: [MatchEvent[], MatchEvent[]] = [[], []];
  /** Every message sent, by the host and by the guest. */
  readonly sent: [RoundMessage[], RoundMessage[]] = [[], []];
  private readonly link: { ends: [Link, Link]; tick(): void };

  constructor(readonly setup: MatchSetup, readonly seed: number, quality: LinkQuality) {
    this.link = createSimulatedLink(quality, seed);
    const make = (side: 0 | 1) =>
      new OnlineRound({
        setup, seed, round: 1, ownSeat: side, isHost: side === 0,
        send: (message) => {
          this.sent[side].push(message);
          this.link.ends[side].send(JSON.stringify(message));
        },
      });
    this.rounds = [make(0), make(1)];
    this.link.ends[0].onMessage = (text) => this.take(0, readGuestMessage(text) as RoundMessage | null, text);
    this.link.ends[1].onMessage = (text) => this.take(1, readHostMessage(text) as RoundMessage | null, text);
  }

  private take(side: 0 | 1, message: RoundMessage | null, text: string): void {
    if (!message || !this.rounds[side].receive(message)) throw new Error(`Seed ${this.seed}: refused ${text}`);
  }

  tick(buttons: readonly [Buttons, Buttons], sides: readonly (0 | 1)[] = [0, 1]): void {
    this.link.tick();
    for (const side of sides) {
      const round = this.rounds[side];
      round.tick(() => buttons[side](round.ownFrame));
      this.events[side].push(...round.takeEvents());
    }
  }

  /** Until both know the result and nothing is on its way any more. */
  finish(buttons: readonly [Buttons, Buttons], limit = 60 * 60 * 30): void {
    for (let i = 0; !this.rounds.every((round) => round.winners); i++) {
      if (i > limit) throw new Error(`Seed ${this.seed}: the round never ended`);
      this.tick(buttons);
    }
    this.drain(buttons);
  }

  drain(buttons: readonly [Buttons, Buttons] = [() => 0, () => 0]): void {
    for (let i = 0; i < 200; i++) this.tick(buttons);
  }

  /** Each side's checksum of both boards. */
  boards(): number[][] {
    return this.rounds.map((round) => [round.checksum(0), round.checksum(1)]);
  }

  cpus(...levels: [CpuLevel, CpuLevel]): [Buttons, Buttons] {
    const [host, guest] = levels.map((level, seat) => {
      const cpu = createCpu(this.setup.seats[seat]!.board, level, this.seed, seat);
      return () => cpu.buttons(this.rounds[seat]!.view(seat));
    });
    return [host!, guest!];
  }

  count(side: 0 | 1, type: MatchEvent["type"]): number {
    return this.events[side].filter((event) => event.type === type).length;
  }
}
