import type { BoardView, SwapView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";
import { Form, formOf, isCapsuleTile, linedUp } from "../../src/core/capsule/capsuleCells";
import { fusionTile, isLoose, isVirus, partnerOf } from "../../src/core/fusion/fusionCells";
import type { BoardGame } from "../../src/core/gameModes";
import { UNITS_PER_ROW } from "../../src/core/garbage";
import { isPanel, isPanelGarbage, JOINED } from "../../src/core/panel/panelCells";
import { SWAP_COMBO_FRAMES } from "../../src/core/swap";
import { Tile } from "../../src/core/tiles";

/** Rules every board must keep, whatever the game. */
function checkBoard(view: BoardView): void {
  if (view.cells.length !== view.width * view.height) throw new Error("The board changed size");
  if (!Number.isSafeInteger(view.waitingGarbage) || view.waitingGarbage < 0) {
    throw new Error(`Waiting garbage is ${view.waitingGarbage}`);
  }
  const shown = view.incoming.reduce((sum, garbage) => sum + garbage.units, 0);
  if (shown > view.waitingGarbage) throw new Error(`${shown} garbage is shown, but ${view.waitingGarbage} waits`);
  if (!view.alive) return;
  for (const { x, y } of view.falling) {
    if (x < 0 || x >= view.width || y < 0 || y >= view.height) throw new Error(`Falling cell outside at ${x},${y}`);
    if (view.cells[y * view.width + x] !== 0) throw new Error(`Falling cell inside a block at ${x},${y}`);
  }
}

function checkTetra(view: BoardView): void {
  checkBoard(view);
  if (view.rulePreset === "classic" && (view.ghost.length > 0 || view.hold || view.streaks.length > 0)) {
    throw new Error("Classic shows a Modern extra");
  }
  for (const { x, y } of view.alive ? view.ghost : []) {
    if (y < 0 || view.cells[y * view.width + x] !== 0) throw new Error(`Ghost cell inside a block at ${x},${y}`);
  }
  // There is none while rows clear, and there may be none on a board that was left.
  if (view.falling.length !== 4 && view.falling.length !== 0) throw new Error("The falling piece lost a cell");
  for (let y = 0; y < view.height; y++) {
    let blocks = 0;
    for (let x = 0; x < view.width; x++) {
      const tile = view.cells[y * view.width + x]!;
      if (tile > 8) throw new Error(`Unknown tile in row ${y}`);
      if (tile !== 0) blocks++;
    }
    const marked = view.clearing.filter((cell) => cell.y === y).length;
    if (marked !== (blocks === view.width ? blocks : 0)) throw new Error(`Row ${y} has ${blocks} blocks, and ${marked} are shown as clearing`);
  }
  if (view.falling.length > 0 && view.clearing.length > 0) throw new Error("A piece appeared while rows were clearing");
}

function filled({ cells }: BoardView): number {
  let count = 0;
  for (let i = 0; i < cells.length; i++) if (cells[i] !== 0) count++;
  return count;
}

/** Tiles come only from locked pieces and garbage, and go only by clearing lines, once those have been shown. */
function checkTetraFrame(before: BoardView, after: BoardView, events: readonly MatchEvent[]): void {
  checkTetra(after);
  if (!after.alive) return; // tiles pushed past the top are gone
  const landed = events.reduce((sum, event) => sum + (event.type === "garbageLanded" ? event.units : 0), 0);
  if (landed > 48) throw new Error(`${landed} garbage landed at once`);
  let expected = filled(before);
  if (after.clearing.length === 0) expected -= before.clearing.length;
  for (const event of events) {
    if (event.type === "pieceLocked") expected += 4;
    if (event.type === "linesCleared" && after.clearing.length !== event.lines * after.width) throw new Error(`${event.lines} lines cleared, but ${after.clearing.length} blocks are shown`);
    if (event.type === "garbageLanded") expected += (event.units / UNITS_PER_ROW) * (after.width - 1);
  }
  if (filled(after) !== expected) throw new Error(`The board holds ${filled(after)} tiles, not ${expected}`);
}

function checkBlob(view: BoardView): void {
  checkBoard(view);
  const { width, height, cells } = view;
  if (view.rulePreset === "classic" && view.ghost.length > 0) throw new Error("Classic shows a Modern extra");
  if (view.falling.length !== 0 && view.falling.length !== 2) throw new Error("The falling pair lost a blob");
  for (const { x, y } of view.alive ? view.ghost : []) {
    if (cells[y * width + x] !== 0) throw new Error(`Ghost cell inside a blob at ${x},${y}`);
    if (view.ghost.every((c) => c.y >= y) && y > 0 && cells[(y - 1) * width + x] === 0) throw new Error("The ghost floats");
  }
  for (let i = 0; i < width * height; i++) {
    const tile = cells[i]!;
    if (tile === 0) continue;
    if (tile < Tile.BlobRed || tile > Tile.BlobGarbage) throw new Error(`Unknown tile ${tile}`);
    if (view.rulePreset === "modern" && tile === Tile.BlobPurple) throw new Error("Modern has 4 colors");
    if (i >= width && cells[i - width] === 0) throw new Error(`A blob floats at ${i % width},${Math.floor(i / width)}`);
  }
  if (!view.alive || view.falling.length === 0) return;
  if (view.clearing.length > 0) throw new Error("A pair appeared while blobs were popping");
  if (cells[(view.visibleHeight - 1) * width + 2] !== 0) throw new Error("A pair appeared over a filled spawn cell");
}

/** Blobs come only from locked pairs and garbage, and go only by popping. */
function checkBlobFrame(before: BoardView, after: BoardView, events: readonly MatchEvent[]): void {
  checkBlob(after);
  if (!after.alive) return; // garbage above the hidden row is gone
  let expected = filled(before);
  for (const event of events) {
    if (event.type === "pieceLocked") expected += 2;
    if (event.type === "blobsPopped") {
      expected -= event.blobs + event.garbage;
      if (event.blobs < 4 || event.points < 10 * event.blobs) throw new Error(`${event.blobs} blobs popped for ${event.points}`);
      if (before.clearing.length !== event.blobs + event.garbage) throw new Error("The board showed other blobs as popping");
    }
    if (event.type === "garbageLanded") {
      expected += event.units;
      if (event.units > 24) throw new Error(`${event.units} garbage landed at once`);
    }
  }
  if (filled(after) !== expected) throw new Error(`The board holds ${filled(after)} blobs, not ${expected}`);
}

function checkCapsule(view: BoardView, hasLocked: boolean): void {
  checkBoard(view);
  const { width, cells } = view;
  if (view.rulePreset === "classic" && view.ghost.length > 0) throw new Error("Classic shows a Modern extra");
  if (view.falling.length !== 0 && view.falling.length !== 2) throw new Error("The falling capsule lost a half");
  /** Where each linked form's partner is, and its form. */
  const partners: Partial<Record<number, readonly [offset: number, form: number]>> = {
    [Form.Left]: [1, Form.Right], [Form.Right]: [-1, Form.Left], [Form.Bottom]: [width, Form.Top], [Form.Top]: [-width, Form.Bottom],
  };
  const formAt = (at: number) => (cells[at] ? formOf(cells[at]!) : -1);
  for (let at = 0; at < cells.length; at++) {
    const form = formAt(at);
    if (form < 0) continue;
    const where = () => `${at % width},${Math.floor(at / width)}`;
    if (!isCapsuleTile(cells[at]!)) throw new Error(`Unknown tile at ${where()}`);
    const partner = partners[form];
    if (partner && formAt(at + partner[0]) !== partner[1]) throw new Error(`The half at ${where()} lost its partner`);
    // A raise leaves gaps, and what is above them falls with the next lock.
    if (!hasLocked || at < width || form === Form.Virus || form === Form.Top) continue;
    if (cells[at - width] === 0 && (!partner || form === Form.Bottom || cells[at + partner[0] - width] === 0)) throw new Error(`A half floats at ${where()}`);
  }
  if (view.falling.length > 0 && linedUp(cells).length > 0) throw new Error("A line was not cleared");
}

/** Tiles come only from locked capsules, garbage and raises, and go only in lines. */
function checkCapsuleFrame(before: BoardView, after: BoardView, events: readonly MatchEvent[]): void {
  checkCapsule(after, events.some((event) => event.type === "pieceLocked" || event.type === "capsulesCleared"));
  if (!after.alive) return; // garbage above the hidden rows is gone
  let expected = filled(before);
  // Garbage lands as pieces, or as a garbage row that uses up more than it brings.
  const isRow = events.some((event) => event.type === "virusesRaised" && event.garbage);
  for (const event of events) {
    if (event.type === "pieceLocked") expected += 2;
    if (event.type === "virusesRaised") {
      expected += event.viruses;
      if (event.viruses < 3 || event.viruses > 4) throw new Error(`${event.viruses} viruses came in at once`);
    }
    if (event.type === "capsulesCleared") {
      expected -= event.tiles;
      if (before.clearing.length !== event.tiles) throw new Error("The board showed other halves as clearing");
    }
    if (event.type === "garbageLanded") {
      if (!isRow) expected += event.units;
      if (isRow ? event.units !== 8 : event.units > 4) throw new Error(`${event.units} garbage landed at once`);
    }
  }
  if (filled(after) !== expected) throw new Error(`The board holds ${filled(after)} tiles, not ${expected}`);
}

function checkPanel(view: BoardView): void {
  checkBoard(view);
  const { width, height, cells, cursor, rising } = view;
  if (!cursor || cursor.x < 0 || cursor.x > width - 2 || cursor.y < 0 || cursor.y >= view.visibleHeight) throw new Error("The cursor left the board");
  if (!rising || rising.sixteenths < 0 || rising.sixteenths >= 16) throw new Error("The stack rose too far");
  const at = (x: number, y: number) => (x < 0 || x >= width || y < 0 ? 0 : cells[y * width + x]!);
  /** The garbage sides that a neighbor must have too. */
  const joined = (tile: number, side: number) => isPanelGarbage(tile) && ((tile - Tile.PanelGarbage) & side) !== 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = at(x, y);
      if (tile === 0) continue;
      if (!isPanel(tile) && !isPanelGarbage(tile)) throw new Error(`Unknown tile ${tile}`);
      if (view.rulePreset === "modern" && tile === Tile.PanelPurple) throw new Error("Modern has 4 colors");
      if (joined(tile, JOINED.right) !== joined(at(x + 1, y), JOINED.left)) throw new Error(`Garbage is torn at ${x},${y}`);
      if (joined(tile, JOINED.below) !== joined(at(x, y - 1), JOINED.above)) throw new Error(`Garbage is torn under ${x},${y}`);
    }
  }
}

