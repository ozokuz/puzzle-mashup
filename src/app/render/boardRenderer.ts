import type { BoardView, PiecePreview, PlacedTile, Streak } from "../../core/boardView";
import type { Notice } from "../ui/notices";
import type { AssetSet, Color } from "../assets/assets";
import { SpriteBatch } from "./spriteBatch";

const WHITE: Color = [1, 1, 1, 1];
const GHOST: Color = [1, 1, 1, 0.3];
/** A row that can't be used until it has come in whole. */
const INCOMING_ROW: Color = [0.45, 0.45, 0.5, 1];
/** A held piece that can't be used again yet. */
const UNAVAILABLE: Color = [1, 1, 1, 0.35];
const STREAK_NAMES: Record<Streak["kind"], string> = { combo: "COMBO", backToBack: "BACK-TO-BACK", chain: "CHAIN" };
const TILE_PIXELS = 64;
/** Below this many pixels per cell, tiles are flat colors. */
const DETAIL_CELL = 10;
const MARGIN = 24;
/** Thickness of the bridge between joined tiles, in cells. */
const JOIN = 0.56;
/** Width of waiting garbage, in cells. */
const INCOMING_CELLS = 4;
/** Width of the column beside a board, in cells. */
const SIDE_CELLS = 5;

/** What a shifter can become, in parts of the cells it is drawn with. */
const OTHER_SHAPES = 0.4;
/** They are small, and flat colors would hide which game each belongs to. */
const OTHER_SHAPES_DETAIL = 5;
/** Between those shapes, in their own cells. */
const SHAPE_GAP = 1;

const rowWidth = (pieces: readonly PiecePreview[], cell: number) => pieces.reduce((sum, { width }) => sum + width + SHAPE_GAP, -SHAPE_GAP) * cell;

