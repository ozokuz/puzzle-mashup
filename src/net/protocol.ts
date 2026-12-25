import { ALL_BUTTONS } from "../core/buttons";
import { isHandling, type Handling } from "../core/handling";
import { MAX_SEATS } from "../core/match";
import { MAX_LOCAL_PLAYERS } from "../core/room/lobby";
import type { TargetingChoice } from "../core/targeting";
import { GAME_MODES, RULE_PRESETS, type GameMode, type RulePreset } from "../core/gameModes";
import { SWAP_BOARDS } from "../core/swap";

/**
 * Both computers must have the same one. Raise it when a message changes, and also when the rules of any
 * game do: computers that play by different rules end up with different boards. New garbage defaults count too,
 * because an older version refuses percentages that it doesn't offer and would play with its own.
 * When it is the rules, raise `RULES_VERSION` in core/replay/replay.ts too.
 */
export const PROTOCOL_VERSION = 41;

/** Longer messages from the host are refused unread. The longest are the setup of a full lobby and a whole board. */
export const MAX_MESSAGE_LENGTH = 256 * 1024;
/** The same for a guest, who never has much to say. */
export const MAX_GUEST_MESSAGE_LENGTH = 8 * 1024;
/** A recording is sent in parts of at most this many characters. Nearly all rounds of a few players fit in one. */
export const RECORDING_PART_LENGTH = 32 * 1024;
/** More than any round takes. */
export const MAX_RECORDING_PARTS = 1000;
/** Frames in one `play` message from a guest. */
export const MAX_INPUT_FRAMES = 60;
export const MAX_CODE_LENGTH = 12;
/** Guests' computers in one room: 99 with a player each, and as many that only watch. */
export const MAX_GUESTS = 198;

const MAX_FRAME = 60 * 60 * 60 * 24;
const UINT32 = 0xffff_ffff;

type Check<T> = ((value: unknown) => value is T) & { ifMissing?: () => T };
type Shape = Record<string, Check<any>>;
type Fields<S extends Shape> = { [K in keyof S]: S[K] extends Check<infer T> ? T : never };
type MessageOf<T extends Record<string, Shape>> = { [K in keyof T]: { type: K } & Fields<T[K]> }[keyof T];

const integer = (min: number, max: number): Check<number> => (v): v is number => Number.isSafeInteger(v) && Number(v) >= min && Number(v) <= max;
const text = (max: number): Check<string> => (v): v is string => typeof v === "string" && v.length <= max;
const oneOf = <T extends string>(...values: T[]): Check<T> => (v): v is T => values.includes(v as T);
const list = <T>(item: Check<T>, min: number, max: number): Check<T[]> => (v): v is T[] =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(item);
const flag: Check<boolean> = (v): v is boolean => typeof v === "boolean";
const object: Check<object> = (v): v is object => v !== null && typeof v === "object" && !Array.isArray(v);

/** False if it is left out. */
const optionalFlag: Check<boolean> = Object.assign((v: unknown): v is boolean => flag(v), { ifMissing: () => false });
/** True with the first message to a guest that shows what came of its latest request about the lobby. Each gets one answer. */
const answered = optionalFlag;
/** A list that is left out while it is empty. */
const sparse = <T>(item: Check<T>, max: number): Check<T[]> => Object.assign((v: unknown): v is T[] => list(item, 0, max)(v), { ifMissing: () => [] });
/** Null, or left out. */
const maybe = <T>(item: Check<T>): Check<T | null> => Object.assign((v: unknown): v is T | null => v === null || item(v), { ifMissing: () => null });
/** Fields in a fixed order, without their names. */
const row = <T extends unknown[]>(...checks: { [K in keyof T]: Check<T[K]> }): Check<T> => (v): v is T =>
  Array.isArray(v) && v.length === checks.length && checks.every((check, i) => check(v[i]));

const seat = integer(0, MAX_SEATS - 1);
const frame = integer(0, MAX_FRAME);
/** Counts every round played in the room, so messages from an earlier one can be told apart. */
const round = integer(1, UINT32);
/** Which of the people at the guest's computer. Seats would shift when someone else's is removed. */
const player = integer(0, MAX_LOCAL_PLAYERS - 1);
const checksum = integer(0, UINT32);
/** A word or a seat. `isTargetingChoice` says whether the seat can make it. */
const choice: Check<TargetingChoice> = (v): v is TargetingChoice => text(20)(v) || seat(v);

/** A seat, and then what it did, as `inputCode.ts` writes it. */
const inputs = (max: number): Check<[seat: number, ...code: number[]]> => {
  const numbers = list(integer(-1000, Math.max(ALL_BUTTONS, MAX_SEATS)), 3, max);
  return (v): v is [number, ...number[]] => numbers(v) && seat(v[0]);
};

const units = integer(1, 1_000_000);
const board = integer(0, SWAP_BOARDS.most - 1);
/** The attack's units, its growth, and its pieces for a board with the sender's own game, if those differ. */
const attack = list(integer(1, 100_000_000), 2, 100);

