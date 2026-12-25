import type { BoardView, HelperKind, PiecePreview, PlacedTile, Streak, SwapView } from "../../core/boardView";
import { FRAMES_PER_SECOND } from "../../core/longRounds";
import { SWAP_COMBO_FRAMES, SWAP_WARNING_FRAMES } from "../../core/swap";
import { isCapsuleTile } from "../../core/capsule/capsuleCells";
import { GAME_NAMES } from "../ui/names";
import { popScale, type Notice } from "../ui/notices";
import { interfaceScale, SMALLEST_TEXT } from "../ui/scale";
import type { AssetSet, Color } from "../assets/assets";
import { NO_EFFECTS, type BoardEffects, type DropTrail, type EffectOptions, type TileLook } from "./boardEffects";
import { DETAIL_CELL, edgeOf, UNITS, type BoardPlace, type Box, type OtherPlace } from "./boardLayout";
import { barParts } from "./garbageBar";
import { SpriteBatch } from "./spriteBatch";
import { swapCover, swapMotion, type Standing } from "./swapMotion";
import { columnTops } from "./stackOutline";

const WHITE: Color = [1, 1, 1, 1];
/** A row that can't be used until it has come in whole. */
const INCOMING_ROW: Color = [0.45, 0.45, 0.5, 1];
/** A held piece that can't be used again yet. */
const UNAVAILABLE: Color = [1, 1, 1, 0.35];
const STREAK_NAMES: Record<Streak["kind"], string> = { combo: "Combo", backToBack: "Back-to-back", chain: "Chain" };
const TILE_PIXELS = 64;
/** How round plates are, in cells. */
const PLATE_CORNER = 0.35;
/** Below this, the outline of a piece would hide the piece. */
const PIECE_OUTLINE_CELL = 6;
/** A limit counts as low from this part on. */
const LOW = 0.25;
/** A row of crushed tiles that wait above a board is at most this large, in cells. */
const WAITING_TILE = 0.7;
/** Below this, the stack is only an outline: single tiles can't be told apart any more. */
const OUTLINE_CELL = 4;
/** The stack inside its outline. */
const STACK_SHADE = 0.45;
/** How far towards white the edge of an outlined stack is. */
const OUTLINE_LIGHT = 0.4;
/** What stands beside a board, in units of `edgeOf`: the cells of its pieces, headings, values, and the inside of a box. */
const PREVIEW_CELL = 0.73;
const HEADING = 0.56;
const VALUE = 1.3;
const PADDING = 0.35;
/** The height of one of the next pieces with the space around it, in its own cells. */
const NEXT_ROWS = 2.75;
/** Where a shifter also shows what it can become. */
const NEXT_ROWS_FUSION = 3.4;
const NEXT_ROWS_CAPSULE = 2;
/** From this many pixels per unit on, a swap combo fits below hold, with every streak and the round's numbers. */
const COMBO_UNIT = 14;
/** From this width on, there is room to say which of a player's other boards is the next one, at a scale of 1. */
const NEXT_NAME_WIDTH = 100;
/** From this width on, there is room for a plus sign before the rows that a garbage bar can't show. */
const PLUS_WIDTH = 26;
/** Laid over a board whose player is out. What is on a board doesn't follow the theme, and so neither do these. */
const OUT_SHADE: Color = [0.03, 0.06, 0.1, 0.6];
const OUT_TEXT: Color = [0.75, 0.8, 0.86, 1];
/** Laid over the boards that a player isn't on, except the next one. */
const LATER_SHADE: Color = [0.03, 0.06, 0.1, 0.45];
/** The size of the seconds before a swap in the middle of a board, in units. They fade before the next one, but not away. */
const COUNTDOWN = 3.2;
const COUNTDOWN_FADE_FRAMES = 20;
const COUNTDOWN_LEAST = 0.35;
/** A clear notice begins this far below the top of a board, in units. */
const NOTICE_TOP = 4;

/** What a board is to the people at this computer. */
export interface BoardMark {
  /** Who aims at it, counted among them. */
  aimedAtBy: readonly number[];
  /** Its garbage waits for one of them. */
  isAttacker: boolean;
}

/** What the canvas shows. The lists have one entry per seat. */
export interface BoardScene {
  views: readonly BoardView[];
  notices: readonly (Notice | null)[];
  /** What a board shows for a moment, asked for whenever it is drawn. `board` is its place in the player's order in Swap, and 0 without. */
  effects?: (seat: number, board: number, view: BoardView, options: Pick<EffectOptions, "isReduced" | "isSmall">) => BoardEffects;
  /** In Swap, how far each seat's boards are with changing places, from 0 to 1. Left out where they don't move. */
  swapProgress?: (seat: number) => number;
  places: readonly BoardPlace[];
  marks?: readonly BoardMark[];
  /** The time to the next swap, once for everyone. Only in Swap. */
  clock?: SwapClock | null;
}

export interface SwapClock extends Pick<SwapView, "framesLeft" | "interval"> {
  box: Box;
}

export const EMPTY_SCENE: BoardScene = { views: [], notices: [], places: [] };

/** What a shifter can become, in parts of the cells it is drawn with. */
const OTHER_SHAPES = 0.4;
/** Between those shapes, in their own cells. */
const SHAPE_GAP = 1;

/** The effects of one of a player's boards, drawn with cells of this size. */
type EffectsOfPlayer = (board: number, view: BoardView, cell: number) => BoardEffects;

/** Of the trail of a hard drop: its slices per row, how strong it is where the piece landed, and the line there. */
const TRAIL_SLICES = 2.5;
const TRAIL_ALPHA = 0.45;
const LINE_HEIGHT = 0.14;
/** How far the line grows to each side, in cells. */
const LINE_GROWTH = 0.8;

/** How much lighter than its own color a Capsule tile flashes. */
const GLOW_LIGHT = 0.15;

/** The heights of a notice's lines. The first is the largest. */
const noticeSizes = ({ lines }: Pick<Notice, "lines">, unit: number) => lines.map((_, i) => readable(unit * (i === 0 ? 1.5 : 1)));

const standingOf = ({ width, height, visibleHeight }: BoardView, { x, y, cell }: OtherPlace): Standing => ({ middle: x + (width * cell) / 2, floor: y + height * cell, height: visibleHeight * cell });
const shadeOf = (part: number): Color => [LATER_SHADE[0], LATER_SHADE[1], LATER_SHADE[2], LATER_SHADE[3] * part];