/** Draws every board on the one canvas. It reads views and changes nothing. */
export class BoardRenderer {
  private readonly batch: SpriteBatch;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly assets: AssetSet,
  ) {
    this.batch = new SpriteBatch(canvas);
  }

  /** Local players' boards, side by side at the largest size that fits. */
  draw(views: readonly BoardView[], notices: readonly (Notice | null)[]): void {
    this.drawFrame((width, height) => this.drawLocalBoards(views, notices, width, height));
  }

  /** One picture on the canvas. `paint` gets the canvas size and draws boards into it. */
  drawFrame(paint: (width: number, height: number) => void): void {
    const { width, height } = this.batch.begin(this.assets.colors.background);
    paint(width, height);
    this.batch.end();
  }

  /** Fills an area at the canvas's top left. */
  drawLocalBoards(views: readonly BoardView[], notices: readonly (Notice | null)[], width: number, height: number): void {
    const columnWidth = width / Math.max(1, views.length);
    views.forEach((view, i) => {
      const cell = Math.floor(
        Math.min((height - MARGIN * 2) / view.height, (columnWidth - MARGIN * 2) / (view.width + SIDE_CELLS * 2)),
      );
      const x = Math.round(columnWidth * (i + 0.5) - (view.width * cell) / 2);
      const y = Math.round((height - view.height * cell) / 2);
      this.drawBoard(view, x, y, cell);
      const top = y + (view.height - view.visibleHeight) * cell;
      this.drawNext(view, x + view.width * cell + cell, top, cell);
      const used = this.drawHoldAndStreaks(view, x - cell, top, cell);
      this.drawIncoming(view, x - cell, used, y + view.height * cell, cell);
      const notice = notices[i];
      if (notice) this.drawNotice(notice, x + (view.width * cell) / 2, top + cell * 4, view.width * cell, cell);
    });
  }

  /** One board with its top-left corner, hidden rows included, at x, y. */
  drawBoard(view: BoardView, x: number, y: number, cell: number): void {
    const { batch } = this;
    const { colors } = this.assets;
    const width = view.width * cell;
    const hidden = (view.height - view.visibleHeight) * cell;
    const visible = view.visibleHeight * cell;
    const line = Math.max(1, Math.round(cell / 10));

    batch.rect(x, y, width, hidden, colors.hiddenRows);
    batch.rect(x - line, y + hidden, line, visible + line, colors.boardFrame);
    batch.rect(x + width, y + hidden, line, visible + line, colors.boardFrame);
    batch.rect(x, y + hidden + visible, width, line, colors.boardFrame);
    batch.rect(x, y + hidden, width, visible, colors.boardFill);
    if (cell >= DETAIL_CELL) {
      for (let i = 1; i < view.width; i++) batch.rect(x + i * cell, y + hidden, 1, visible, colors.boardGrid);
      for (let i = 1; i < view.visibleHeight; i++) batch.rect(x, y + hidden + i * cell, width, 1, colors.boardGrid);
    }
    // Marks where the hidden rows begin.
    batch.rect(x, y + hidden, width, 1, [...colors.boardFrame.slice(0, 3), 0.5] as unknown as Color);

    // A rising stack stands a little above its place, and the next row shows below it.
    const bottom = y + view.height * cell - this.drawRising(view, x, y + view.height * cell, cell, line);
    if (cell >= DETAIL_CELL) this.joins(view, x, bottom, cell);
    for (let i = 0; i < view.cells.length; i++) {
      const tile = view.cells[i]!;
      if (tile === 0) continue;
      this.tile(tile, x + (i % view.width) * cell, bottom - (Math.floor(i / view.width) + 1) * cell, cell, WHITE);
    }
    if (cell >= DETAIL_CELL) {
      for (const c of view.clearing) {
        const paint = (context: CanvasRenderingContext2D) => this.assets.drawClearing(context, TILE_PIXELS);
        this.batch.picture("clearing", TILE_PIXELS, paint, x + c.x * cell, bottom - (c.y + 1) * cell, cell, cell, WHITE);
      }
    }
    if (view.alive) {
      this.tiles(view.ghost, x, bottom, cell, GHOST);
      this.tiles(view.falling, x, bottom, cell, WHITE);
      if (view.fallingBecomes) this.drawShifter(view, view.fallingBecomes, x, bottom, cell);
      if (view.cursor) this.drawCursor(view.cursor, x, bottom, cell);
    }
  }

  /** The outline of a shifter in play, and its other shapes above it, or below it at the top of the board. */
  private drawShifter({ falling, width, height }: BoardView, others: readonly PiecePreview[], x: number, bottom: number, cell: number): void {
    this.outline(falling, x, bottom, cell, WHITE);
    if (falling.length === 0 || cell < DETAIL_CELL) return;
    const small = cell * OTHER_SHAPES;
    const plate = { width: rowWidth(others, small) + small, height: small * 2.6 };
    const columns = falling.map((c) => c.x);
    const middle = x + ((Math.min(...columns) + Math.max(...columns) + 1) / 2) * cell;
    const left = Math.max(x, Math.min(x + width * cell - plate.width, middle - plate.width / 2));
    const top = Math.max(...falling.map((c) => c.y)) + 1;
    const isAbove = top * cell + plate.height + small / 2 <= height * cell;
    const plateTop = isAbove ? bottom - top * cell - small / 2 - plate.height : bottom - Math.min(...falling.map((c) => c.y)) * cell + small / 2;
    this.batch.rect(left, plateTop, plate.width, plate.height, this.assets.colors.panel);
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
      this.tiles(piece.cells, left, centerY + (piece.height * cell) / 2, cell, tint, OTHER_SHAPES_DETAIL);
      left += (piece.width + SHAPE_GAP) * cell;
    }
  }

  private drawCursor(cursor: { x: number; y: number; width: number }, x: number, bottom: number, cell: number): void {
    const [left, top, width] = [x + cursor.x * cell, bottom - (cursor.y + 1) * cell, cursor.width * cell];
    if (cell < DETAIL_CELL) return this.batch.rect(left, top + cell / 3, width, cell / 3, this.assets.colors.notice);
    const pixels = cursor.width * TILE_PIXELS;
    // Pictures are square, so the cursor is painted in the top part of one.
    const paint = (context: CanvasRenderingContext2D) => this.assets.drawCursor(context, pixels, TILE_PIXELS);
    this.batch.picture(`cursor ${cursor.width}`, pixels, paint, left, top, width, width, WHITE);
  }

  /** The part of the next row that has come in already. Returns how far the stack is raised, in pixels. */
  private drawRising(view: BoardView, x: number, floor: number, cell: number, line: number): number {
    if (!view.rising) return 0;
    const raised = Math.round((view.rising.sixteenths * cell) / 16);
    if (raised === 0) return 0;
    view.rising.row.forEach((tile, i) => this.tile(tile, x + i * cell, floor - raised, cell, INCOMING_ROW));
    // Covers what is still below the floor.
    this.batch.rect(x, floor, view.width * cell, cell - raised, this.assets.colors.background);
    this.batch.rect(x - line, floor, view.width * cell + line * 2, line, this.assets.colors.boardFrame);
    return raised;
  }

  /** Bridges between equal neighbors, under the tiles. Hidden rows don't match, so nothing joins there. */
  private joins(view: BoardView, x: number, bottom: number, cell: number): void {
    const { width, cells } = view;
    const visible = width * view.visibleHeight;
    const thick = cell * JOIN;
    const inset = (cell - thick) / 2;
    for (let i = 0; i < visible; i++) {
      const tile = cells[i]!;
      if (tile === 0 || !this.assets.joins(tile)) continue;
      const left = x + (i % width) * cell;
      const top = bottom - (Math.floor(i / width) + 1) * cell;
      const color = this.assets.tileColor(tile);
      if (i % width < width - 1 && cells[i + 1] === tile) this.batch.rect(left + cell / 2, top + inset, cell, thick, color);
      if (i + width < visible && cells[i + width] === tile) this.batch.rect(left + inset, top - cell / 2, thick, cell, color);
    }
  }

  private drawNext(view: BoardView, x: number, y: number, cell: number): void {
    const { colors, font } = this.assets;
    const small = cell * 0.8;
    const width = small * 5;
    if (view.next.length === 0) return;
    this.batch.text("NEXT", x, y, cell * 0.6, colors.label, { font });
    view.next.forEach((piece, i) => {
      const top = y + cell + i * small * 3.4;
      this.batch.rect(x, top, width, small * 3.2, colors.panel);
      this.preview(piece, x + width / 2, top + small * 1.6, small);
    });
  }

  /** Left of the board, against its edge at `right`. Returns where it ends. */
  private drawHoldAndStreaks(view: BoardView, right: number, y: number, cell: number): number {
    const { colors, font } = this.assets;
    const small = cell * 0.8;
    const width = small * 5;
    let top = y;
    if (view.hold) {
      const { piece, available } = view.hold;
      this.batch.text("HOLD", right, top, cell * 0.6, colors.label, { font, align: "right" });
      this.batch.rect(right - width, top + cell, width, small * 3.2, colors.panel);
      if (piece) {
        const tint = available ? WHITE : UNAVAILABLE;
        this.preview(piece, right - width / 2, top + cell + small * 1.6, small, tint);
      }
      top += cell * 5;
    }
    if (view.swapMeter) {
      this.batch.text("SWAP", right, top, cell * 0.6, colors.label, { font, align: "right" });
      const [left, y, height] = [right - width, top + cell * 0.95, cell * 0.5];
      const line = Math.max(1, Math.round(cell / 14));
      this.batch.rect(left - line, y - line, width + line * 2, height + line * 2, colors.boardFrame);
      this.batch.rect(left, y, width, height, colors.panel);
      // Runs out towards the board, and turns red near the end.
      const part = view.swapMeter.left / view.swapMeter.full;
      this.batch.rect(right - width * part, y, width * part, height, part > 0.25 ? colors.garbageOnTheWay : colors.garbageReady);
      top += cell * 2.2;
    }
    for (const { kind, length } of view.streaks) {
      const options = { font, align: "right", maxWidth: width } as const;
      this.batch.text(STREAK_NAMES[kind], right, top, cell * 0.6, colors.label, options);
      this.batch.text(String(length), right, top + cell * 0.7, cell * 1.5, colors.notice, options);
      top += cell * 3.2;
    }
    return top;
  }

  /**
   * Waiting garbage in the shape it will arrive in (GDD 7), left of the board. What lands soonest is
   * at the bottom. Rows that don't fit between `top` and `bottom` are counted instead.
   */
  private drawIncoming(view: BoardView, right: number, top: number, bottom: number, cell: number): void {
    if (view.waitingGarbage === 0) return;
    const { colors, font } = this.assets;
    const label = cell * 0.6;
    const small = Math.floor((cell * INCOMING_CELLS) / Math.max(view.width, 8));
    const edge = Math.max(2, Math.round(small * 0.15));
    const gap = edge * 2;
    const width = view.width * small;
    const left = right - width - edge;
    let floor = bottom - edge;
    let hiddenRows = 0;
    let shown = 0;
    for (const { units, onTheWay, shape } of view.incoming) {
      shown += units;
      const room = Math.floor((floor - edge - top - label * 2.6) / small);
      const rows = hiddenRows > 0 ? 0 : Math.max(0, Math.min(shape.height, room));
      hiddenRows += shape.height - rows;
      if (rows === 0) continue;
      const height = rows * small;
      const color = onTheWay ? colors.garbageOnTheWay : colors.garbageReady;
      this.batch.rect(left - edge, floor - height - edge, width + edge * 2, height + edge * 2, color);
      const cells = shape.cells.filter((c) => c.y < rows);
      if (small >= DETAIL_CELL) this.tiles(cells, left, floor, small, WHITE);
      // Too small for shapes: flat, with a gap so that rows can be counted.
      else for (const c of cells) this.batch.rect(left + c.x * small, floor - (c.y + 1) * small, small - 1, small - 1, this.assets.tileColor(c.tile));
      floor -= height + edge * 2 + gap;
    }
    // Too little for any shape, such as part of a row, waits for more.
    const rest = view.waitingGarbage - shown;
    const text = ["GARBAGE", ...(rest > 0 ? [`+${rest}`] : [])].join(" ");
    const options = { font, align: "right", maxWidth: cell * INCOMING_CELLS } as const;
    this.batch.text(text, right, floor - label * 1.3, label, colors.label, options);
    if (hiddenRows > 0) this.batch.text(`${hiddenRows} MORE ROWS`, right, floor - label * 2.6, label, colors.notice, options);
  }

  /** Outlined text without a box (GDD 8). The first line is the largest. */
  private drawNotice({ lines, strength }: Notice, centerX: number, y: number, width: number, cell: number): void {
    const { colors, font } = this.assets;
    const [red, green, blue] = colors.notice;
    let top = y;
    lines.forEach((line, i) => {
      const size = cell * (i === 0 ? 1.5 : 1);
      this.batch.text(line, centerX, top, size, [red, green, blue, strength], {
        font,
        align: "center",
        outline: true,
        maxWidth: width * 0.94,
      });
      top += size * 1.25;
    });
  }

  private preview(piece: PiecePreview, centerX: number, centerY: number, cell: number, tint = WHITE): void {
    const left = centerX - (piece.width * cell) / 2;
    // A shifter makes room below for what it can become.
    const bottom = centerY + (piece.height / 2 - (piece.becomes ? 0.5 : 0)) * cell;
    this.tiles(piece.cells, left, bottom, cell, tint);
    if (!piece.becomes) return;
    this.outline(piece.cells, left, bottom, cell, tint);
    this.shapesInRow(piece.becomes, centerX, centerY + cell * 1.1, cell * OTHER_SHAPES, tint);
  }

  private tiles(cells: readonly PlacedTile[], x: number, bottom: number, cell: number, tint: Color, detail = DETAIL_CELL): void {
    for (const c of cells) this.tile(c.tile, x + c.x * cell, bottom - (c.y + 1) * cell, cell, tint, detail);
  }

  private tile(tile: number, x: number, y: number, cell: number, tint: Color, detail = DETAIL_CELL): void {
    if (cell < detail) {
      this.batch.rect(x, y, cell, cell, this.assets.tileColor(tile));
      return;
    }
    this.batch.picture(`tile ${tile}`, TILE_PIXELS, (c) => this.assets.drawTile(c, tile, TILE_PIXELS), x, y, cell, cell, tint);
  }
}