/** Panels come only from below and out of garbage, and go only by clearing. */
function checkPanelFrame(before: BoardView, after: BoardView, events: readonly MatchEvent[]): void {
  checkPanel(after);
  const panels = (view: BoardView) => view.cells.reduce((sum, tile) => sum + (isPanel(tile) ? 1 : 0), 0);
  const cleared = before.clearing.filter(({ tile }) => isPanel(tile)).length;
  const change = panels(after) - panels(before);
  if (change < -cleared) throw new Error(`${-change} panels went, but only ${cleared} were clearing`);
  const turned = before.clearing.length - cleared;
  if (change > turned + after.width) throw new Error(`${change} panels came at once`);
  for (const event of events) {
    if (event.type !== "panelsCleared") continue;
    if (event.panels < 3) throw new Error(`${event.panels} panels cleared`);
    if (after.clearing.length < event.panels) throw new Error("The board doesn't show what clears");
  }
}

function checkFusionFrame(before: BoardView, after: BoardView, events: readonly MatchEvent[]): void {
  checkBoard(after);
  if (after.rulePreset !== null) throw new Error("Fusion has no rule preset");
  const { cells, width } = after;
  const has = (type: MatchEvent["type"]) => events.some((event) => event.type === type);
  // A raise leaves gaps, and a frozen piece holds things up. What floats then falls with the next lock.
  const isSettled = has("pieceLocked") || (has("fusionCleared") && after.falling.length === 0);
  cells.forEach((tile, at) => {
    if (tile === Tile.Empty) return;
    if (!fusionTile(tile)) throw new Error(`Unknown tile ${tile}`);
    const where = () => `${at % width}, ${Math.floor(at / width)}`;
    const partner = partnerOf(cells, at);
    if (partner !== null && partnerOf(cells, partner) !== at) throw new Error(`The half at ${where()} lost its partner`);
    const hangs = (cell: number) => cell >= width && cells[cell - width] === Tile.Empty;
    if (isSettled && isLoose(tile) && hangs(at) && (partner === null || partner === at + width || hangs(partner))) throw new Error(`A loose piece floats at ${where()}`);
  });
  // Viruses never fall, and only a color match removes them.
  const rise = has("virusesRaised") ? width : 0;
  let gone = 0;
  before.cells.forEach((tile, at) => {
    if (after.cells[at + rise] !== tile && isVirus(tile)) gone++;
  });
  let expected = 0;
  for (const event of events) {
    if (event.type === "virusesRaised" && (event.viruses < 3 || event.viruses > 4)) throw new Error(`${event.viruses} viruses came in at once`);
    if (event.type !== "fusionCleared") continue;
    expected += event.viruses;
    if (event.games.length === 0 || event.chain < 1) throw new Error("A clear without a rule or a chain");
    if (event.lines > 0 !== event.games.includes("tetra")) throw new Error("Lines without Tetra");
    if (before.clearing.length !== event.tiles + event.garbage) throw new Error("The board showed other cells as clearing");
  }
  if (after.alive && gone !== expected) throw new Error(`${gone} viruses moved or went, not ${expected}`);
  const small = [...(after.fallingHelper === "filler" ? [after.falling] : []), ...[...after.next, after.hold?.piece].flatMap((piece) => (piece?.helper === "filler" ? [piece.cells] : []))];
  if (small.some((piece) => piece.length < 1 || piece.length > 2)) throw new Error("A filler has more than two blocks");
  const shifters = [...after.next, after.hold?.piece, after.falling.length > 0 ? { cells: after.falling, helper: after.fallingHelper, becomes: after.fallingBecomes } : null];
  for (const piece of shifters) {
    if ((piece?.helper === "shifter") !== (piece?.becomes !== undefined)) throw new Error("Only a shifter can become something else");
    const games = [piece, ...(piece?.becomes ?? [])].map((shape) => shape && fusionTile(shape.cells[0]!.tile)!.game);
    if (new Set(games).size < games.length) throw new Error("A shifter has two shapes of one game");
  }
  const { swapMeter, cursor } = after;
  if (swapMeter && (swapMeter.left < 0 || swapMeter.left > swapMeter.full)) throw new Error("The swap meter left its range");
  if (cursor && (!swapMeter || cursor.x < 0 || cursor.x > width - 2 || cursor.y < 0 || cursor.y >= after.visibleHeight)) throw new Error("The cursor left the board");
  const isNewPiece = before.falling.length === 0 && after.falling.length > 0;
  if (isNewPiece && after.alive && [3, 4].some((x) => cells[(after.visibleHeight - 1) * width + x] !== Tile.Empty)) {
    throw new Error("Play goes on with the middle of the top row blocked");
  }
}

