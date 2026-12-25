import { createSeatCpu } from "../../src/core/cpu/cpuPlayer";
import type { CpuThreads } from "../../src/core/cpu/cpuThreads";
import type { CpuLevel } from "../../src/core/cpu/levels";
import type { MatchEvent } from "../../src/core/events";
import type { MatchSetup } from "../../src/core/match";
import { DEFAULT_LOBBY_SETUP, HOST_COMPUTER, type GameChoice, type LobbySetup } from "../../src/core/room/lobby";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import { GuestRoom } from "../../src/net/guestRoom";
import { HostRoom } from "../../src/net/hostRoom";
import type { Link } from "../../src/net/link";
import { OnlineRound } from "../../src/net/onlineRound";
import { readGuestMessage, readHostMessage, writeMessage, type GuestRoundMessage, type HostRoundMessage } from "../../src/net/protocol";
import type { LeaveReason, PlayedMatch, RoomState } from "../../src/net/room";
import { createSimulatedLink, type LinkQuality, type SimulatedLink } from "../../src/net/simulatedLink";

export type Buttons = (frame: number) => number;
export type RoundMessage = HostRoundMessage | GuestRoundMessage;
type GarbageRow = { seat: number; from: number; units: number; frame: number };

/**
 * One round on several computers, each with its own copy. `owners` has the computer of every seat: 0 is the host's.
 * `watchers` are guests without a seat.
 */
export class OnlineTable {
  readonly rounds: OnlineRound[];
  readonly events: MatchEvent[][];
  /** Every message sent, by computer. */
  readonly sent: RoundMessage[][];
  /** Characters sent to each guest, and by it. */
  readonly traffic: { down: number; up: number; messages: number }[];
  private readonly links: SimulatedLink[];

  constructor(readonly setup: MatchSetup, readonly seed: number, qualities: LinkQuality | readonly LinkQuality[], readonly owners: readonly number[], watchers = 0) {
    const guests = Math.max(0, ...owners) + watchers;
    const computers = Array.from({ length: guests + 1 }, (_, i) => i);
    this.events = computers.map(() => []);
    this.sent = computers.map(() => []);
    this.traffic = computers.map(() => ({ down: 0, up: 0, messages: 0 }));
    this.links = computers.slice(1).map((guest) => createSimulatedLink("delay" in qualities ? qualities : qualities[(guest - 1) % qualities.length]!, seed + guest - 1));
    this.rounds = computers.map((computer) =>
      new OnlineRound({
        setup, seed, round: 1, owners, computer, guests: computers.slice(1),
        send: (message, to) => {
          this.sent[computer]!.push(message);
          const text = writeMessage(message);
          const guest = computer === HOST_COMPUTER ? to : computer;
          const traffic = this.traffic[guest]!;
          traffic[computer === HOST_COMPUTER ? "down" : "up"] += text.length;
          if (computer === HOST_COMPUTER) traffic.messages++;
          this.links[guest - 1]!.ends[computer === HOST_COMPUTER ? 0 : 1].send(text);
        },
      }));
    this.links.forEach(({ ends }, i) => {
      ends[0].onMessage = (text) => this.take(0, readGuestMessage(text) as RoundMessage | null, text, i + 1);
      ends[1].onMessage = (text) => this.take(i + 1, readHostMessage(text) as RoundMessage | null, text, HOST_COMPUTER);
    });
  }

  private take(computer: number, message: RoundMessage | null, text: string, from: number): void {
    if (!message || !this.rounds[computer]!.receive(message, from)) throw new Error(`Seed ${this.seed}: computer ${computer} refused ${text.slice(0, 500)}`);
  }

  /**
   * Damages one computer's copy of a board, as a bug or a bad memory chip would: its lowest rows get other tiles.
   * In Swap, `turns` 1 is the board that comes next, and so on.
   */
  corrupt(computer: number, seat: number, turns = 0): void {
    const { board: active, swap } = this.rounds[computer]!["seats"][seat]!;
    const board = (turns === 0 ? active : swap!.left[(swap!.active + turns) % swap!.left.length]!.state) as { cells?: number[]; tiles?: number[] };
    const cells = board.cells ?? board.tiles!;
    for (const x of [0, 1, 2]) cells[x] = cells[x] === 0 ? 1 : 0;
  }

  /** `buttons` are the seats'. Computers that aren't named stand still. */
  tick(buttons: readonly Buttons[], computers: readonly number[] = this.rounds.map((_, i) => i)): void {
    for (const link of this.links) link.tick();
    for (const computer of computers) {
      const round = this.rounds[computer]!;
      round.tick((seat) => buttons[seat]!(round.frame));
      this.events[computer]!.push(...round.takeEvents());
    }
  }

  /** Until all know the result and nothing is on its way any more. */
  finish(buttons: readonly Buttons[], limit = 60 * 60 * 30): void {
    for (let i = 0; !this.rounds.every((round) => round.winners); i++) {
      if (i > limit) throw new Error(`Seed ${this.seed}: the round never ended`);
      this.tick(buttons);
    }
    this.drain(buttons);
  }

  drain(buttons: readonly Buttons[] = this.owners.map(() => () => 0)): void {
    for (let i = 0; i < 200; i++) this.tick(buttons);
  }

  /** Each computer's checksum of every board. */
  boards(): number[][] {
    return this.rounds.map((round) => this.owners.map((_, seat) => round.checksum(seat)));
  }

  /** One CPU per seat, played on its owner's computer. */
  cpus(...levels: CpuLevel[]): Buttons[] {
    return levels.map((level, seat) => {
      const cpu = createSeatCpu(this.setup.seats[seat]!, level, this.seed, seat);
      return () => cpu.buttons(this.rounds[this.owners[seat]!]!.view(seat));
    });
  }