const rowWidth = (pieces: readonly PiecePreview[], cell: number) => pieces.reduce((sum, { width }) => sum + width + SHAPE_GAP, -SHAPE_GAP) * cell;

/** Draws every board on the one canvas. It reads views and changes nothing. */
export class BoardRenderer {
  private readonly batch: SpriteBatch;
  private isReduced = false;

  constructor(
    canvas: HTMLCanvasElement,
    private assets: AssetSet,
  ) {
    this.batch = new SpriteBatch(canvas);
  }

  /** From the next picture on, everything looks like this. */
  use(assets: AssetSet): void {
    this.assets = assets;
    this.batch.forget();
  }

  /** Every board in its place. `isReduced` is Options → Effects. */
  draw({ views, notices, effects, places, marks, clock, swapProgress }: BoardScene, isReduced = false): void {
    this.isReduced = isReduced;
    const effectsOf = (seat: number): EffectsOfPlayer => (board, view, cell) => effects?.(seat, board, view, { isReduced, isSmall: cell < DETAIL_CELL }) ?? NO_EFFECTS;
    this.batch.begin(this.assets.colors.background);
    views.forEach((view, seat) => {
      const place = places[seat];
      if (place) this.drawPlayer(view, notices[seat] ?? null, effectsOf(seat), place, views.length > 1, swapProgress?.(seat) ?? 1);
      if (place && marks?.[seat]) this.drawMark(marks[seat], view, place);
    });
    if (clock) this.drawClock(clock);
    this.batch.end();
  }

  /** A board and all that belongs beside and over it. `marksOut` dims it once its player is out. */
  private drawPlayer(view: BoardView, notice: Notice | null, effectsOf: EffectsOfPlayer, place: BoardPlace, marksOut: boolean, swapProgress: number): void {
    const { x, y, cell, sides, bar, others } = place;
    const effects = effectsOf(view.swap?.active ?? 0, view, cell);
    const width = view.width * cell;
    const top = y + (view.height - view.visibleHeight) * cell;
    const height = view.visibleHeight * cell;
    const { unit } = edgeOf(height);
    const hasComboBeside = sides !== null && unit >= COMBO_UNIT;
    if (sides) {
      this.drawNext(view, sides.right, unit);
      this.drawHoldAndStreaks(view, sides.left, unit, hasComboBeside);
    }
    if (bar) this.drawGarbageBar(view, bar, cell);
    const main: Standing = { middle: x + width / 2, floor: top + height, height };
    const isMoving = view.swap !== undefined && swapProgress < 1 && others.length > 0 && view.swap.others.length === others.length && cell >= DETAIL_CELL;
    const motion = isMoving && !this.isReduced
      ? swapMotion(swapProgress, main, view.swap!.others.map((other, i) => standingOf(other, others[i]!)))
      : null;
    if (view.swap) this.drawOthers(view.swap, others, effectsOf, motion?.others, main, swapProgress);
    // Only the board shakes, and not what stands beside or over it.
    if (motion) this.drawMoving(view, motion.active, cell, effects);
    else this.drawBoard(view, x, y + Math.round(effects.shake * cell), cell, effects);
    if (isMoving && this.isReduced) this.batch.rect(x, y, width, view.height * cell, [...this.assets.colors.background.slice(0, 3), swapCover(swapProgress)] as unknown as Color);
    if (view.swap?.combo && !hasComboBeside && view.alive) this.drawSmallCombo(view.swap.combo, x, top, width, cell);
    if (sides && view.alive && view.swap && !motion) this.drawWarning(view.swap.framesLeft, x, top, width, height);
    if (marksOut && !view.alive) this.drawOut(view, x, y, cell);
    else if (cell >= DETAIL_CELL) {
      if (notice) this.drawNotice(notice, x + width / 2, top + unit * NOTICE_TOP, width, unit);
      if (view.alive && view.swap) this.drawCountdown(view.swap.framesLeft, x + width / 2, top, unit, notice);
    }
  }

  /** The time to the next swap, at the top of the screen. */
  private drawClock({ box: { x, y, width, height }, framesLeft, interval }: SwapClock): void {
    const { colors, font } = this.assets;
    const bar = Math.max(3, height * 0.14);
    const size = readable(height * 0.72);
    this.batch.text(`SWAP IN ${secondsLeft(framesLeft)}`, x + width / 2, y + (height - bar - size) / 2 - size * 0.08, size, colors.notice, { font, align: "center", maxWidth: width });
    this.drawBar({ x, y: y + height - bar, width, height: bar }, framesLeft / interval, framesLeft <= SWAP_WARNING_FRAMES ? colors.garbageReady : colors.garbageOnTheWay);
  }

  /** The boards that the player isn't on. */
  private drawOthers(swap: SwapView, places: readonly OtherPlace[], effectsOf: EffectsOfPlayer, moving: readonly Standing[] | undefined, main: Standing, progress: number): void {
    const { colors, font } = this.assets;
    swap.others.forEach((view, i) => {
      const place = places[i];
      if (!place) return;
      const { name, x, y, cell } = place;
      const isNext = i === 0;
      const text = `${isNext && name.width >= NEXT_NAME_WIDTH * interfaceScale() ? "NEXT: " : ""}${GAME_NAMES[view.gameMode].toUpperCase()}`;
      this.batch.text(text, name.x + name.width / 2, name.y, readable(name.height * 0.85), isNext ? colors.notice : colors.label, { font, align: "center", maxWidth: name.width * 0.88 });
      // Where the piece would land isn't worth a mark that small tiles would show like the stack.
      const board = { ...view, ghost: [] };
      const effects = (size: number) => effectsOf((swap.active + 1 + i) % (swap.others.length + 1), view, size);
      const isLeft = i === swap.others.length - 1;
      if (moving && isLeft) {
        // Drawn as large as it was, so that it doesn't lose its details on the way.
        const large = Math.max(cell, Math.round(main.height / view.visibleHeight));
        this.drawMoving(board, moving[i]!, large, effects(large), isNext ? 0 : progress);
        return;
      }
      const left = moving ? moving[i]!.middle - (view.width * cell) / 2 : x;
      this.drawBoard(board, left, y, cell, effects(cell));
      const shade = isNext ? (moving ? 1 - progress : 0) : 1;
      if (shade > 0) this.batch.rect(left, y, view.width * cell, view.height * cell, shadeOf(shade));
    });
  }

