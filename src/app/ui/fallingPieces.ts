import { capsuleTile, Form } from "../../core/capsule/capsuleCells";
import type { PlacedTile } from "../../core/boardView";
import { GAME_MODES, type GameMode } from "../../core/gameModes";
import { TETRA_PIECES } from "../../core/tetra/tetraPieces";
import { Tile } from "../../core/tiles";
import { el } from "./dom";
import { drawTileAt, picture } from "./gameArt";

const COUNT = 28;
/** In rem: how far a piece falls in a window of the usual shape, and the slowest and fastest it does so per second. */
const [WAY, SLOWEST, FASTEST] = [62, 0.65, 1.65] as const;
/** The seconds from above the window to below it. */
export const SLOWEST_FALL = Math.ceil(WAY / SLOWEST);
/** Of a cell, in CSS pixels before SHARPNESS. */
const CELL_PIXELS = 24;

const BLOBS = [Tile.BlobRed, Tile.BlobGreen, Tile.BlobBlue, Tile.BlobYellow, Tile.BlobPurple];
const PANELS = [Tile.PanelRed, Tile.PanelGreen, Tile.PanelBlue, Tile.PanelYellow, Tile.PanelPurple];

/** The pieces of each game. `n` picks one and `turn` its rotation. */
const PIECES: Record<GameMode, (n: number, turn: number) => PlacedTile[]> = {
  tetra: (n, turn) => {
    const { tile, rotations } = TETRA_PIECES[n % TETRA_PIECES.length]!;
    return rotations[turn]!.map(([x, y]) => ({ x, y, tile }));
  },
  blob: (n) => [{ x: 0, y: 1, tile: BLOBS[n % 5]! }, { x: 0, y: 0, tile: BLOBS[(n + 2) % 5]! }],
  capsule: (n, turn) => {
    const [first, second] = [n % 3, (n + 1) % 3];
    return turn % 2 === 0
      ? [{ x: 0, y: 0, tile: capsuleTile(first, Form.Left) }, { x: 1, y: 0, tile: capsuleTile(second, Form.Right) }]
      : [{ x: 0, y: 0, tile: capsuleTile(first, Form.Bottom) }, { x: 0, y: 1, tile: capsuleTile(second, Form.Top) }];
  },
  panel: (n) => [{ x: 0, y: 0, tile: PANELS[n % 5]! }],
};

export interface FallingPiece {
  cells: readonly PlacedTile[];
  /** The size of a cell in rem. */
  size: number;
  /** Where it falls, as a share of the width. */
  across: number;
  /** How far it has fallen at first, as a share of the whole way. */
  fallen: number;
  /** How long the whole way takes. */
  seconds: number;
}

/** The same ones every time. The steps have no common divisor with what they wrap at, so nothing lines up. */
export const FALLING: readonly FallingPiece[] = Array.from({ length: COUNT }, (_, i) => {
  const games = GAME_MODES.length;
  const speed = SLOWEST + (((i * 7) % 22) / 21) * (FASTEST - SLOWEST);
  return {
    cells: PIECES[GAME_MODES[i % games]!](i * 5, Math.floor(i / games) % 4),
    size: 1.6 + ((i * 13) % 30) / 21,
    across: ((i * 761) % 1920) / 1920,
    fallen: ((i * 433) % 1400) / 1400,
    seconds: Math.round(WAY / speed),
  };
});

/**
 * Slowly falling, pale pieces of every game, for behind a menu. Put it first in a screen. It fills the screen and needs
 * no start or stop: the style sheet moves the pieces, for as long as they are on the page and unless the system asks
 * for less motion, so they take no time from the page.
 */
export function fallingPieces(): HTMLElement {
  return el("div", { class: "falling", "aria-hidden": "true" }, ...FALLING.map(fallingPiece));
}

function fallingPiece({ cells, size, across, fallen, seconds }: FallingPiece): HTMLCanvasElement {
  const [left, right] = [Math.min(...cells.map(({ x }) => x)), Math.max(...cells.map(({ x }) => x)) + 1];
  const [bottom, top] = [Math.min(...cells.map(({ y }) => y)), Math.max(...cells.map(({ y }) => y)) + 1];
  const [width, height] = [right - left, top - bottom];
  const canvas = picture("falling-piece", width * CELL_PIXELS, height * CELL_PIXELS, (context, assets) => {
    // Paler for good, so that nothing has to filter them while they move.
    context.filter = "saturate(0.45)";
    for (const { x, y, tile } of cells) drawTileAt(context, assets, tile, (x - left) * CELL_PIXELS, (top - 1 - y) * CELL_PIXELS, CELL_PIXELS);
  });
  Object.assign(canvas.style, {
    left: `${across * 100}%`, width: `${width * size}rem`, height: `${height * size}rem`, animationDuration: `${seconds}s`, animationDelay: `${-fallen * seconds}s`,
  });
  return canvas;
}
