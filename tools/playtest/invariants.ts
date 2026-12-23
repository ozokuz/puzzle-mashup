import type { BoardView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";
import type { GameMode } from "../../src/core/gameModes";
import { UNITS_PER_ROW } from "../../src/core/garbage";

/** Rules every board must keep, whatever the game. */
export function checkBoard(view: BoardView): void {
  if (view.cells.length !== view.width * view.height) throw new Error("The board changed size");
  if (!Number.isSafeInteger(view.waitingGarbage) || view.waitingGarbage < 0) {
    throw new Error(`Waiting garbage is ${view.waitingGarbage}`);
  }
  if (!view.alive) return;
  for (const { x, y } of view.falling) {
    if (x < 0 || x >= view.width || y < 0 || y >= view.height) throw new Error(`Falling cell outside at ${x},${y}`);
    if (view.cells[y * view.width + x] !== 0) throw new Error(`Falling cell inside a block at ${x},${y}`);
  }
}

export function checkTetra(view: BoardView): void {
  checkBoard(view);
  if (view.rulePreset === "classic" && (view.ghost.length > 0 || view.hold || view.streaks.length > 0)) {
    throw new Error("Classic shows a Modern extra");
  }
  for (const { x, y } of view.alive ? view.ghost : []) {
    if (y < 0 || view.cells[y * view.width + x] !== 0) throw new Error(`Ghost cell inside a block at ${x},${y}`);
  }
  if (view.falling.length !== 4) throw new Error("The falling piece lost a cell");
  for (let y = 0; y < view.height; y++) {
    let blocks = 0;
    for (let x = 0; x < view.width; x++) {
      const tile = view.cells[y * view.width + x]!;
      if (tile > 8) throw new Error(`Unknown tile in row ${y}`);
      if (tile !== 0) blocks++;
    }
    if (blocks === view.width) throw new Error(`Full row ${y} was not cleared`);
  }
}

function filled({ cells }: BoardView): number {
  let count = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i] !== 0) count++;
  return count;
}

/** Tiles come only from locked pieces and garbage, and go only by clearing lines. */
function checkTetraFrame(before: BoardView, after: BoardView, events: readonly MatchEvent[]): void {
  checkTetra(after);
  if (!after.alive) return; // tiles pushed past the top are gone
  let expected = filled(before);
  for (const event of events) {
    if (event.type === "pieceLocked") expected += 4;
    if (event.type === "linesCleared") expected -= event.lines * after.width;
    if (event.type === "garbageLanded") expected += (event.units / UNITS_PER_ROW) * (after.width - 1);
  }
  if (filled(after) !== expected) throw new Error(`The board holds ${filled(after)} tiles, not ${expected}`);
}

/** Compares a seat before and after a frame, given its own events. Throws on a broken rule. */
export type FrameCheck = (before: BoardView, after: BoardView, events: readonly MatchEvent[]) => void;

/** A game mode without its own check gets `checkBoard`. Add one when you build a game. */
const FRAME_CHECKS: Partial<Record<GameMode, FrameCheck>> = { tetra: checkTetraFrame };

export const checkFrame: FrameCheck = (before, after, events) => {
  const check = FRAME_CHECKS[after.gameMode];
  if (check) check(before, after, events);
  else checkBoard(after);
};
