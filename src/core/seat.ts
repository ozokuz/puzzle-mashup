import { AttackShare, attackTable, boardKind, tableForNobody, UNIT, wholeUnits, type AttackAmounts, type AttackTable } from "./attack";
import { boardModule, type BoardContext, type BoardSetup } from "./board";
import type { BoardView, SwapView } from "./boardView";
import { Button } from "./buttons";
import type { BoardEvent, SeatEvent } from "./events";
import {
  acceptGarbage, dropSpent, GARBAGE_SHAPES, inLandingOrder, originOf, piecesWaiting, takeGarbage, totalUnits, type GarbageDelivery,
  type GarbageOrigin, type SentAttack, type WaitingGarbage,
} from "./garbage";
import { FrameHandling, newHandlingState, type Handling, type HandlingState } from "./handling";
import { speedAt, strengthAt } from "./longRounds";
import type { MatchSetup, SeatSetup } from "./match";
import { checksumPlain } from "./plainData";
import { createStream, type BoardSeeds, type RandomStream } from "./random";
import { activeBoard, boardsOf, comboFramesLeft, countClear, noCombo, swapTo, type SwapCombo, type SwapState } from "./swap";
import { isOnlyFraction, measureGarbage, piecesInSwap, takeInSwap } from "./swapGarbage";
import { countEvent, countFrame, newTally, statsOf, type RoundStats, type RoundTally } from "./roundStats";
import type { StackHeight } from "./targeting";
import { DEFAULT_TUNING, openerActions } from "./tuning";

/**
 * One player's board plus the garbage meant for it, and in Swap all their boards. A seat is a pure function of its rules, seeds,
 * own buttons and stamped garbage, so another computer can reproduce it from those alone.
 */
export interface SeatState {
  /** In Swap, the active one. */
  board: unknown;
  /** Only in Swap. */
  swap?: SwapState;
  /** Only for a player with their own handling. */
  handling?: HandlingState;
  /** Delivered, but stamped for a frame that hasn't come yet. */
  scheduled: (Omit<GarbageDelivery, "seat"> & { readyFrame: number })[];
  waiting: WaitingGarbage[];
  garbageStream: RandomStream;
  /**
   * What scaling its attacks left over, in parts of a unit, for the next one. When the opponents' boards differ, only
   * the referee can scale what is sent, and keeps what that leaves over.
   */
  fraction: number;
  /**
   * Pieces locked so far, or swaps in Panel, for opener protection. In Swap over all boards, by
   * `BoardRules.openerShare`.
   */
  placements: number;
  /** Round frame of the top-out, or -1. */
  toppedOutFrame: number;
  /** For the HUD. Not in the checksum. */
  tally: RoundTally;
}

/** What a seat needs to know about the match. Fixed for a round. */
export interface SeatRules {
  /** One, or in Swap all of the player's boards in their order. */
  boards: BoardRules[];
  /** Only in Swap. */
  swapFrames: number | undefined;
  /** The only opponent. Null with more of them, or alone. */
  soleOpponent: number | null;
  /** The player's own. Null goes by the times of each game's rules. */
  handling: Handling | null;
}

/** The same for one of the seat's boards. */
export interface BoardRules {
  board: BoardSetup;
  /** How garbage from there counts for this board. */
  incomingTable(origin: GarbageOrigin): AttackTable;
  /** How this board's attacks count against the garbage from there. */
  tableOf(origin: GarbageOrigin): AttackTable;
  /** The same, by the kinds of all boards that an opponent has. */
  tablesByKind: Record<string, AttackTable>;
  /** Set when it is the same for all of them. Then the seat knows what it sends, whoever gets it. Alone, too. */
  sharedTable: AttackTable | null;
  /** The most units that land at once. */
  landingLimit: number;
  /** GDD 3.3: no limit in Panel vs Panel. */
  isUnlimited(garbage: WaitingGarbage): boolean;
  /** Opener protection lasts until `placements` is above this. */
  openerLimit: number;
  /** What one placement, or swap in Panel, adds to it. 1 without Swap. */
  openerShare: number;
}

/** What a seat did on one frame that concerns others. */
export interface SeatReport {
  /** What is left of each attack after cancelling its own waiting garbage. */
  attacks: SeatAttack[];
  toppedOut: boolean;
  /** At the end of the frame, for Eliminations. */
  stack: StackHeight;
}

