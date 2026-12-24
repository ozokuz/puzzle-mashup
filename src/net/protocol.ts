import { ALL_BUTTONS } from "../core/buttons";
import { GAME_MODES, type GameMode, type RulePreset } from "../core/gameModes";

/**
 * Both computers must have the same one. Raise it when a message changes, and also when the rules of any
 * game do: computers that play by different rules end up with different boards. New garbage defaults count too,
 * because an older version refuses percentages that it doesn't offer and would play with its own.
 */
export const PROTOCOL_VERSION = 16;

/** Longer messages are refused unread. */
export const MAX_MESSAGE_LENGTH = 64 * 1024;
/** Frames in one `inputs` message. */
export const MAX_INPUT_FRAMES = 60;
export const MAX_CODE_LENGTH = 12;

const MAX_FRAME = 60 * 60 * 60 * 24;
const UINT32 = 0xffff_ffff;

type Check<T> = (value: unknown) => value is T;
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

const seat = integer(0, 98);
const frame = integer(0, MAX_FRAME);
/** Counts every round played in the room, so messages from an earlier one can be told apart. */
const round = integer(1, UINT32);

const BOTH_WAYS = {
  /**
   * What a seat did on consecutive frames, from the computer that plays it. `garbage` says, per frame,
   * how many of the host's deliveries took effect at its start. `lead` is how many frames the sender's
   * own seat is ahead of the newest one it knows of the other's.
   */
  inputs: {
    round, seat, from: frame,
    buttons: list(integer(0, ALL_BUTTONS), 1, MAX_INPUT_FRAMES),
    garbage: list(integer(0, 1000), 1, MAX_INPUT_FRAMES),
    lead: integer(-MAX_FRAME, MAX_FRAME),
  },
  /** A seat's board after `frame` frames, to find boards that fell out of step. */
  checksum: { round, seat, frame, value: integer(0, UINT32) },
};

const FROM_GUEST = {
  ...BOTH_WAYS,
  /** Always the first message. Must stay readable for every later version, so that it can say why it refuses. */
  hello: { version: integer(0, UINT32), code: text(MAX_CODE_LENGTH) },
  choose: { gameMode: oneOf<GameMode>(...GAME_MODES), rulePreset: oneOf<RulePreset>("classic", "modern") },
  /** The same in a Fusion match. */
  chooseFusion: { games: list(oneOf<GameMode>(...GAME_MODES), 2, GAME_MODES.length) },
  /** `setup` is the checksum of the setup the guest saw. Agreeing to an older one doesn't count. */
  ready: { ready: flag, setup: integer(0, UINT32) },
  /** The guest's copy of the host's board differed from its checksum at `frame`. Asks for `state`. */
  outOfStep: { round, seat, frame },
  /** Asks the host, who answers everyone with `paused`. */
  pause: { paused: flag },
};

const FROM_HOST = {
  ...BOTH_WAYS,
  refused: { reason: oneOf("version", "code", "full") },
  /** The room is in the lobby, and this is how it looks. The first one means the guest is in. */
  lobby: { setup: object, ready: list(flag, 2, 2) },
  /** Play this round of the match with this seed. Number 1 begins a match. */
  round: { round, matchSeed: integer(0, UINT32), number: integer(1, 1000) },
  /** Garbage in the order the host decided. It takes effect at `frame`, or at once if that has been played. */
  garbage: { round, seat, units: integer(1, 1_000_000), frame, readyFrame: frame },
  /** A seat's whole board after `frame` frames. Sent only when the two copies of it differed. */
  state: { round, seat, frame, state: object },
  paused: { round, paused: flag, by: seat },
  /** Everyone who played, best first and in groups that share a position. */
  roundOver: { round, finish: list(list(seat, 1, 99), 1, 99) },
};

export type GuestMessage = MessageOf<typeof FROM_GUEST>;
export type HostMessage = MessageOf<typeof FROM_HOST>;
/** What the two copies of a round tell each other. */
export type RoundMessage =
  | Extract<HostMessage, { type: "inputs" | "checksum" | "garbage" | "state" | "roundOver" }>
  | Extract<GuestMessage, { type: "outOfStep" }>;
export type RefusalReason = Extract<HostMessage, { type: "refused" }>["reason"];

/** Null for anything that isn't a well-formed message. Unknown fields are dropped. */
function read<T>(shapes: Record<string, Shape>, raw: string): T | null {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_LENGTH) return null;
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
    if (!check(source[name])) return null;
    message[name] = source[name];
  }
  return message as T;
}

export const readGuestMessage = (raw: string): GuestMessage | null => read(FROM_GUEST, raw);
export const readHostMessage = (raw: string): HostMessage | null => read(FROM_HOST, raw);
