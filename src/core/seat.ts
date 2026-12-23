import { boardModule, type BoardSetup } from "./board";
import type { BoardView } from "./boardView";
import type { BoardEvent } from "./events";
import { acceptGarbage, LANDING_LIMIT, takeGarbage, type WaitingGarbage } from "./garbage";
import { createStream, type BoardSeeds, type RandomStream } from "./random";

const NORMAL_SPEED = 10;

/**
 * One player's board plus the garbage meant for it. A seat is a pure function of its setup, seeds,
 * own buttons and stamped garbage, so another computer can reproduce it from those alone.
 */
export interface SeatState {
  board: unknown;
  /** Delivered, but stamped for a frame that hasn't come yet. */
  scheduled: { units: number; frame: number }[];
  waiting: WaitingGarbage[];
  garbageStream: RandomStream;
  /** Round frame of the top-out, or -1. */
  toppedOutFrame: number;
}

export function createSeat(setup: BoardSetup, seeds: BoardSeeds): SeatState {
  return {
    board: boardModule(setup).create(setup, seeds),
    scheduled: [],
    waiting: [],
    garbageStream: createStream(seeds.garbage),
    toppedOutFrame: -1,
  };
}

/** Plays round frame `frame`. A topped-out seat stays as it was. */
export function stepSeat(
  seat: SeatState,
  setup: BoardSetup,
  frame: number,
  buttons: number,
  emit: (event: BoardEvent) => void,
): void {
  if (seat.toppedOutFrame >= 0) return;
  if (seat.scheduled.length > 0) {
    for (const due of seat.scheduled) if (due.frame === frame) acceptGarbage(seat.waiting, due.units, seat.garbageStream);
    seat.scheduled = seat.scheduled.filter((later) => later.frame > frame);
  }
  boardModule(setup).step(seat.board, buttons, {
    speed: NORMAL_SPEED,
    emit(event) {
      if (event.type === "toppedOut") seat.toppedOutFrame = frame;
      emit(event);
    },
    takeGarbage: (pieceUnits) => takeGarbage(seat.waiting, pieceUnits, LANDING_LIMIT[setup.gameMode]!),
  });
}

export function viewSeat(seat: SeatState, setup: BoardSetup): BoardView {
  return {
    gameMode: setup.gameMode,
    rulePreset: setup.rulePreset,
    ...boardModule(setup).view(seat.board, setup),
    waitingGarbage: seat.waiting.reduce((sum, w) => sum + w.units, 0),
    alive: seat.toppedOutFrame < 0,
  };
}