  /** A board on its way in a swap, drawn at `cell` and scaled to where it stands. `shade` is how far it is towards a later turn. */
  private drawMoving(view: BoardView, { middle, floor, height }: Standing, cell: number, effects: BoardEffects, shade = 0): void {
    const [width, full] = [view.width * cell, view.height * cell];
    this.batch.scaled(middle, floor, height / (view.visibleHeight * cell), () => {
      this.drawBoard(view, -width / 2, -full, cell, effects);
      if (shade > 0) this.batch.rect(-width / 2, -full, width, full, shadeOf(shade));
    });
  }

  private drawBar({ x, y, width, height }: Box, part: number, color: Color, empty = this.assets.colors.panel): void {
    this.batch.rect(x, y, width, height, empty);
    this.batch.rect(x, y, width * Math.max(0, Math.min(1, part)), height, color);
  }

  /** A swap combo that has no room beside the board, along the board's top edge. */
  private drawSmallCombo({ bonusPercent, framesLeft }: NonNullable<SwapView["combo"]>, x: number, top: number, width: number, cell: number): void {
    const { colors, font } = this.assets;
    const bar = Math.max(2, Math.round(cell / 3));
    this.drawBar({ x, y: top, width, height: bar }, framesLeft / SWAP_COMBO_FRAMES, colors.targets[0]!);
    const size = Math.min(width * 0.3, 24 * interfaceScale());
    if (size < SMALLEST_TEXT) return;
    this.batch.text(`+${bonusPercent}%`, x + width / 2, top + bar + 1, size, colors.notice, { font, align: "center", outline: true, maxWidth: width });
  }

  /** The last seconds before a swap: a frame around the board. */
  private drawWarning(framesLeft: number, x: number, top: number, width: number, height: number): void {
    if (framesLeft > SWAP_WARNING_FRAMES) return;
    const { colors } = this.assets;
    const { barGap } = edgeOf(height);
    const line = barGap - 1;
    for (const left of [x - line, x + width]) this.batch.rect(left, top - line, line, height + line * 2, colors.garbageReady);
    for (const y of [top - line, top + height]) this.batch.rect(x, y, width, line, colors.garbageReady);
  }

  /** The last seconds before a swap, one by one, in the middle of the board. A clear notice that is long pushes them down. */
  private drawCountdown(framesLeft: number, middle: number, top: number, unit: number, notice: Notice | null): void {
    if (framesLeft > SWAP_WARNING_FRAMES || framesLeft <= 0) return;
    const { colors, font } = this.assets;
    const seconds = secondsLeft(framesLeft);
    const left = framesLeft - (seconds - 1) * FRAMES_PER_SECOND;
    const size = readable(unit * COUNTDOWN);
    const noticeEnd = notice ? top + unit * NOTICE_TOP + noticeSizes(notice, unit).reduce((sum, line) => sum + line, 0) * LINE : top;
    const center = Math.max(top + (unit * UNITS) / 2, noticeEnd + size / 2);
    const scale = this.isReduced ? 1 : popScale(FRAMES_PER_SECOND - left);
    const [red, green, blue] = colors.notice;
    const strength = Math.max(COUNTDOWN_LEAST, Math.min(1, left / COUNTDOWN_FADE_FRAMES));
    this.batch.text(String(seconds), middle, center - (size * scale) / 2, size * scale, [red, green, blue, strength], { font, align: "center", outline: true });
  }

  /** A frame for each player who aims at it, one inside the other, and corners for an attacker, so that they differ in more than color. */
  private drawMark({ aimedAtBy, isAttacker }: BoardMark, view: BoardView, { x, y, cell }: BoardPlace): void {
    const { targets, attacker } = this.assets.colors;
    const line = edgeOf(view.visibleHeight * cell).mark;
    const hidden = (view.height - view.visibleHeight) * cell;
    const frame = (inset: number, length: number, thick: number, color: Color) => {
      const [left, top] = [x - thick + inset, y + hidden - thick + inset];
      const [right, bottom] = [x + view.width * cell + thick - inset, y + view.height * cell + thick - inset];
      const [across, down] = [(right - left) * length, (bottom - top) * length];
      for (const edge of [top, bottom - thick]) for (const from of [left, right - across]) this.batch.rect(from, edge, across, thick, color);
      for (const edge of [left, right - thick]) for (const from of [top, bottom - down]) this.batch.rect(edge, from, thick, down, color);
    };
    aimedAtBy.forEach((player, i) => frame(i * line, 0.5, line, targets[player % targets.length]!));
    if (isAttacker) frame(0, 0.25, line * 1.5, attacker);
  }

  private drawOut(view: BoardView, x: number, y: number, cell: number): void {
    const { font } = this.assets;
    const [width, height] = [view.width * cell, view.height * cell];
    this.batch.rect(x, y, width, height, OUT_SHADE);
    const size = readable(width * 0.3);
    this.batch.text("OUT", x + width / 2, y + (height - size) / 2, size, OUT_TEXT, { font, align: "center", outline: true, maxWidth: width });
  }