export interface SeatAttack {
  /** Which of the seat's boards it came from. 0 for the only one. */
  board: number;
  amounts: AttackAmounts;
  /** All of it, before cancelling. */
  attack: SentAttack;
}

export function seatRules(setup: MatchSetup, seat: number): SeatRules {
  const tuning = setup.tuning ?? DEFAULT_TUNING;
  const kinds = setup.seats.map((other) => boardsOf(other).map(boardKind));
  const opponents = setup.seats.flatMap((_, other) => (other === seat ? [] : [other]));
  const nobody = tableForNobody(tuning);
  const senderOf = ({ from, fromBoard = 0 }: GarbageOrigin) => (from === undefined ? undefined : boardsOf(setup.seats[from]!)[fromBoard]);
  const { openerPlacements } = tuning;
  const openerSwaps = openerActions(tuning, "panel");
  const openerRules = (game: BoardSetup["gameMode"]) => {
    if (setup.swapFrames === undefined) return { openerLimit: openerActions(tuning, game), openerShare: 1 };
    // So that all of the placements use up as much as all of the swaps, in whole numbers.
    return { openerLimit: openerPlacements * openerSwaps, openerShare: game === "panel" ? openerPlacements : openerSwaps };
  };
  const boardRules = (board: BoardSetup): BoardRules => {
    const tables = Object.fromEntries(setup.seats.flatMap(boardsOf).map((other) => [boardKind(other), attackTable(tuning, board.gameMode, other)]));
    const tablesByKind = Object.fromEntries(opponents.flatMap((other) => kinds[other]!.map((kind) => [kind, tables[kind]!])));
    const tableOf = ({ from, fromBoard = 0 }: GarbageOrigin) => (from === undefined ? undefined : tables[kinds[from]?.[fromBoard] ?? ""]) ?? nobody;
    const [first = nobody, ...rest] = Object.values(tablesByKind);
    return {
      board,
      incomingTable: (origin) => {
        const sender = senderOf(origin);
        return sender ? attackTable(tuning, sender.gameMode, board) : nobody;
      },
      tableOf,
      tablesByKind,
      sharedTable: rest.every((table) => table.sameGame === first.sameGame && table.strength === first.strength) ? first : null,
      landingLimit: tuning.landingLimits[board.gameMode],
      isUnlimited: (garbage) => board.gameMode === "panel" && tableOf(garbage).sameGame,
      ...openerRules(board.gameMode),
    };
  };
  return {
    boards: boardsOf(setup.seats[seat]!).map(boardRules),
    swapFrames: setup.swapFrames,
    soleOpponent: opponents.length === 1 ? opponents[0]! : null,
    handling: setup.seats[seat]!.handling ?? null,
  };
}

export function createSeat(setup: SeatSetup, seeds: BoardSeeds): SeatState {
  const [board, ...others] = boardsOf(setup).map((each) => boardModule(each).create(each, seeds));
  return {
    board,
    ...(setup.otherBoards && { swap: { active: 0, left: [null, ...others.map((state) => ({ state, touched: false, busy: false }))], touched: false, ignored: 0, combo: noCombo(others.length + 1) } }),
    ...(setup.handling && { handling: newHandlingState() }),
    scheduled: [],
    waiting: [],
    garbageStream: createStream(seeds.garbage),
    fraction: 0,
    placements: 0,
    toppedOutFrame: -1,
    tally: newTally(),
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
    const defaultOrigin = rules.soleOpponent === null ? {} : { from: rules.soleOpponent };
    for (const due of seat.scheduled) {
      if (due.frame !== frame) continue;
      acceptGarbage(seat.waiting, due.units, due.readyFrame, seat.garbageStream, { ...defaultOrigin, ...originOf(due) });
    }
    seat.scheduled = seat.scheduled.filter((later) => later.frame > frame);
  }
  const { swap } = seat;
  const handling = rules.handling && seat.handling ? new FrameHandling(rules.handling, seat.handling, buttons) : null;
  if (!swap) {
    countFrame(seat.tally, rules.boards[0]!.board.gameMode);
    stepBoard(seat, seat.board, rules.boards, 0, frame, buttons, null, handling, emit, report);
    report.stack = boardModule(rules.boards[0]!.board).stackHeight(seat.board);
    return report;
  }

  const next = activeBoard(rules.swapFrames, rules.boards.length, frame);
  const isNew = next !== swap.active || seat.waiting.some(({ left }) => left === undefined);
  countFrame(seat.tally, rules.boards[next]!.board.gameMode);
  if (next !== swap.active) {
    seat.board = swapTo(swap, next, seat.board);
    emit({ type: "swapped", board: next });
  }
  if (isNew) measureGarbage(seat.waiting, rules.boards, next);
  swap.ignored &= buttons;
  swap.touched = stepBoard(seat, seat.board, rules.boards, next, frame, buttons & ~swap.ignored, null, handling, emit, report, swap.touched);
  for (const [i, left] of swap.left.entries()) {
    if (!left?.busy) continue;
    const { board } = rules.boards[i]!;
    left.touched = stepBoard(seat, left.state, rules.boards, i, frame, 0, left, null, emit, report);
    left.busy = boardModule(board).activity!(left.state) !== "rest";
  }
  // Only the active board says how close a player is to the end.
  report.stack = boardModule(rules.boards[next]!.board).stackHeight(seat.board);
  return report;
}

