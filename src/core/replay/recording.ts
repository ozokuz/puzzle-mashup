import type { BoardSetup, GameBoardSetup, PreparedBoard } from "../board";
import { isHandling } from "../handling";
import { createMatch, MATCH_TYPES, MAX_SEATS, type LateGarbage, type MatchSetup, type SeatSetup } from "../match";
import { checksumPlain, fields } from "../plainData";
import { readFusionBoard } from "../room/lobby";
import { readGame } from "../room/swapChoice";
import type { OrderedElimination } from "../seat";
import { isTargetingChoice, type TargetingInput } from "../targeting";
import { DEFAULT_TUNING, readTuning } from "../tuning";
import { readRuns, RunWriter } from "./runs";

/**
 * Everything that made a round go the way it went. `ReplayRound` plays it again. Only what counted is in here: online
 * that is what the host judged, whoever was lost, late or gone. CPUs' buttons are here like anyone else's.
 */
export interface RoundRecording {
  /** With seats only for those who played the round. */
  setup: MatchSetup;
  seed: number;
  /** How many frames were played. */
  frames: number;
  /** One text of runs per seat. See `runs.ts`. */
  inputs: string[];
  targeting: TargetingInput[];
  eliminations: OrderedElimination[];
  /** Online only: garbage that got to a receiver who had played on by then. */
  late: LateGarbage[];
}

/** Takes down a round while it is played. Online, seats can be apart by some frames, so each has its own count. */
export class RoundRecorder {
  private readonly runs: RunWriter[];
  private readonly targeting: TargetingInput[] = [];
  private readonly eliminations: OrderedElimination[] = [];
  private readonly late: LateGarbage[] = [];

  constructor(
    private readonly setup: MatchSetup,
    private readonly seed: number,
  ) {
    this.runs = setup.seats.map(() => new RunWriter());
  }

  /** The seat's next frame. Also those of a seat that is out, or on which it falls. */
  play(seat: number, buttons: number): void {
    this.runs[seat]!.add(buttons);
  }

  target({ seat, frame, choice }: TargetingInput): void {
    this.targeting.push({ seat, frame, choice });
  }

  eliminate({ seat, frame }: OrderedElimination): void {
    this.eliminations.push({ seat, frame });
  }

  /** What was sent to a seat on `frame` took effect on the frame `arrives`. Nothing to note if that is the next one. */
  garbage({ seat, frame, arrives }: LateGarbage): void {
    const last = this.late.findLast((own) => own.seat === seat);
    if (arrives > frame + 1 && last?.frame !== frame) this.late.push({ seat, frame, arrives });
  }

  /** `frames` is how many it took to decide the round. What some seats played beyond that is left out. */
  finish(frames: number): RoundRecording {
    const inTime = (input: { frame: number }) => input.frame < frames;
    return {
      // Written out, so that new defaults change nothing here.
      setup: { tuning: DEFAULT_TUNING, ...this.setup }, seed: this.seed >>> 0, frames, inputs: this.runs.map((runs) => runs.text(frames)),
      targeting: this.targeting.filter(inTime), eliminations: this.eliminations.filter(inTime), late: this.late.filter(inTime),
    };
  }
}

const isCount = (value: unknown, below = Number.MAX_SAFE_INTEGER): value is number => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) < below;

/** Reads a recording from untrusted JSON. Null unless all of it can be played. */
export function readRecording(raw: unknown): RoundRecording | null {
  const { setup: rawSetup, seed, frames, inputs, targeting, eliminations, late } = fields(raw);
  const setup = readSetup(rawSetup);
  if (!setup || !isCount(seed, 2 ** 32) || !isCount(frames) || frames === 0) return null;
  const seats = setup.seats.length;
  if (!Array.isArray(inputs) || inputs.length !== seats) return null;
  if (!inputs.every((text): text is string => typeof text === "string" && (readRuns(text)?.frames ?? Infinity) <= frames)) return null;
  const taken = new Set<string>();
  /** Each has a seat and a frame of the round, and no seat has two of a kind on one frame. */
  const list = <T extends { seat: number; frame: number }>(all: unknown, read: (entry: Record<string, unknown>, seat: number, frame: number) => T | null): T[] | null => {
    if (!Array.isArray(all)) return null;
    taken.clear();
    const known: T[] = [];
    for (const entry of all) {
      const { seat, frame } = fields(entry);
      const own = isCount(seat, seats) && isCount(frame, frames) && !taken.has(`${seat} ${frame}`) ? read(fields(entry), seat, frame) : null;
      if (!own) return null;
      taken.add(`${own.seat} ${own.frame}`);
      known.push(own);
    }
    return known;
  };
  const known = {
    targeting: list(targeting, ({ choice }, seat, frame) => (isTargetingChoice(choice, seat, seats) ? { seat, frame, choice } : null)),
    eliminations: list(eliminations, (_, seat, frame) => ({ seat, frame })),
    late: list(late, ({ arrives }, seat, frame) => (isCount(arrives) && arrives > frame ? { seat, frame, arrives } : null)),
  };
  if (!known.targeting || !known.eliminations || !known.late) return null;
  return { setup, seed, frames, inputs, targeting: known.targeting, eliminations: known.eliminations, late: known.late };
}

function readSetup(raw: unknown): MatchSetup | null {
  const { matchType, seats, swapFrames, tuning } = fields(raw);
  const type = MATCH_TYPES.find((own) => own === matchType);
  if (!type || !Array.isArray(seats) || seats.length < 1 || seats.length > MAX_SEATS) return null;
  const known: SeatSetup[] = [];
  for (const seat of seats) {
    const { board: rawBoard, otherBoards, handling } = fields(seat);
    const board = readBoard(rawBoard);
    const others = Array.isArray(otherBoards) ? otherBoards.map(readBoard) : [];
    if (!board || others.some((own) => !own) || (handling !== undefined && !isHandling(handling))) return null;
    known.push({ board, ...(otherBoards !== undefined && { otherBoards: others as GameBoardSetup[] }), ...(handling !== undefined && { handling }) });
  }
  const setup: MatchSetup = { matchType: type, seats: known, ...(swapFrames !== undefined && { swapFrames: swapFrames as number }), ...(tuning !== undefined && { tuning: readTuning(tuning) }) };
  try {
    // It would play with other percentages than the ones it was recorded with.
    if (tuning !== undefined && checksumPlain(tuning) !== checksumPlain(setup.tuning)) return null;
    createMatch(setup, 0);
    return setup;
  } catch {
    return null;
  }
}

/** A board that somebody could choose, or a prepared one. */
function readBoard(raw: unknown): BoardSetup | null {
  const board = readGame(raw) ?? readFusionBoard(raw);
  const { start } = fields(raw);
  if (!board || start === undefined) return board ? { ...board } : null;
  const { rows, pieces } = fields(start);
  if (!Array.isArray(rows) || !rows.every((row) => typeof row === "string") || (pieces !== undefined && typeof pieces !== "string")) return null;
  const prepared: PreparedBoard = { rows, ...(pieces !== undefined && { pieces }) };
  return { ...board, start: prepared };
}
