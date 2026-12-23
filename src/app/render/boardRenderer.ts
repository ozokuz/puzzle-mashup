import type { BoardView, PiecePreview, PlacedTile } from "../../core/boardView";
import type { AssetSet, Color } from "../assets/assets";
import { SpriteBatch } from "./spriteBatch";

const WHITE: Color = [1, 1, 1, 1];
const GHOST: Color = [1, 1, 1, 0.3];
const TILE_PIXELS = 64;
/** Below this many pixels per cell, tiles are flat colors. */
const DETAIL_CELL = 10;
const MARGIN = 24;
/** Width of the column beside a board, in cells. */
const SIDE_CELLS = 5;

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
  draw(views: readonly BoardView[]): void {
    const { width, height } = this.batch.begin(this.assets.colors.background);
    const columnWidth = width / Math.max(1, views.length);
    views.forEach((view, i) => {
      const cell = Math.floor(
        Math.min((height - MARGIN * 2) / view.height, (columnWidth - MARGIN * 2) / (view.width + SIDE_CELLS * 2)),
      );
      const x = Math.round(columnWidth * (i + 0.5) - (view.width * cell) / 2);
      const y = Math.round((height - view.height * cell) / 2);
      this.drawBoard(view, x, y, cell);
      this.drawSide(view, x + view.width * cell + cell, y + (view.height - view.visibleHeight) * cell, cell);
    });
    this.batch.end();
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

    const bottom = y + view.height * cell;
    for (let i = 0; i < view.cells.length; i++) {
      const tile = view.cells[i]!;
      if (tile === 0) continue;
      this.tile(tile, x + (i % view.width) * cell, bottom - (Math.floor(i / view.width) + 1) * cell, cell, WHITE);
    }
    if (view.alive) {
      this.tiles(view.ghost, x, bottom, cell, GHOST);
      this.tiles(view.falling, x, bottom, cell, WHITE);
    }
  }

  private drawSide(view: BoardView, x: number, y: number, cell: number): void {
    const { colors, font } = this.assets;
    const small = cell * 0.8;
    const width = small * 5;
    this.batch.text("NEXT", x, y, cell * 0.6, colors.label, { font });
    view.next.forEach((piece, i) => {
      const top = y + cell + i * small * 3.4;
      this.batch.rect(x, top, width, small * 3.2, colors.panel);
      this.preview(piece, x + width / 2, top + small * 1.6, small);
    });
  }

  private preview(piece: PiecePreview, centerX: number, centerY: number, cell: number): void {
    this.tiles(piece.cells, centerX - (piece.width * cell) / 2, centerY + (piece.height * cell) / 2, cell, WHITE);
  }

  private tiles(cells: readonly PlacedTile[], x: number, bottom: number, cell: number, tint: Color): void {
    for (const c of cells) this.tile(c.tile, x + c.x * cell, bottom - (c.y + 1) * cell, cell, tint);
  }

  private tile(tile: number, x: number, y: number, cell: number, tint: Color): void {
    if (cell < DETAIL_CELL) {
      this.batch.rect(x, y, cell, cell, this.assets.tileColor(tile));
      return;
    }
    this.batch.picture(`tile ${tile}`, TILE_PIXELS, (c) => this.assets.drawTile(c, tile, TILE_PIXELS), x, y, cell, cell, tint);
  }
}