  /** One board with its top-left corner, hidden rows included, at x, y. */
  drawBoard(board: BoardView, x: number, y: number, cell: number, effects = NO_EFFECTS): void {
    const { batch } = this;
    const { looks } = effects;
    const isFusion = board.gameMode === "fusion";
    // What is still on its way back isn't in its place yet. A tile that has changed since is drawn as it is now.
    const returned = effects.returned.filter((c) => board.cells[c.y * board.width + c.x] === c.tile);
    const onTheWay = new Set(returned.filter(({ fallen }) => fallen < 1).map((c) => c.y * board.width + c.x));
    const view = onTheWay.size === 0 ? board : { ...board, cells: board.cells.map((tile, at) => (onTheWay.has(at) ? 0 : tile)) };
    const look = this.assets.boards[view.gameMode];
    const isFlat = this.isFlat(view, cell);
    const width = view.width * cell;
    const hidden = (view.height - view.visibleHeight) * cell;
    const visible = view.visibleHeight * cell;
    const line = edgeOf(visible).frame;

    batch.rect(x, y, width, hidden, look.hiddenRows);
    batch.rect(x - line, y + hidden, line, visible + line, look.frame);
    batch.rect(x + width, y + hidden, line, visible + line, look.frame);
    batch.rect(x, y + hidden + visible, width, line, look.frame);
    batch.rect(x, y + hidden, width, visible, look.fill);
    if (cell >= DETAIL_CELL) this.drawEmptyBoard(view, x, y + hidden, cell);
    // Marks where the hidden rows begin.
    batch.rect(x, y + hidden, width, 1, [...look.frame.slice(0, 3), 0.5] as unknown as Color);

    // A rising stack stands a little above its place, and the next row shows below it.
    const bottom = y + view.height * cell - this.drawRising(view, x, y + view.height * cell, cell, line);
    if (cell >= DETAIL_CELL) this.joins(view, x, bottom, cell, looks);
    if (cell < OUTLINE_CELL) this.drawOutline(view, x, bottom, cell);
    for (let i = 0; i < view.cells.length && cell >= OUTLINE_CELL; i++) {
      const tile = view.cells[i]!;
      if (tile === 0) continue;
      const [left, top] = [x + (i % view.width) * cell, bottom - (Math.floor(i / view.width) + 1) * cell];
      const look = looks.get(i);
      if (look) {
        this.movingTile(tile, look, x, bottom, i % view.width, Math.floor(i / view.width), cell, view);
        continue;
      }
      if (isFusion && cell >= DETAIL_CELL && this.assets.isSolid(tile)) this.overlay("solid base", (c) => this.assets.drawSolidBase(c, TILE_PIXELS), left, top, cell);
      this.tile(tile, left, top, cell, WHITE, isFlat);
    }
    for (const { x: column, y: row, tile, order, fallen } of returned) {
      if (fallen === 1) continue;
      const height = row + (view.visibleHeight + order - row) * (1 - fallen * fallen);
      this.tile(tile, x + column * cell, bottom - (height + 1) * cell, cell, WHITE);
    }
    if (cell >= DETAIL_CELL) {
      this.drawCrushedAndReturned({ crushed: effects.crushed, returned }, x, bottom, cell);
      for (const c of view.clearing) {
        // What is known to clear from now on shows that itself.
        if (onTheWay.has(c.y * view.width + c.x) || looks.get(c.y * view.width + c.x)?.clears) continue;
        const paint = (context: CanvasRenderingContext2D) => this.assets.drawClearing(context, TILE_PIXELS);
        this.batch.picture("clearing", TILE_PIXELS, paint, x + c.x * cell, bottom - (c.y + 1) * cell, cell, cell, WHITE);
      }
      for (const { x: column, y: row, tile, size, white } of effects.gone) {
        const inset = (cell * (1 - size)) / 2;
        this.detailTile(tile, x + column * cell + inset, bottom - (row + 1) * cell + inset, cell * size, cell * size, [1, 1, 1, size], white);
      }
      if (effects.drop) this.drawTrail(effects.drop, view, x, bottom, cell);
    }
    this.drawSinking(view, x, bottom, cell);
    if (view.alive) {
      // With a cursor over a falling piece, the piece is frozen, and its ghost would only cover what can be swapped.
      const isFrozen = view.cursor !== undefined && view.falling.length > 0;
      if (!isFrozen && cell >= OUTLINE_CELL) this.tiles(view.ghost, x, bottom, cell, [1, 1, 1, this.assets.ghost], isFlat);
      this.tiles(view.falling, x, bottom, cell, WHITE, isFlat);
      if (view.fallingHelper) this.markHelper(view.fallingHelper, view.falling, x, bottom, cell, WHITE);
      // A frozen shifter can't change.
      if (view.fallingBecomes && !isFrozen) this.drawShapesBeside(view, view.fallingBecomes, x, bottom, cell);
      if (isFrozen) this.drawFrozen(view, x, bottom, cell);
      if (view.cursor) this.drawCursor(view.cursor, x, bottom, cell, this.isLow(view) ? this.meterColor(view) : this.assets.colors.notice);
    }
  }

  /** A tile that isn't as it stands in the view. Nothing shows above the board. */
  private movingTile(tile: number, look: TileLook, x: number, bottom: number, column: number, row: number, cell: number, { gameMode, height: rows }: BoardView): void {
    if (look.alpha === 0 || row + look.up + look.height > rows + 0.001) return;
    const [width, height] = [cell * look.width, cell * look.height];
    const left = x + (column + 0.5 + look.across) * cell - width / 2;
    const top = bottom - (row + look.up) * cell - height;
    const tint: Color = [1, 1, 1, look.alpha];
    if (gameMode === "fusion" && this.assets.isSolid(tile)) this.batch.picture("solid base", TILE_PIXELS, (c) => this.assets.drawSolidBase(c, TILE_PIXELS), left, top, width, height, tint);
    this.detailTile(tile, left, top, width, height, tint, look.white);
  }

  /** Where a hard drop came down and what it hit, inside the board. */
  private drawTrail({ columns, rows, bottom: lowest, trail, line }: DropTrail, view: BoardView, x: number, bottom: number, cell: number): void {
    const slices = Math.floor(rows * TRAIL_SLICES);
    for (const column of columns) {
      for (let i = 0; i < slices; i++) {
        const top = column.top + (i + 1) / TRAIL_SLICES;
        if (top > view.height) break;
        this.batch.rect(x + column.x * cell, bottom - top * cell, cell, cell / TRAIL_SLICES, [1, 1, 1, TRAIL_ALPHA * trail * (1 - i / slices)]);
      }
    }
    if (line === 0) return;
    const grown = (1 - line) * LINE_GROWTH;
    const from = Math.max(0, Math.min(...columns.map((column) => column.x)) - grown);
    const to = Math.min(view.width, Math.max(...columns.map((column) => column.x)) + 1 + grown);
    const height = Math.max(1, cell * LINE_HEIGHT);
    this.batch.rect(x + from * cell, bottom - lowest * cell - height, (to - from) * cell, height, [1, 1, 1, line]);
  }

