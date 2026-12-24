import { AttackShare, attackTable, boardKind, tableForNobody, UNIT, wholeUnits, type AttackAmounts, type AttackTable } from "./attack";
import { boardModule, type BoardSetup } from "./board";
import type { BoardView } from "./boardView";
import type { BoardEvent, SeatEvent } from "./events";
import {
  acceptGarbage, dropSpent, GARBAGE_SHAPES, inLandingOrder, piecesWaiting, takeGarbage, totalUnits, type GarbageDelivery, type WaitingGarbage,
} from "./garbage";
import { speedAt, strengthAt } from "./longRounds";
import type { MatchSetup } from "./match";
import { checksumPlain } from "./plainData";
import { createStream, type BoardSeeds, type RandomStream } from "./random";
import type { StackHeight } from "./targeting";
import { DEFAULT_TUNING, openerActions } from "./tuning";

/**
 * One player's board plus the garbage meant for it. A seat is a pure function of its rules, seeds,
 * own buttons and stamped garbage, so another computer can reproduce it from those alone.
 */
export interface SeatState {
  board: unknown;
  /** Delivered, but stamped for a frame that hasn't come yet. */
  scheduled: { units: number; frame: number; readyFrame: number; from?: number }[];
  waiting: WaitingGarbage[];
  garbageStream: RandomStream;
  /**
   * What scaling its attacks left over, in parts of a unit, for the next one. When the opponents' boards differ, only
   * the referee can scale what is sent, and keeps what that leaves over.
   */
  fraction: number;
  /** Pieces locked so far, or swaps in Panel, for opener protection. */
  placements: number;
  /** Round frame of the top-out, or -1. */
  toppedOutFrame: number;
}

/** What a seat needs to know about the match. Fixed for a round. */
export interface SeatRules {
  board: BoardSetup;
  /** The only opponent. Null with more of them, or alone. */
  soleOpponent: number | null;
  /** Per seat, how this seat's attacks count against that seat's board and the garbage from it. */
  tables: readonly AttackTable[];
  /** The same, by the kinds of its opponents' boards. */
  tablesByKind: Record<string, AttackTable>;
  /** Set when it is the same for every opponent. Then the seat knows what it sends, whoever gets it. Alone, too. */
  sharedTable: AttackTable | null;
  tableForNobody: AttackTable;
  /** The most units that land at once. */
  landingLimit: number;
  /** GDD 3.3: no limit in Panel vs Panel. */
  isUnlimited(garbage: WaitingGarbage): boolean;
  /** Placements, or swaps in Panel. */
  openerPlacements: number;
}

/** What a seat did on one frame that concerns others. */
export interface SeatReport {
  /** What is left of each attack after cancelling its own waiting garbage. */
  attacks: AttackAmounts[];
  toppedOut: boolean;
  /** At the end of the frame, for Eliminations. */
  stack: StackHeight;
}

export function seatRules(setup: MatchSetup, seat: number): SeatRules {
  const tuning = setup.tuning ?? DEFAULT_TUNING;
  const { board } = setup.seats[seat]!;
  const opponents = setup.seats.flatMap((_, other) => (other === seat ? [] : [other]));
  const tables = setup.seats.map((other) => attackTable(tuning, board.gameMode, other.board));
  const tablesByKind = Object.fromEntries(opponents.map((other) => [boardKind(setup.seats[other]!.board), tables[other]!]));
  const nobody = tableForNobody(tuning);
  const [first = nobody, ...rest] = Object.values(tablesByKind);
  return {
    board,
    soleOpponent: opponents.length === 1 ? opponents[0]! : null,
    tables,
    tablesByKind,
    sharedTable: rest.every((table) => table.sameGame === first.sameGame && table.strength === first.strength) ? first : null,
    tableForNobody: nobody,
    landingLimit: tuning.landingLimits[board.gameMode],
    isUnlimited: ({ from }) => board.gameMode === "panel" && from !== undefined && tables[from]?.sameGame === true,
    openerPlacements: openerActions(tuning, board.gameMode),
  };
}

export function createSeat(setup: BoardSetup, seeds: BoardSeeds): SeatState {
  return {
    board: boardModule(setup).create(setup, seeds),
    scheduled: [],
    waiting: [],
    garbageStream: createStream(seeds.garbage),
    fraction: 0,
    placements: 0,
    toppedOutFrame: -1,
  };
}

/** Who falls without their board being full, because they were kicked, lost or left. Stamped with the frame on which they fall. */
export interface OrderedElimination {
  seat: number;
  frame: number;
}

/** Takes the place of `stepSeat` on that frame, which the seat doesn't play. Someone who is out already stays so. */
export function eliminateSeat(seat: SeatState, frame: number, emit: (event: SeatEvent) => void): SeatReport {
  const toppedOut = seat.toppedOutFrame < 0;
  if (toppedOut) {
    seat.toppedOutFrame = frame;
    emit({ type: "toppedOut" });
  }
  return { attacks: [], toppedOut, stack: { rows: 0, of: 1 } };
}

