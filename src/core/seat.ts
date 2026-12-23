import { boardModule, type BoardSetup } from "./board";
import type { BoardView } from "./boardView";
import type { BoardEvent, SeatEvent } from "./events";
import {
  acceptGarbage, cancelGarbage, GARBAGE_SHAPES, inLandingOrder, piecesWaiting, sumOf, takeExactly, takeFrom, takeGarbage, totalUnits, type WaitingGarbage,
} from "./garbage";
import { speedAt } from "./longRounds";
import type { MatchSetup } from "./match";
import { createStream, type BoardSeeds, type RandomStream } from "./random";
import { DEFAULT_TUNING, openerActions } from "./tuning";

/**
 * One player's board plus the garbage meant for it. A seat is a pure function of its rules, seeds,
 * own buttons and stamped garbage, so another computer can reproduce it from those alone.
 */
export interface SeatState {
  board: unknown;
  /** Delivered, but stamped for a frame that hasn't come yet. */
  scheduled: { units: number; frame: number; readyFrame: number }[];
  waiting: WaitingGarbage[];
  garbageStream: RandomStream;
  /** Pieces locked so far, or swaps in Panel, for opener protection. */
  placements: number;
  /** Round frame of the top-out, or -1. */
  toppedOutFrame: number;
}

/** What a seat needs to know about the match. Fixed for a round. */
export interface SeatRules {
  board: BoardSetup;
  /** The opponent plays the same game mode, so that game's own garbage goes both ways. */
  sameGame: boolean;
  /** The most units that land at once. */
  landingLimit: number;
  /** Placements, or swaps in Panel. */
  openerPlacements: number;
}

/** What a seat did on one frame that concerns others. */
export interface SeatReport {
  /** What is left of its attacks after cancelling, before scaling. */
  attacks: number[];
  toppedOut: boolean;
}

/** Who a seat's attacks go to. Choosing among several opponents is targeting, which comes with build step 7. */
export function opponentOf(setup: MatchSetup, seat: number): number | null {
  return setup.seats.length === 2 ? 1 - seat : null;
}

export function seatRules(setup: MatchSetup, seat: number): SeatRules {
  const tuning = setup.tuning ?? DEFAULT_TUNING;
  const { landingLimits } = tuning;
  const { board } = setup.seats[seat]!;
  const opponent = opponentOf(setup, seat);
  const sameGame = opponent !== null && setup.seats[opponent]!.board.gameMode === board.gameMode;
  // GDD 3.3: no limit in Panel vs Panel.
  const landingLimit = sameGame && board.gameMode === "panel" ? Infinity : landingLimits[board.gameMode];
  return { board, sameGame, landingLimit, openerPlacements: openerActions(tuning, board.gameMode) };
}

export function createSeat(setup: BoardSetup, seeds: BoardSeeds): SeatState {
  return {
    board: boardModule(setup).create(setup, seeds),
    scheduled: [],
    waiting: [],
    garbageStream: createStream(seeds.garbage),
    placements: 0,
    toppedOutFrame: -1,
  };
}

/** Plays round frame `frame`. A topped-out seat stays as it was. */
export function stepSeat(
  seat: SeatState,
  rules: SeatRules,
  frame: number,
  buttons: number,
  emit: (event: SeatEvent) => void,
): SeatReport {
  const report: SeatReport = { attacks: [], toppedOut: false };
  if (seat.toppedOutFrame >= 0) return report;
  if (seat.scheduled.length > 0) {
    for (const due of seat.scheduled) {
      if (due.frame === frame) acceptGarbage(seat.waiting, due.units, due.readyFrame, seat.garbageStream);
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
      if (event.type === "attack") report.attacks.push(...defend(seat, rules, event, emit));
    },
    takeGarbage(exactly) {
      const shape = GARBAGE_SHAPES[board.gameMode];
      return exactly === undefined ? takeGarbage(seat.waiting, shape, landingLimit, frame) : takeExactly(seat.waiting, shape, exactly, frame);
    },
    garbageWaiting: () => seat.waiting.length > 0,
  });
  return report;
}

/** An attack cancels its sender's own waiting garbage first, at full strength. Returns what is left to send. */
function defend(
  seat: SeatState,
  { sameGame, openerPlacements }: SeatRules,
  attack: Extract<BoardEvent, { type: "attack" }>,
  emit: (event: SeatEvent) => void,
): number[] {
  const parts = (sameGame && attack.sameGame) || [attack.units];
  const strength = sumOf(parts);
  const waiting = totalUnits(seat.waiting);
  if (waiting === 0) return parts;
  const isProtected = seat.placements <= openerPlacements && openerPlacements > 0 && strength < waiting;
  const cancelled = Math.min(waiting, isProtected ? strength * 2 : strength);
  cancelGarbage(seat.waiting, cancelled);
  emit({ type: "garbageCancelled", units: cancelled });
  return takeFrom(parts, cancelled).filter((units) => units > 0);
}

/** `frame` is the next one to be played. */
export function viewSeat(seat: SeatState, { board: setup, landingLimit }: SeatRules, frame: number): BoardView {
  const module = boardModule(setup);
  const incoming = module.incoming?.(seat.board, inLandingOrder(seat.waiting, frame), landingLimit, frame)
    ?? piecesWaiting(seat.waiting, GARBAGE_SHAPES[setup.gameMode], frame).map((garbage) => ({ garbage, shape: module.garbageShape(garbage) }));
  return {
    gameMode: setup.gameMode,
    rulePreset: setup.gameMode === "fusion" ? null : setup.rulePreset,
    ...module.view(seat.board, setup),
    waitingGarbage: totalUnits(seat.waiting),
    incoming: incoming.map(({ garbage, shape }) => ({ units: garbage.units, onTheWay: garbage.readyFrame > frame, shape })),
    alive: seat.toppedOutFrame < 0,
  };
}