  /** Its rows, and a stud outside each corner. */
  private drawEmptyBoard({ gameMode, width, visibleHeight }: BoardView, x: number, y: number, cell: number): void {
    const row = [width * TILE_PIXELS, TILE_PIXELS] as const;
    for (let i = 0; i < visibleHeight; i++) {
      this.batch.picture(`row ${gameMode} ${width}`, row, (c) => this.assets.drawRow(c, gameMode, width, TILE_PIXELS), x, y + i * cell, width * cell, cell, WHITE);
    }
    const size = edgeOf(visibleHeight * cell).stud;
    for (const left of [x - size, x + width * cell]) {
      for (const top of [y - size, y + visibleHeight * cell]) {
        this.batch.picture(`corner ${gameMode}`, TILE_PIXELS, (c) => this.assets.drawCorner(c, gameMode, TILE_PIXELS), left, top, size, size, WHITE);
      }
    }
  }

  /** A plate with round corners. */
  private plate(x: number, y: number, width: number, height: number, cell: number, color: Color): void {
    const round = Math.min(Math.round(cell * PLATE_CORNER), width / 2, height / 2);
    this.batch.rect(x + round, y, width - round * 2, height, color);
    this.batch.rect(x, y + round, round, height - round * 2, color);
    this.batch.rect(x + width - round, y + round, round, height - round * 2, color);
    for (const [i, left, top] of [[0, x, y], [1, x + width - round, y], [2, x, y + height - round], [3, x + width - round, y + height - round]] as const) {
      const paint = (c: CanvasRenderingContext2D) => {
        c.fillStyle = "#fff";
        c.beginPath();
        c.rect(0, 0, TILE_PIXELS, TILE_PIXELS);
        c.clip();
        c.beginPath();
        c.arc(i % 2 === 0 ? TILE_PIXELS : 0, i < 2 ? TILE_PIXELS : 0, TILE_PIXELS, 0, Math.PI * 2);
        c.fill();
      };
      this.batch.picture(`round ${i}`, TILE_PIXELS, paint, left, top, round, round, color);
    }
  }

  /** The sinking piece, and above the board what it has crushed, in the columns where it will come back. */
  private drawSinking({ sinking, width, visibleHeight, height }: BoardView, x: number, bottom: number, cell: number): void {
    if (!sinking) return;
    if (cell >= DETAIL_CELL) {
      // Once more, over what is still fading where it is now.
      this.tiles(sinking.piece, x, bottom, cell, WHITE);
      for (const c of sinking.piece) this.overlay("sinking", (context) => this.assets.drawSinking(context, TILE_PIXELS), x + c.x * cell, bottom - (c.y + 1) * cell, cell);
    }
    const tallest = Math.max(0, ...sinking.crushed.map((c) => c.y + 1));
    // All of a column fits in the hidden rows.
    const size = Math.min(WAITING_TILE, (height - visibleHeight) / Math.max(1, tallest)) * cell;
    const floor = bottom - visibleHeight * cell;
    for (let column = 0; column < width; column++) {
      const own = sinking.crushed.filter((c) => c.x === column);
      for (const c of own) this.tile(c.tile, x + (column + 0.5) * cell - size / 2, floor - (c.y + 1) * size, size, WHITE);
    }
  }

  /** Crushed tiles crack and are pressed flat. A frame fades around those that have come back. */
  private drawCrushedAndReturned({ crushed, returned }: Pick<BoardEffects, "crushed" | "returned">, x: number, bottom: number, cell: number): void {
    const line = Math.max(1, Math.round(cell / 12));
    for (const { x: column, y: row, mark, fallen } of returned) {
      if (fallen < 1 || mark === 0) continue;
      this.frame(x + column * cell, bottom - (row + 1) * cell, cell, cell, line, [1, 1, 1, mark]);
    }
    for (const { x: column, y: row, tile, progress } of crushed) {
      const [width, height] = [cell * (1 + progress * 0.5), cell * (1 - progress * 0.7)];
      const [left, top] = [x + (column + 0.5) * cell - width / 2, bottom - row * cell - height];
      const tint: Color = [1, 1, 1, 1 - progress * progress];
      this.batch.picture(TILE_KEYS[tile]!, TILE_PIXELS, (c) => this.assets.drawTile(c, tile, TILE_PIXELS), left, top, width, height, tint);
      this.batch.picture("crushed", TILE_PIXELS, (c) => this.assets.drawCrushed(c, TILE_PIXELS), left, top, width, height, tint);
    }
  }

  /** Ice over the piece, and above it how much longer it can stay. */
  private drawFrozen(view: BoardView, x: number, bottom: number, cell: number): void {
    if (cell < DETAIL_CELL) return;
    const { falling, swapMeter } = view;
    for (const c of falling) this.overlay("frozen", (context) => this.assets.drawFrozen(context, TILE_PIXELS), x + c.x * cell, bottom - (c.y + 1) * cell, cell);
    if (!swapMeter) return;
    const [width, height] = [cell * 2.4, Math.max(4, Math.round(cell * 0.28))];
    const columns = falling.map((c) => c.x);
    const middle = ((Math.min(...columns) + Math.max(...columns) + 1) / 2) * cell;
    const left = Math.max(0, Math.min(view.width * cell - width, middle - width / 2));
    const top = bottom - (Math.max(...falling.map((c) => c.y)) + 1) * cell - height * 1.8;
    this.drawMeter(swapMeter, x + left, top, width, height, this.meterColor(view));
  }

  private markHelper(helper: HelperKind, cells: readonly PlacedTile[], x: number, bottom: number, cell: number, tint: Color): void {
    if (helper === "shifter" && cell >= PIECE_OUTLINE_CELL) this.outline(cells, x, bottom, cell, tint);
    if (cell < DETAIL_CELL) return;
    const paint = (context: CanvasRenderingContext2D) => this.assets.drawHelperMark(context, helper, TILE_PIXELS);
    for (const c of cells) this.overlay(`helper ${helper}`, paint, x + c.x * cell, bottom - (c.y + 1) * cell, cell, tint);
  }

  private frame(x: number, y: number, width: number, height: number, line: number, color: Color): void {
    this.batch.rect(x, y, width, line, color);
    this.batch.rect(x, y + height - line, width, line, color);
    this.batch.rect(x, y + line, line, height - line * 2, color);
    this.batch.rect(x + width - line, y + line, line, height - line * 2, color);
  }