/** Compares a seat before and after a frame, given its own events. Throws on a broken rule. */
export type FrameCheck = (before: BoardView, after: BoardView, events: readonly MatchEvent[]) => void;

/** A game mode without its own check gets `checkBoard`. Add one when you build a game. */
const FRAME_CHECKS: Partial<Record<BoardGame, FrameCheck>> = {
  tetra: checkTetraFrame,
  blob: checkBlobFrame,
  capsule: checkCapsuleFrame,
  panel: checkPanelFrame,
  fusion: checkFusionFrame,
};

export const checkFrame: FrameCheck = (before, after, events) => {
  if (!after.swap) {
    checkOne(before, after, events);
    return;
  }
  const [old, now] = [boardsInOrder(before), boardsInOrder(after)];
  now.forEach((view, i) => {
    const own = events.filter((event) => "board" in event && event.board === i);
    checkOne({ ...old[i]!, alive: after.alive }, { ...view, alive: after.alive }, own);
    if (view !== after && own.some((event) => event.type === "garbageLanded") && view.gameMode !== "panel") throw new Error("Garbage landed on a board that was left");
  });
  const { active, others, framesLeft, interval } = after.swap;
  if (after.alive && now[active]!.gameMode === "tetra" && now[active]!.falling.length !== 4 && now[active]!.clearing.length === 0) throw new Error("The active board has no piece");
  if (framesLeft < 0 || framesLeft > interval) throw new Error(`${framesLeft} frames are left of ${interval}`);
  checkSwap(before.swap!, after.swap, before.alive && after.alive);
  now.forEach((view, i) => {
    if (i !== active && old[i]!.falling.length === 0 && view.falling.length > 0) throw new Error("A piece came into play on a board that was left");
  });
  if (others.some((other) => other.waitingGarbage > 0 || other.incoming.length > 0)) throw new Error("Garbage waits for a board that was left");
};