/** Garbage on its way: whose, how much, and the first frames on which it counts and can land. The last three are there in Swap only, where the receiver's board works out what it comes to. */
export type GarbageRow = [
  to: number, from: number, units: number, frame: number, readyFrame: number,
  ...inSwap: [] | [fromBoard: number, forBoard: number, attack: number[]],
];
const plainGarbage = row<[number, number, number, number, number]>(seat, seat, units, frame, frame);
const swapGarbage = row<[number, number, number, number, number, number, number, number[]]>(seat, seat, units, frame, frame, board, board, attack);
const garbage = sparse<GarbageRow>((v): v is GarbageRow => plainGarbage(v) || swapGarbage(v), 10_000);

/** The seat's board after everything else in the message, to find boards that fell out of step. */
const checks = sparse(row<[seat: number, value: number]>(seat, checksum), MAX_SEATS);

/** What only the host and one guest's computer know. It is never shown, logged or sent to anyone else. */
const token = text(64);

/** Of everyone in the match, by seat of the lobby. Null for a CPU. The same in every round of it. */
const seatHandling = list<Handling | null>((v): v is Handling | null => v === null || isHandling(v), 1, MAX_SEATS);

/** Seats of the lobby whose players are out of the match for good. */
const outOfMatch = list(seat, 0, MAX_SEATS);
const absent = list(integer(1, MAX_GUESTS), 0, MAX_GUESTS);
/** Why play stands still, if it does. */
const PAUSE = {
  /** The seat of the lobby that paused, `NO_SEAT` for a host who has none, or null. */
  pausedBy: maybe(integer(-1, MAX_SEATS - 1)),
  /** Somebody was lost, and play hasn't gone on since. */
  interrupted: flag,
  /** It took so long that only the host can resume. */
  needsHost: flag,
  /** Seconds until play goes on by itself. */
  countdown: maybe(integer(1, 10)),
};

const FROM_GUEST = {
  /**
   * Always the first message. Must stay readable for every later version, so that it can say why it refuses.
   * With the token from `welcome` a computer that lost its connection gets its seats back. `watches` asks for no seat.
   */
  hello: { version: integer(0, UINT32), code: text(MAX_CODE_LENGTH), token: maybe(token), watches: optionalFlag },
  /** One more person at the guest's computer wants to play. Also the first one, if it only watched until now. */
  addPlayer: {},
  /** After the last one the guest goes on watching. */
  removePlayer: { player },
  choose: { player, gameMode: oneOf<GameMode>(...GAME_MODES), rulePreset: oneOf<RulePreset>(...RULE_PRESETS) },
  /** The same in a Fusion match. */
  chooseFusion: { player, games: list(oneOf<GameMode>(...GAME_MODES), 2, GAME_MODES.length) },
  /** The same in a Swap match, in the order they take turns. */
  chooseSwap: {
    player, boards: list(row<[gameMode: GameMode, rulePreset: RulePreset]>(oneOf<GameMode>(...GAME_MODES), oneOf<RulePreset>(...RULE_PRESETS)), SWAP_BOARDS.least, SWAP_BOARDS.most),
  },
  /** `setup` is the checksum of the setup the guest saw. Agreeing to an older one doesn't count. */
  ready: { player, ready: flag, setup: checksum },
  /** How the people at the guest's computer want to play, by their number there. Sent on entering and whenever it changes. Counts from the next match on. */
  handling: { handling: list(isHandling, 0, MAX_LOCAL_PLAYERS) },
  /** Asks the host, who answers everyone with `paused`. */
  pause: { player, paused: flag },
  /**
   * What the guest's seats did on `frames` frames in a row, starting with `from`. `knows` is how many frames the
   * host had played, as far as the guest had heard when it played the last of these. So it also shows which garbage had arrived.
   */
  play: {
    round, from: frame, frames: integer(1, MAX_INPUT_FRAMES), knows: frame,
    inputs: list(inputs(1 + 3 * MAX_INPUT_FRAMES), 1, MAX_LOCAL_PLAYERS),
    targeting: sparse(row<[seat: number, frame: number, choice: TargetingChoice]>(seat, frame, choice), MAX_LOCAL_PLAYERS * MAX_INPUT_FRAMES),
    checks,
  },
  /** Asks for one part of a finished round's recording. It asks for the next one when this has arrived, so nothing piles up. */
  wantRecording: { round, part: integer(0, MAX_RECORDING_PARTS - 1) },
  /** The people here have left the room. All that still follows is `wantRecording`, and then the guest closes the connection. */
  leaving: {},
  /** The guest's copy of a board differed from the host's checksum at `frame`. Asks for `state`. */
  outOfStep: { round, seat, frame },
};