  private isLow({ swapMeter }: BoardView): boolean {
    return swapMeter !== undefined && swapMeter.left <= swapMeter.full * LOW;
  }

  /** Blinks while the last of it is being used up. */
  private meterColor(view: BoardView): Color {
    const { meter, meterLow, notice } = this.assets.colors;
    if (!this.isLow(view)) return meter;
    return view.cursor && Math.floor(view.swapMeter!.left / 6) % 2 === 1 ? notice : meterLow;
  }

  /** What is left, against the right end, with a gap at every full second. */
  private drawMeter({ left, full }: { left: number; full: number }, x: number, y: number, width: number, height: number, color: Color): void {
    const { colors } = this.assets;
    const line = Math.max(1, Math.round(height / 7));
    this.batch.rect(x - line, y - line, width + line * 2, height + line * 2, colors.frame);
    this.batch.rect(x, y, width, height, colors.panel);
    const part = (left / full) * width;
    this.batch.rect(x + width - part, y, part, height, color);
    for (let second = FRAMES_PER_SECOND; second < full; second += FRAMES_PER_SECOND) {
      this.batch.rect(x + width - (second / full) * width, y, line, height, colors.frame);
    }
  }

  /** What a shifter in play can become, above it, or below it at the top of the board. */
  private drawShapesBeside({ falling, width, height }: BoardView, others: readonly PiecePreview[], x: number, bottom: number, cell: number): void {
    if (falling.length === 0 || cell < DETAIL_CELL) return;
    const small = cell * OTHER_SHAPES;
    const plate = { width: rowWidth(others, small) + small, height: small * 2.6 };
    const columns = falling.map((c) => c.x);
    const middle = x + ((Math.min(...columns) + Math.max(...columns) + 1) / 2) * cell;
    const left = Math.max(x, Math.min(x + width * cell - plate.width, middle - plate.width / 2));
    const top = Math.max(...falling.map((c) => c.y)) + 1;
    const isAbove = top * cell + plate.height + small / 2 <= height * cell;
    const plateTop = isAbove ? bottom - top * cell - small / 2 - plate.height : bottom - Math.min(...falling.map((c) => c.y)) * cell + small / 2;
    this.plate(left, plateTop, plate.width, plate.height, cell, this.assets.colors.panel);
    this.shapesInRow(others, left + plate.width / 2, plateTop + plate.height / 2, small, WHITE);
  }

  /** A line around cells that belong together. */
  private outline(cells: readonly PlacedTile[], x: number, bottom: number, cell: number, color: Color): void {
    const line = Math.max(1, Math.round(cell / 9));
    const has = (column: number, row: number) => cells.some((c) => c.x === column && c.y === row);
    for (const c of cells) {
      const [left, top] = [x + c.x * cell, bottom - (c.y + 1) * cell];
      if (!has(c.x - 1, c.y)) this.batch.rect(left, top, line, cell, color);
      if (!has(c.x + 1, c.y)) this.batch.rect(left + cell - line, top, line, cell, color);
      if (!has(c.x, c.y + 1)) this.batch.rect(left, top, cell, line, color);
      if (!has(c.x, c.y - 1)) this.batch.rect(left, top + cell - line, cell, line, color);
    }
  }

  private shapesInRow(pieces: readonly PiecePreview[], centerX: number, centerY: number, cell: number, tint: Color): void {
    let left = centerX - rowWidth(pieces, cell) / 2;
    for (const piece of pieces) {
      this.tiles(piece.cells, left, centerY + (piece.height * cell) / 2, cell, tint);
      left += (piece.width + SHAPE_GAP) * cell;
    }
  }

  /** The stack as one shape with a bright edge, for the smallest boards. */
  private drawOutline(view: BoardView, x: number, bottom: number, cell: number): void {
    const [red, green, blue] = this.assets.boards[view.gameMode].frame;
    // Lighter than the frame, which some games have rather dark.
    const light = (part: number) => part + (1 - part) * OUTLINE_LIGHT;
    const edge: Color = [light(red), light(green), light(blue), 1];
    const tops = columnTops(view);
    tops.forEach((top, i) => {
      if (top === 0) return;
      const [left, y] = [x + i * cell, bottom - top * cell];
      this.batch.rect(left, y, cell, top * cell, [red, green, blue, STACK_SHADE]);
      this.batch.rect(left, y, cell, 1, edge);
      // The sides that stand out over the neighbors.
      const over = (neighbor: number | undefined) => Math.max(0, top - (neighbor ?? top)) * cell;
      this.batch.rect(left, y, 1, over(tops[i - 1]), edge);
      this.batch.rect(left + cell - 1, y, 1, over(tops[i + 1]), edge);
    });
  }

  private drawCursor(cursor: { x: number; y: number; width: number }, x: number, bottom: number, cell: number, color: Color): void {
    const [left, top, width] = [x + cursor.x * cell, bottom - (cursor.y + 1) * cell, cursor.width * cell];
    if (cell < DETAIL_CELL) return this.batch.rect(left, top + cell / 3, width, cell / 3, color);
    const pixels = cursor.width * TILE_PIXELS;
    // Painted in the top part of a square picture.
    const paint = (context: CanvasRenderingContext2D) => this.assets.drawCursor(context, pixels, TILE_PIXELS);
    this.batch.picture(`cursor ${cursor.width}`, pixels, paint, left, top, width, width, color);
  }

  /** The part of the next row that has come in already. Returns how far the stack is raised, in pixels. */
  private drawRising(view: BoardView, x: number, floor: number, cell: number, line: number): number {
    if (!view.rising) return 0;
    const raised = Math.round((view.rising.sixteenths * cell) / 16);
    if (raised === 0) return 0;
    const isFlat = this.isFlat(view, cell);
    view.rising.row.forEach((tile, i) => this.tile(tile, x + i * cell, floor - raised, cell, INCOMING_ROW, isFlat));
    // Covers what is still below the floor.
    this.batch.rect(x, floor, view.width * cell, cell - raised, this.assets.colors.background);
    this.batch.rect(x - line, floor, view.width * cell + line * 2, line, this.assets.boards[view.gameMode].frame);
    return raised;
  }