/** Plays round frame `frame`. A topped-out seat stays as it was. */
export function stepSeat(
  seat: SeatState,
  rules: SeatRules,
  frame: number,
  buttons: number,
  emit: (event: SeatEvent) => void,
): SeatReport {
  const report: SeatReport = { attacks: [], toppedOut: false, stack: { rows: 0, of: 1 } };
  if (seat.toppedOutFrame >= 0) return report;
  if (seat.scheduled.length > 0) {
    for (const due of seat.scheduled) {
      if (due.frame === frame) acceptGarbage(seat.waiting, due.units, due.readyFrame, seat.garbageStream, due.from ?? rules.soleOpponent ?? undefined);
    }
    seat.scheduled = seat.scheduled.filter((later) => later.frame > frame);
  }
  const { board, landingLimit } = rules;
  boardModule(board).step(seat.board, buttons, {
    speed: speedAt(frame),
    emit(event) {
      emit(event);
      if (event.type === (board.gameMode === "panel" ? "panelsSwapped" : "pieceLocked")) seat.placements++;
      if (event.type === "toppedOut") {
        seat.toppedOutFrame = frame;
        report.toppedOut = true;
      }
      if (event.type === "attack") {
        const left = resolveAttack(seat, rules, frame, event, emit);
        if (left) report.attacks.push(left);
      }
    },
    takeGarbage: (exactly) => takeGarbage(seat.waiting, GARBAGE_SHAPES[board.gameMode], landingLimit, frame, exactly, rules.isUnlimited),
    garbageWaiting: () => seat.waiting.length > 0,
  });
  report.stack = boardModule(board).stackHeight(seat.board);
  return report;
}

/**
 * GDD 3.3: an attack is scaled, then cancels its sender's own waiting garbage, each piece by the table of the
 * board it came from. Returns what is left to send, or null.
 */
function resolveAttack(
  seat: SeatState,
  { tables, tablesByKind, sharedTable, tableForNobody, openerPlacements }: SeatRules,
  frame: number,
  attack: Extract<BoardEvent, { type: "attack" }>,
  emit: (event: SeatEvent) => void,
): AttackAmounts | null {
  const tableOf = ({ from }: WaitingGarbage) => (from === undefined ? undefined : tables[from]) ?? tableForNobody;
  const strike = () => new AttackShare(attack, strengthAt(frame), seat.fraction);
  const share = strike();
  let cancelled = share.cancel(seat.waiting, tableOf);
  const isSmaller = totalUnits(seat.waiting) > 0;
  // Opener protection: it cancels as much once more, and nothing is sent.
  if (isSmaller && seat.placements <= openerPlacements && openerPlacements > 0) cancelled += strike().cancel(seat.waiting, tableOf);
  dropSpent(seat.waiting);
  if (cancelled > 0) emit({ type: "garbageCancelled", units: cancelled });
  seat.fraction = share.fraction;
  if (isSmaller) return null;

  if (sharedTable) {
    const { units, fraction } = wholeUnits(share.amounts(sharedTable), seat.fraction);
    seat.fraction = fraction;
    const amounts = units.filter((part) => part > 0).map((part) => part * UNIT);
    return amounts.length > 0 ? mapTables(tablesByKind, () => amounts) : null;
  }
  // The fraction goes along, because it belongs to the next attack that is sent.
  seat.fraction = 0;
  return mapTables(tablesByKind, (table) => {
    const [first = 0, ...others] = share.amounts(table).filter((part) => part > 0);
    return [first + share.fraction, ...others];
  });
}

function mapTables(tables: Record<string, AttackTable>, amountsFor: (table: AttackTable) => number[]): AttackAmounts {
  return Object.fromEntries(Object.entries(tables).map(([kind, table]) => [kind, amountsFor(table)]));
}

/** Garbage takes effect on its stamped frame, which the seat hasn't played yet. */
export function scheduleGarbage(seat: SeatState, { units, frame, readyFrame = frame, from }: Omit<GarbageDelivery, "seat">): void {
  seat.scheduled.push({ units, frame, readyFrame, ...(from === undefined ? {} : { from }) });
}

/** Whose garbage waits for this seat or will reach it, each once. */
export function attackersOf({ waiting, scheduled }: SeatState): number[] {
  return [...new Set([...waiting, ...scheduled].flatMap(({ from }) => (from === undefined ? [] : [from])))].sort((a, b) => a - b);
}

/**
 * For comparing a board between computers. Garbage stamped for a later frame is left out, because computers may hear
 * of it at different times. So is the sender between two players, since there is only one it can be.
 */
export function seatChecksum(seat: SeatState, rules: SeatRules): number {
  return checksumPlain(comparableSeat(seat, rules));
}

export function comparableSeat(seat: SeatState, { soleOpponent }: SeatRules): SeatState {
  const waiting = soleOpponent === null ? seat.waiting : seat.waiting.map(({ units, roll, readyFrame }) => ({ units, roll, readyFrame }));
  return { ...seat, waiting, scheduled: [] };
}

/** `frame` is the next one to be played. */
export function viewSeat(seat: SeatState, { board: setup, landingLimit }: SeatRules, frame: number): BoardView {
  const module = boardModule(setup);
  const alive = seat.toppedOutFrame < 0;
  // Nothing lands on a board that is out any more.
  const incoming = !alive ? [] : module.incoming?.(seat.board, inLandingOrder(seat.waiting, frame), landingLimit, frame)
    ?? piecesWaiting(seat.waiting, GARBAGE_SHAPES[setup.gameMode], frame).map((piece) => ({ ...piece, shape: module.garbageShape(piece) }));
  return {
    gameMode: setup.gameMode,
    rulePreset: setup.gameMode === "fusion" ? null : setup.rulePreset,
    ...module.view(seat.board, setup),
    waitingGarbage: alive ? totalUnits(seat.waiting) : 0,
    incoming: incoming.map(({ units, readyFrame, shape }) => ({ units, onTheWay: readyFrame > frame, shape })),
    alive,
  };
}