/** What a swap combo counts. Each link of a chain is one. */
const CLEARS: ReadonlySet<BoardEvent["type"]> = new Set<BoardEvent["type"]>(["linesCleared", "blobsPopped", "capsulesCleared", "panelsCleared"]);

/**
 * Plays one frame on one of the seat's boards. `left` is set when it isn't the active one: no garbage lands on it
 * then, but its attacks count. Returns whether the player has touched the piece that is in play afterwards.
 */
function stepBoard(
  seat: SeatState,
  state: unknown,
  seatBoards: readonly BoardRules[],
  index: number,
  frame: number,
  buttons: number,
  left: BoardContext["left"],
  handling: FrameHandling | null,
  emitSeat: (event: SeatEvent) => void,
  report: SeatReport,
  touched = left?.touched ?? false,
): boolean {
  const rules = seatBoards[index]!;
  const { board, landingLimit } = rules;
  const module = boardModule(board);
  const emit = (event: SeatEvent) => {
    countEvent(seat.tally, board.gameMode, event);
    emitSeat(seat.swap ? { ...event, board: index } : event);
  };
  // Holding soft drop counts for the piece it pushes, not for one that appears at the end of the frame.
  const drops = (buttons & Button.SoftDrop) !== 0 && module.activity?.(state) !== "settling";
  let locked = false;
  module.step(state, buttons, {
    speed: speedAt(frame),
    left,
    handling,
    emit(event) {
      emit(event);
      handling?.notice(event.type);
      if (event.type === (board.gameMode === "panel" ? "panelsSwapped" : "pieceLocked")) seat.placements += rules.openerShare;
      if (seat.swap && CLEARS.has(event.type)) countClear(seat.swap.combo, index, frame);
      if (event.type === "pieceMoved" || event.type === "pieceRotated" || event.type === "hardDropped") touched = true;
      if (event.type === "pieceHeld") touched = false;
      if (event.type === "pieceLocked") locked = true;
      if (event.type === "toppedOut") {
        seat.toppedOutFrame = frame;
        report.toppedOut = true;
      }
      if (event.type === "attack") {
        const { units, sameGame } = event;
        const bonus = seat.swap?.combo.bonuses[index] ?? 0;
        const attack: SentAttack = { units, ...(sameGame && { sameGame }), growth: (strengthAt(frame) * (100 + bonus)) / 100 };
        const amounts = resolveAttack(seat, seatBoards, index, attack, emit);
        if (amounts) report.attacks.push({ board: index, amounts, attack });
      }
    },
    takeGarbage(exactly) {
      if (left) return [];
      const take = (waiting: WaitingGarbage[]) => takeGarbage(waiting, GARBAGE_SHAPES[board.gameMode], landingLimit, frame, exactly, rules.isUnlimited);
      return seat.swap ? takeInSwap(seat.waiting, seatBoards, index, take) : take(seat.waiting);
    },
    garbageWaiting: () => totalUnits(seat.waiting) > 0,
  });
  return !locked && (touched || drops);
}

/**
 * GDD 3.3: an attack is scaled, then cancels its sender's own waiting garbage, each piece by the table of the
 * board it came from. Returns what is left to send, or null.
 */