  /** Bridges between equal neighbors, under the tiles. Hidden rows don't match, so nothing joins there. */
  private joins(view: BoardView, x: number, bottom: number, cell: number, looks: BoardEffects["looks"]): void {
    const { width, cells } = view;
    const visible = width * view.visibleHeight;
    const { thickness, fillsSquares } = this.assets.joint;
    const thick = cell * thickness;
    const inset = (cell - thick) / 2;
    /** How a bridge looks between tiles of which some aren't as they stand in the view. */
    const bridge = (color: Color, ...tiles: number[]) => {
      const least = (value: "joined" | "alpha" | "height") => Math.min(...tiles.map((at) => looks.get(at)?.[value] ?? 1));
      const white = Math.max(...tiles.map((at) => looks.get(at)?.white ?? 0));
      const light = (part: number) => part + (1 - part) * white;
      const tint: Color = [light(color[0]), light(color[1]), light(color[2]), color[3] * least("alpha")];
      return { grown: least("joined"), flat: least("height"), tint };
    };
    const movingJoin = (at: number, isUpwards: boolean, color: Color) => {
      const { grown, flat, tint } = bridge(color, at, at + (isUpwards ? width : 1));
      if (grown === 0 || tint[3] === 0) return;
      const size = thick * grown * flat;
      const [left, floor] = [x + (at % width) * cell, bottom - Math.floor(at / width) * cell];
      if (isUpwards) this.batch.rect(left + (cell - size) / 2, floor - cell * 1.5, size, cell, tint);
      else this.batch.rect(left + cell / 2, floor - (cell * flat + size) / 2, cell, size, tint);
    };
    const isMoving = (...cells: number[]) => looks.size > 0 && cells.some((at) => looks.has(at));
    for (let i = 0; i < visible; i++) {
      const tile = cells[i]!;
      if (tile === 0 || !this.assets.joins(tile)) continue;
      const left = x + (i % width) * cell;
      const top = bottom - (Math.floor(i / width) + 1) * cell;
      const color = this.assets.tileColor(tile);
      if (i % width < width - 1 && cells[i + 1] === tile) {
        if (isMoving(i, i + 1)) movingJoin(i, false, color);
        else this.batch.rect(left + cell / 2, top + inset, cell, thick, color);
      }
      if (i + width >= visible || cells[i + width] !== tile) continue;
      if (isMoving(i, i + width)) movingJoin(i, true, color);
      else this.batch.rect(left + inset, top - cell / 2, thick, cell, color);
      // Without this, four in a square have a hole in the middle.
      if (!fillsSquares || i % width === width - 1 || cells[i + 1] !== tile || cells[i + width + 1] !== tile) continue;
      const square = [i, i + 1, i + width, i + width + 1];
      const { grown, tint } = isMoving(...square) ? bridge(color, ...square) : { grown: 1, tint: color };
      if (grown > 0 && tint[3] > 0) this.batch.rect(left + cell - (cell * grown) / 2, top - (cell * grown) / 2, cell * grown, cell * grown, tint);
    }
  }

  private drawNext(view: BoardView, column: Box, unit: number): void {
    if (view.next.length === 0) return;
    const small = previewCell(column, unit);
    const rows = view.gameMode === "fusion" ? NEXT_ROWS_FUSION : view.gameMode === "capsule" ? NEXT_ROWS_CAPSULE : NEXT_ROWS;
    const inside = this.box("Next", column, view.next.length * rows * small, unit);
    view.next.forEach((piece, i) => this.preview(piece, column.x + column.width / 2, inside + (i + 0.5) * rows * small, small));
  }

  /** A quiet box with a heading, as high as what goes in below it. Returns where that begins. */
  private box(heading: string, { x, y, width }: Box, height: number, unit: number): number {
    const { colors, font } = this.assets;
    const padding = Math.max(2, unit * PADDING);
    const size = readable(unit * HEADING);
    const top = size * LINE + padding;
    this.batch.rect(x, y, width, top + height + padding / 2, colors.panel);
    this.batch.text(heading, x + padding, y + padding / 2, size, colors.label, { font, maxWidth: width - padding * 2 });
    return y + top;
  }

  /** Down the left column. The round's numbers are at its bottom. */
  private drawHoldAndStreaks(view: BoardView, column: Box, unit: number, hasCombo: boolean): void {
    const { colors, font } = this.assets;
    const { x, width } = column;
    const right = x + width;
    const options = { font, align: "right", maxWidth: width } as const;
    const [heading, value] = [readable(unit * HEADING * 0.9), readable(unit * VALUE)];
    const [bar, gap] = [Math.max(4, unit * 0.4), Math.max(3, unit * 0.4)];
    // For the frame of a meter.
    const edge = Math.max(1, Math.round(bar / 7));
    let top = column.y;
    if (view.hold) {
      const { piece, available } = view.hold;
      const small = previewCell(column, unit);
      const height = small * (view.gameMode === "fusion" ? 3 : 2.3);
      const inside = this.box("Hold", column, height, unit);
      if (piece) this.preview(piece, x + width / 2, inside + height / 2, small, available ? WHITE : UNAVAILABLE);
      top = inside + height + Math.max(2, unit * PADDING) / 2 + gap;
    }
    if (view.swapMeter) {
      const isLow = this.isLow(view);
      const label = view.swapMeter.left === 0 ? "Swap empty" : isLow ? "Swap low" : "Swap";
      this.batch.text(label, right, top, heading, isLow ? colors.meterLow : colors.label, options);
      this.drawMeter(view.swapMeter, x + edge, top + heading * LINE, width - edge * 2, bar, this.meterColor(view));
      top += heading * LINE + bar + gap;
    }
    if (view.sharedChain) {
      const { length, left, full } = view.sharedChain;
      // Out of time, only a piece that is still settling can go on with it.
      const color: Color = left > 0 ? colors.chain : colors.label;
      this.batch.text("Chain", right, top, heading, colors.label, options);
      this.batch.text(String(length), right, top + heading, value, color, options);
      this.drawMeter({ left, full }, x + edge, top + heading + value * LINE, width - edge * 2, bar, color);
      top += heading + value * LINE + bar + gap;
    }
    if (hasCombo && view.swap?.combo) {
      const { bonusPercent, framesLeft } = view.swap.combo;
      this.batch.text("Swap combo", right, top, heading, colors.label, options);
      this.batch.text(`+${bonusPercent}%`, right, top + heading, value, colors.notice, options);
      this.drawBar({ x, y: top + heading + value * LINE, width, height: bar }, framesLeft / SWAP_COMBO_FRAMES, colors.targets[0]!);
      top += heading + value * LINE + bar + gap;
    }
    for (const { kind, length } of view.streaks) {
      if (kind === "chain" && view.sharedChain) continue;
      this.batch.text(STREAK_NAMES[kind], right, top, heading, colors.label, options);
      this.batch.text(String(length), right, top + heading, value, colors.notice, options);
      top += heading + value * LINE + gap / 2;
    }
  }