  count(computer: number, type: MatchEvent["type"]): number {
    return this.events[computer]!.filter((event) => event.type === type).length;
  }

  /** What the host decided, as it told the first guest. */
  garbage(): GarbageRow[] {
    const rounds = new Set<string>();
    return this.sent[0]!.flatMap((message) => (message.type === "play" && "garbage" in message ? message.garbage : [])).flatMap((row) => {
      const key = row.join();
      if (this.rounds.length > 2 && rounds.has(key)) return [];
      rounds.add(key);
      const [seat, from, units, frame] = row;
      return [{ seat, from, units, frame }];
    });
  }

  /** The seats whose whole boards the host has sent. */
  repaired(): number[] {
    return this.sent[0]!.flatMap((message) => (message.type === "state" ? [message.seat] : []));
  }

  desyncs(): { seat: number; frame: number }[] {
    return this.rounds.flatMap((round) => round.desyncs);
  }
}

/** The host in seat 0 and one guest in seat 1. */
export class OnlinePair extends OnlineTable {
  constructor(setup: MatchSetup, seed: number, quality: LinkQuality) {
    super(setup, seed, quality, [0, 1]);
  }
}

/** A lobby in which only the host plays, so that a guest gets seat 1. */
export function hostAlone(game: GameChoice = { gameMode: "tetra", rulePreset: "modern" }): LobbySetup {
  const [host] = DEFAULT_LOBBY_SETUP.seats;
  return { ...DEFAULT_LOBBY_SETUP, seats: [{ ...host!, choices: { ...host!.choices, versus: game } }], scoring: { ...DEFAULT_SCORING } };
}

export interface Joined {
  guest: GuestRoom;
  ended: LeaveReason[];
  /** Their end of the first link, for sending what no guest would. */
  raw: Link;
  /** Breaks their newest connection. */
  cut(): void;
  /** Pulls their cable, or puts it back in. */
  silence(isSilent: boolean): void;
  /** Connects them anew, as the app does by itself. */
  back(): void;
  /** Characters that the host has sent them and that haven't arrived. */
  backlog(): number;
  /** How often they asked for a new connection. */
  cutOffs(): number;
}

/** A host and any number of guests, with a pretend connection each. Several `quality`s take turns. */
export class RoomTable {
  readonly host: HostRoom;
  readonly guests: GuestRoom[] = [];
  readonly hostStates: RoomState[] = [];
  /** The finished matches that each computer got a replay of. */
  readonly replays: PlayedMatch[][] = [[]];
  private readonly links: SimulatedLink[] = [];
  private seeds = 100;
  private tokens = 0;

  constructor(setup: Partial<LobbySetup> = {}, readonly quality: LinkQuality | readonly LinkQuality[] = { delay: 0, jitter: 0 }, cpuThreads?: CpuThreads) {
    this.host = new HostRoom({
      setup: { ...hostAlone(), ...setup }, code: "ABCD", randomSeed: () => this.seeds++, newToken: () => `secret ${this.tokens++}`, onState: (state) => this.hostStates.push(state),
      onReplay: (match) => this.replays[0]!.push(match),
      ...(cpuThreads ? { cpuThreads: () => cpuThreads } : {}),
    });
  }

  /** Connects somebody. `watches` asks for no seat, and `quality` is this guest's own connection. */
  join(how: string | { code?: string; watches?: boolean; quality?: LinkQuality } = {}, version?: number): Joined {
    const { code = "ABCD", watches = false, quality: own } = typeof how === "string" ? { code: how } : how;
    const quality = own ?? ("delay" in this.quality ? this.quality : this.quality[this.guests.length % this.quality.length]!);
    const connect = () => {
      const link = createSimulatedLink(quality, 7 + this.links.length);
      this.links.push(link);
      this.host.accept(link.ends[0]);
      return link;
    };
    let link = connect();
    let cutOffs = 0;
    const ended: LeaveReason[] = [];
    const replays: PlayedMatch[] = [];
    this.replays.push(replays);
    const guest = new GuestRoom({ link: link.ends[1], code, watches, onState: () => {}, onReplay: (match) => replays.push(match), onEnd: (reason) => ended.push(reason), onCutOff: () => cutOffs++, ...(version === undefined ? {} : { version }) });
    this.guests.push(guest);
    const back = () => {
      link = connect();
      guest.reconnect(link.ends[1]);
    };
    return { guest, ended, raw: link.ends[1], cut: () => link.cut(), silence: (isSilent) => link.silence(isSilent), backlog: () => link.backlog(1), back, cutOffs: () => cutOffs };
  }

  /** Time passes for the connections only. */
  wait(ticks = 1): void {
    for (let i = 0; i < ticks; i++) for (const link of this.links) link.tick();
  }

  /** Time passes for everyone. `buttons` are by seat of the round. */
  play(buttons: readonly (() => number)[], done: () => boolean, limit = 60 * 60 * 30): void {
    for (let i = 0; !done(); i++) {
      if (i > limit) throw new Error("It never happened");
      this.wait();
      for (const room of [this.host, ...this.guests]) room.tick((seat) => buttons[seat]!());
    }
  }

  /** Everyone at every computer is ready. */
  ready(): void {
    for (const room of [this.host, ...this.guests]) {
      room.state?.lobby.seats.forEach(({ player }, seat) => {
        if (player.kind === "local") room.act({ type: "ready", seat, ready: true });
      });
    }
    this.wait(60);
  }
}