function resolveAttack(
  seat: SeatState,
  seatBoards: readonly BoardRules[],
  index: number,
  attack: SentAttack,
  emit: (event: SeatEvent) => void,
): AttackAmounts | null {
  const { tableOf, tablesByKind, sharedTable, openerLimit } = seatBoards[index]!;
  const { swap } = seat;
  const strike = () => new AttackShare(attack, seat.fraction);
  const cancel = (by: AttackShare) =>
    swap ? takeInSwap(seat.waiting, seatBoards, swap.active, (waiting) => by.cancel(waiting, tableOf)) : by.cancel(seat.waiting, tableOf);
  const share = strike();
  let cancelled = cancel(share);
  const isSmaller = totalUnits(seat.waiting) > 0;
  // Opener protection: it cancels as much once more, and nothing is sent.
  if (isSmaller && seat.placements <= openerLimit && openerLimit > 0) cancelled += cancel(strike());
  if (!swap) dropSpent(seat.waiting);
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
export function scheduleGarbage(seat: SeatState, { units, frame, readyFrame = frame, ...origin }: Omit<GarbageDelivery, "seat">): void {
  seat.scheduled.push({ units, frame, readyFrame, ...originOf(origin) });
}

/** Whose garbage waits for this seat or will reach it, each once. In Swap some may come to nothing on the active board, which doesn't count. */
export function attackersOf({ waiting, scheduled }: SeatState): number[] {
  return [...new Set([...waiting, ...scheduled].flatMap(({ from, units }) => (from === undefined || units === 0 ? [] : [from])))].sort((a, b) => a - b);
}

/**
 * For comparing a board between computers. Garbage stamped for a later frame is left out, because computers may hear
 * of it at different times. So is the sender between two players, since there is only one it can be, and the tally, which
 * changes nothing on the board.
 */
export function seatChecksum(seat: SeatState, rules: SeatRules): number {
  return checksumPlain(comparableSeat(seat, rules));
}

export function comparableSeat({ tally: _, ...seat }: SeatState, { soleOpponent }: SeatRules): Omit<SeatState, "tally"> {
  const waiting = soleOpponent === null ? seat.waiting : seat.waiting.map(({ from: _, ...garbage }) => garbage);
  return { ...seat, waiting, scheduled: [] };
}

/** What the HUD shows of this player's round. */
export function seatStats({ swap, tally }: SeatState, { boards }: SeatRules): RoundStats {
  return statsOf(tally, boards[swap?.active ?? 0]!.board.gameMode);
}

/** `frame` is the next one to be played. `withOthers` false leaves out Swap's other boards, for those who don't look at them. */
export function viewSeat(seat: SeatState, { boards, swapFrames }: SeatRules, frame: number, withOthers = true): BoardView {
  const { swap } = seat;
  const { board: setup, landingLimit } = boards[swap?.active ?? 0]!;
  const module = boardModule(setup);
  const alive = seat.toppedOutFrame < 0;
  const waiting = swap ? piecesInSwap(seat.waiting, boards, swap.active) : seat.waiting;
  // Nothing lands on a board that is out any more.
  const incoming = !alive ? [] : module.incoming?.(seat.board, inLandingOrder(waiting, frame), landingLimit, frame)
    ?? piecesWaiting(waiting, GARBAGE_SHAPES[setup.gameMode], frame).map((piece) => ({ ...piece, shape: module.garbageShape(piece) }));
  return {
    ...viewBoard(setup, seat.board),
    waitingGarbage: alive ? totalUnits(seat.waiting) : 0,
    ...(alive && isOnlyFraction(seat.waiting) && { waitingFraction: true as const }),
    incoming: incoming.map(({ units, readyFrame, shape }) => ({ units, onTheWay: readyFrame > frame, shape })),
    alive,
    ...(swap && {
      swap: {
        active: swap.active,
        framesLeft: activeBoard(swapFrames, boards.length, frame) === swap.active ? swapFrames! - (frame % swapFrames!) : 0,
        interval: swapFrames!,
        combo: comboView(swap.combo, frame),
        others: (withOthers ? boards.slice(1) : []).map((_, i) => {
          const at = (swap.active + 1 + i) % boards.length;
          return viewBoard(boards[at]!.board, swap.left[at]!.state);
        }),
      },
    }),
  };
}

function comboView(combo: SwapCombo, frame: number): SwapView["combo"] {
  const framesLeft = comboFramesLeft(combo, frame);
  return combo.bonus > 0 && framesLeft > 0 ? { bonusPercent: combo.bonus, framesLeft } : null;
}

function viewBoard(setup: BoardSetup, state: unknown): BoardView {
  return {
    gameMode: setup.gameMode,
    rulePreset: setup.gameMode === "fusion" ? null : setup.rulePreset,
    ...boardModule(setup).view(state, setup),
    waitingGarbage: 0,
    incoming: [],
    alive: true,
  };
}