/** The clock and the combo. The clock stands still for a player who is out. */
function checkSwap(before: SwapView, { active, framesLeft, interval, others, combo }: SwapView, isPlaying: boolean): void {
  const isDue = before.framesLeft === 0;
  const next = (before.active + (isDue ? 1 : 0)) % (others.length + 1);
  if (isPlaying && (active !== next || framesLeft !== (isDue ? interval : before.framesLeft) - 1)) {
    throw new Error(`A swap at the wrong time: board ${before.active} with ${before.framesLeft} frames left, then ${active} with ${framesLeft}`);
  }
  if (!combo) return;
  const { bonusPercent, framesLeft: left } = combo;
  if (![25, 50, 75, 100].includes(bonusPercent) || left < 1 || left > SWAP_COMBO_FRAMES) throw new Error(`A swap combo of ${bonusPercent}% with ${left} frames left`);
}

/** In the order the player chose. */
function boardsInOrder(view: BoardView): BoardView[] {
  const boards = [view, ...view.swap!.others];
  return boards.map((_, i) => boards[(i - view.swap!.active + boards.length) % boards.length]!);
}

const checkOne: FrameCheck = (before, after, events) => {
  const check = FRAME_CHECKS[after.gameMode];
  if (check) check(before, after, events);
  else checkBoard(after);
};
