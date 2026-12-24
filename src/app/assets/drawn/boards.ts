import { GAME_MODES, type BoardGame, type GameMode } from "../../../core/gameModes";
import { Form } from "../../../core/capsule/capsuleCells";
import { Tile } from "../../../core/tiles";
import { drawBlob } from "./blobTiles";
import { drawHalf } from "./capsuleTiles";
import { GAME_COLORS } from "./palette";
import { drawPanel } from "./panelTiles";
import { disc, inUnits, polygon, rounded, type Context } from "./shapes";
import { drawTetraTile } from "./tetraTiles";

/** What an empty cell of each game looks like: ruled lines, drops, plus signs, and stripes. */
const EMPTY: Record<GameMode, (c: Context, column: number) => void> = {
  tetra: (c) => {
    c.fillStyle = "rgb(120 190 255 / 0.13)";
    c.fillRect(0, 0, 0.035, 1);
    c.fillRect(0, 0, 1, 0.035);
  },
  blob: (c) => disc(c, 0.5, 0.5, 0.09, "rgb(255 150 190 / 0.2)"),
  capsule: (c) => {
    c.fillStyle = "rgb(150 240 200 / 0.2)";
    c.fillRect(0.4, 0.475, 0.2, 0.05);
    c.fillRect(0.475, 0.4, 0.05, 0.2);
  },
  panel: (c, column) => {
    if (column % 2 === 1) return;
    c.fillStyle = "rgb(255 190 110 / 0.07)";
    c.fillRect(0, 0, 1, 1);
  },
};

/** Fusion's columns take turns with a small sign of each game. */
const MASHED: readonly ((c: Context) => void)[] = [
  (c) => {
    c.strokeStyle = "rgb(120 190 255 / 0.3)";
    c.lineWidth = 0.04;
    c.strokeRect(0.43, 0.43, 0.14, 0.14);
  },
  (c) => disc(c, 0.5, 0.5, 0.07, "rgb(255 150 190 / 0.26)"),
  (c) => EMPTY.capsule(c, 0),
  (c) => polygon(c, [[0.5, 0.41], [0.59, 0.5], [0.5, 0.59], [0.41, 0.5]], "rgb(255 190 110 / 0.24)"),
];

/** One row of an empty board, over its fill. */
export function drawRow(c: Context, game: BoardGame, columns: number, size: number): void {
  for (let column = 0; column < columns; column++) {
    c.save();
    c.translate(column * size, 0);
    inUnits(c, size, () => (game === "fusion" ? MASHED[column % MASHED.length]!(c) : EMPTY[game](c, column)));
    c.restore();
  }
}

/** The stud at each corner of a board's frame. */
export function drawCorner(c: Context, game: BoardGame, size: number): void {
  const { frame, fill } = GAME_COLORS[game];
  inUnits(c, size, () => {
    if (game === "tetra") {
      polygon(c, [[0, 0], [1, 0], [1, 1], [0, 1]], frame);
      polygon(c, [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]], fill);
    } else if (game === "blob") {
      disc(c, 0.5, 0.5, 0.5, frame);
      disc(c, 0.36, 0.36, 0.12, "rgb(255 255 255 / 0.6)");
    } else if (game === "capsule") {
      rounded(c, 0, 0.18, 1, 0.64, 0.32, frame);
      rounded(c, 0.12, 0.3, 0.38, 0.4, 0.2, fill);
    } else if (game === "panel") {
      rounded(c, 0, 0, 1, 1, 0.25, frame);
      polygon(c, [[0.5, 0.2], [0.8, 0.5], [0.5, 0.8], [0.2, 0.5]], fill);
    } else {
      // A quarter for each game.
      c.beginPath();
      c.roundRect(0, 0, 1, 1, 0.25);
      c.clip();
      GAME_MODES.forEach((one, i) => {
        c.fillStyle = GAME_COLORS[one].frame;
        c.fillRect((i % 2) / 2, Math.floor(i / 2) / 2, 0.5, 0.5);
      });
    }
  });
}

/** What stands for a game in menus. */
export function drawIcon(c: Context, game: BoardGame, size: number): void {
  const at = (x: number, y: number, part: number, draw: (tile: number) => void) => {
    c.save();
    c.translate(x * size, y * size);
    draw(part * size);
    c.restore();
  };
  if (game === "tetra") at(0, 0, 1, (tile) => drawTetraTile(c, Tile.TetraO, tile));
  else if (game === "blob") at(0, 0, 1, (tile) => drawBlob(c, "green", tile));
  else if (game === "panel") at(0, 0, 1, (tile) => drawPanel(c, "yellow", tile));
  else if (game === "capsule") {
    at(0, 0.25, 0.5, (tile) => drawHalf(c, Form.Left, "red", tile));
    at(0.5, 0.25, 0.5, (tile) => drawHalf(c, Form.Right, "yellow", tile));
  } else {
    at(0, 0, 0.5, (tile) => drawTetraTile(c, Tile.TetraO, tile));
    at(0.5, 0, 0.5, (tile) => drawBlob(c, "green", tile));
    at(0, 0.5, 0.5, (tile) => drawHalf(c, Form.Single, "red", tile));
    at(0.5, 0.5, 0.5, (tile) => drawPanel(c, "yellow", tile));
  }
}