const FROM_HOST = {
  refused: { reason: oneOf("version", "code", "full", "token") },
  /** The guest is in, and this is the number of their computer. `lobby` follows, or during a match `match`. */
  welcome: { computer: integer(1, MAX_GUESTS), token },
  /** The guests' computers that have lost their connection and can come back. */
  absent: { computers: absent },
  /** Everyone who was kicked from this match or has left it. Comes before the round's end that it may lead to. */
  outOfMatch: { round, seats: outOfMatch },
  /**
   * For a computer that enters during a match: the room as it was when this round began, and how it stands now. One
   * `state` for each seat follows, then a first `play`, and `roundOver` if the round has ended.
   */
  match: { setup: object, ready: list(flag, 0, MAX_SEATS), round, series: object, handling: seatHandling, absent, outOfMatch, ...PAUSE },
  /** The room is in the lobby, and this is how it looks. */
  lobby: { setup: object, ready: list(flag, 0, MAX_SEATS), answered },
  /** Only readiness has changed. */
  ready: { ready: list(flag, 0, MAX_SEATS), answered },
  /** A request about the lobby changed nothing. */
  unchanged: {},
  /** The host has removed the last player of this guest. */
  removed: {},
  /** Play this round of the match with this seed. Number 1 begins a match. */
  round: { round, matchSeed: checksum, number: integer(1, 1000), handling: seatHandling },
  /**
   * Everything that has happened since the last one, in one message for each guest. It counts in this order:
   * garbage as the host decided it, which takes effect at `frame` or at once if that has been played; what every
   * seat but the guest's own did; who fell by order, on the frame after those; who is out; and who aims at whom, where that changed.
   */
  play: {
    round,
    /** How many frames the host has played, and how many it has had from this guest. */
    clock: frame, heard: frame,
    garbage,
    inputs: sparse(inputs(4000), MAX_SEATS),
    eliminate: sparse(row<[seat: number, frame: number]>(seat, frame), MAX_SEATS),
    out: sparse(seat, MAX_SEATS),
    targets: sparse(row<[seat: number, target: number]>(seat, integer(-1, MAX_SEATS - 1)), MAX_SEATS),
    choices: sparse(row<[seat: number, choice: TargetingChoice]>(seat, choice), MAX_SEATS),
    checks,
  },
  /**
   * A seat's whole board after `frame` frames. Sent when the two copies of it differed, and after `match`. Only then
   * does it have `pending`: garbage that the host has sent and the seat hasn't let in.
   */
  state: { round, seat, frame, state: object, pending: garbage },
  /** Whenever any of it changes. */
  paused: { round, ...PAUSE },
  /** The answer to `wantRecording`: a piece of a `RoundRecording` as JSON. No `parts` means that the host doesn't have it any more. */
  recording: { round, part: integer(0, MAX_RECORDING_PARTS - 1), parts: integer(0, MAX_RECORDING_PARTS), text: text(RECORDING_PART_LENGTH) },
  /** The host has closed the room. It still answers `wantRecording`, until the guest closes the connection. */
  closing: {},
  /** Everyone who played, best first and in groups that share a position. */
  roundOver: { round, finish: list(list(seat, 1, MAX_SEATS), 1, MAX_SEATS) },
};

export type GuestMessage = MessageOf<typeof FROM_GUEST>;
export type HostMessage = MessageOf<typeof FROM_HOST>;
/** What the copies of a round tell each other. Only the host sends `HostRoundMessage`s. */
export type HostRoundMessage = Extract<HostMessage, { type: "play" | "state" | "roundOver" }>;
export type GuestRoundMessage = Extract<GuestMessage, { type: "play" | "outOfStep" }>;
export type RefusalReason = Extract<HostMessage, { type: "refused" }>["reason"];

/** Null for anything that isn't a well-formed message. Unknown fields are dropped. */
function read<T>(shapes: Record<string, Shape>, raw: string, longest: number): T | null {
  if (typeof raw !== "string" || raw.length > longest) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!object(value)) return null;
  const source = value as Record<string, unknown>;
  if (typeof source.type !== "string" || !Object.hasOwn(shapes, source.type)) return null;
  const message: Record<string, unknown> = { type: source.type };
  for (const [name, check] of Object.entries(shapes[source.type]!)) {
    const value = source[name] ?? check.ifMissing?.();
    if (!check(value)) return null;
    message[name] = value;
  }
  return message as T;
}

export const readGuestMessage = (raw: string): GuestMessage | null => read(FROM_GUEST, raw, MAX_GUEST_MESSAGE_LENGTH);
export const readHostMessage = (raw: string): HostMessage | null => read(FROM_HOST, raw, MAX_MESSAGE_LENGTH);

/** The other way. `play` leaves out its empty lists, and most of them are. */
export function writeMessage(message: GuestMessage | HostMessage): string {
  if (message.type !== "play") return JSON.stringify(message);
  return JSON.stringify(Object.fromEntries(Object.entries(message).filter(([, value]) => !Array.isArray(value) || value.length > 0)));
}