  /** Waiting garbage as high as the rows it will fill, what lands soonest at the bottom (GDD 7). */
  private drawGarbageBar(view: BoardView, { box, more }: NonNullable<BoardPlace["bar"]>, cell: number): void {
    if (view.waitingGarbage === 0) return;
    const { colors, font } = this.assets;
    const { parts, moreRows } = barParts(view, cell);
    const floor = box.y + box.height;
    for (const { bottom, height, onTheWay } of parts) this.batch.rect(box.x, floor - bottom - height, box.width, height, onTheWay ? colors.garbageOnTheWay : colors.garbageReady);
    if (moreRows === 0) return;
    const text = `${more.width >= PLUS_WIDTH ? "+" : ""}${moreRows}`;
    this.batch.text(text, more.x + more.width, more.y - 1, readable(more.height * 0.9), colors.notice, { font, align: "right", maxWidth: more.width });
  }

  /** Outlined text without a box (GDD 8). The first line is the largest. */
  private drawNotice({ lines, strength, scale: popping = 1 }: Notice, centerX: number, y: number, width: number, unit: number): void {
    const { colors, font } = this.assets;
    const [red, green, blue] = colors.notice;
    const scale = this.isReduced ? 1 : popping;
    const sizes = noticeSizes({ lines }, unit);
    // It grows around its middle.
    const middle = y + (sizes.reduce((sum, size) => sum + size, 0) * LINE) / 2;
    let top = middle + (y - middle) * scale;
    lines.forEach((line, i) => {
      const size = sizes[i]! * scale;
      this.batch.text(line, centerX, top, size, [red, green, blue, strength], {
        font,
        align: "center",
        outline: true,
        maxWidth: width * 0.94 * scale,
      });
      top += size * LINE;
    });
  }

  private preview(piece: PiecePreview, centerX: number, centerY: number, cell: number, tint = WHITE): void {
    const left = centerX - (piece.width * cell) / 2;
    // A shifter makes room below for what it can become.
    const bottom = centerY + (piece.height / 2 - (piece.becomes ? 0.5 : 0)) * cell;
    this.tiles(piece.cells, left, bottom, cell, tint);
    if (piece.helper) this.markHelper(piece.helper, piece.cells, left, bottom, cell, tint);
    if (piece.becomes) this.shapesInRow(piece.becomes, centerX, centerY + cell * 1.1, cell * OTHER_SHAPES, tint);
  }

  /** Something over or under one tile. */
  private overlay(key: string, paint: (context: CanvasRenderingContext2D) => void, x: number, y: number, cell: number, tint = WHITE): void {
    this.batch.picture(key, TILE_PIXELS, paint, x, y, cell, cell, tint);
  }

  /** Whether a board's tiles are plain squares at this size. */
  private isFlat({ gameMode }: BoardView, cell: number): boolean {
    return cell < DETAIL_CELL && gameMode !== "fusion" && this.assets.flatSmallBoards;
  }

  private tiles(cells: readonly PlacedTile[], x: number, bottom: number, cell: number, tint: Color, isFlat = false): void {
    for (const c of cells) this.tile(c.tile, x + c.x * cell, bottom - (c.y + 1) * cell, cell, tint, isFlat);
  }

  /** `flash` is how far the tile turns white, from 0 to 1, or a Capsule tile its own color. */
  private detailTile(tile: number, x: number, y: number, width: number, height: number, tint: Color, flash = 0): void {
    const draw = (color: Color, white: number) => this.batch.picture(TILE_KEYS[tile]!, TILE_PIXELS, (c) => this.assets.drawTile(c, tile, TILE_PIXELS), x, y, width, height, color, white);
    if (flash === 0 || !isCapsuleTile(tile)) return draw(tint, flash);
    draw(tint, 0);
    const [red, green, blue] = this.assets.tileColor(tile).map((value) => value + (1 - value) * GLOW_LIGHT) as unknown as Color;
    draw([red, green, blue, tint[3] * flash], 1);
  }

  private tile(tile: number, x: number, y: number, cell: number, tint: Color, isFlat = false): void {
    if (isFlat) return this.batch.rect(x, y, cell, cell, this.assets.tileColor(tile));
    if (cell >= DETAIL_CELL) return this.detailTile(tile, x, y, cell, cell, tint);
    // Painted at the very size it is shown, because shrinking would blur away the few pixels there are.
    const pixels = Math.max(1, Math.round(cell * window.devicePixelRatio));
    this.batch.picture(smallKeys(pixels)[tile]!, pixels, (c) => this.assets.drawSmallTile(c, tile, pixels), x, y, cell, cell, tint);
  }
}

/** The height of a line of text, as a part of its size. */
const LINE = 1.25;

/** The cells of pieces beside a board. The widest have four. */
const previewCell = ({ width }: Box, unit: number) => Math.min(unit * PREVIEW_CELL, width / 4.4);

/** Where there is little room, `maxWidth` still makes text narrower. */
const readable = (size: number) => Math.max(SMALLEST_TEXT, size);

/** The names of tiles' pictures, by tile. Made once, because 99 boards ask for thousands of them in every frame. */
const TILE_KEYS = Array.from({ length: 256 }, (_, tile) => `tile ${tile}`);
const SMALL_KEYS: string[][] = [];

function smallKeys(pixels: number): string[] {
  return (SMALL_KEYS[pixels] ??= Array.from({ length: 256 }, (_, tile) => `small ${tile} ${pixels}`));
}

/** Counts down to 1 and never shows 0. */
function secondsLeft(frames: number): number {
  return Math.max(1, Math.ceil(frames / FRAMES_PER_SECOND));
}
