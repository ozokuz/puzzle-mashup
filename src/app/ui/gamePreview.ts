import type { PreparedBoard } from "../../core/board";
import type { BoardView } from "../../core/boardView";
import type { GameMode } from "../../core/gameModes";
import { createMatch } from "../../core/match";
import { cssColor } from "../assets/assets";
import { drawTileAt, picture } from "./gameArt";

/** A board in the middle of a round, and how many frames later it is shown, when the piece has come into view. */
const MOMENTS: Record<GameMode, PreparedBoard & { frames: number }> = {
  tetra: {
    rows: ["..J.......", "S.JJJ...Z.", "SS.TT..ZZL", "OSTTTJJZ.L", "OOLLLJ.ZZL", "OOLSSJ.OOT", "ZZSSII.IOO", ".ZZLLLJJJT"],
    pieces: "TLSIO",
    frames: 250,
  },
  blob: {
    rows: ["..RBP.", "R.BGG.", "GRRBPG", "YRPRYY", "PPGRYB", "RGRYGG"],
    pieces: "RYGBPR",
    frames: 70,
  },
  capsule: {
    rows: ["2r......", "3r......", "R..B..1b", "..Y...3y", "3r3y.R.r", ".B1rB1bY", "3r.Y1r3b"],
    pieces: "BYRBYR",
    frames: 130,
  },
  panel: {
    rows: ["..R.B.", "BGBPR.", "BYGRGP", "RPBYRR", "PRRPYY", "PBYRBG"],
    frames: 1,
  },
};

/** What `gamePreview` shows of a game. */
export function previewOf(gameMode: GameMode): BoardView {
  const { frames, ...start } = MOMENTS[gameMode];
  const match = createMatch({ matchType: "versus", seats: [{ board: { gameMode, rulePreset: "modern", start } }] }, 1);
  for (let i = 0; i < frames; i++) match.step([0]);
  return match.view(0);
}

/** Of a board, in CSS pixels before SHARPNESS. Every game's is twice as high. */
const WIDTH = 160;
const LINE = 1.5;

/** A small board that shows what a game looks like. */
export function gamePreview(gameMode: GameMode): HTMLCanvasElement {
  const view = previewOf(gameMode);
  const cell = WIDTH / view.width;
  const height = view.visibleHeight * cell;
  return picture("game-preview", WIDTH + LINE * 2, height + LINE * 2, (context, assets) => {
    const { frame, fill } = assets.boards[gameMode];
    const tile = (x: number, y: number, shown: number) => drawTileAt(context, assets, shown, x * cell, height - (y + 1) * cell, cell);
    context.save();
    context.fillStyle = cssColor(frame);
    context.fillRect(0, 0, WIDTH + LINE * 2, height + LINE * 2);
    context.translate(LINE, LINE);
    context.fillStyle = cssColor(fill);
    context.fillRect(0, 0, WIDTH, height);
    for (let y = 0; y < view.visibleHeight; y++) {
      context.save();
      context.translate(0, y * cell);
      assets.drawRow(context, gameMode, view.width, cell);
      context.restore();
    }
    const at = (x: number, y: number) => (x < view.width && y < view.visibleHeight ? view.cells[y * view.width + x]! : 0);
    const thick = cell * assets.joint.thickness;
    for (let y = 0; y < view.visibleHeight; y++) {
      for (let x = 0; x < view.width; x++) {
        const shown = at(x, y);
        if (shown === 0 || !assets.joins(shown)) continue;
        // The bridges to equal neighbors, from middle to middle.
        const [middleX, middleY] = [(x + 0.5) * cell, height - (y + 0.5) * cell];
        context.fillStyle = cssColor(assets.tileColor(shown));
        if (at(x + 1, y) === shown) context.fillRect(middleX, middleY - thick / 2, cell, thick);
        if (at(x, y + 1) === shown) context.fillRect(middleX - thick / 2, middleY - cell, thick, cell);
      }
    }
    for (let y = 0; y < view.visibleHeight; y++) for (let x = 0; x < view.width; x++) if (at(x, y) !== 0) tile(x, y, at(x, y));
    context.globalAlpha = assets.ghost;
    for (const { x, y, tile: shown } of view.ghost) tile(x, y, shown);
    context.globalAlpha = 1;
    for (const { x, y, tile: shown } of view.falling) tile(x, y, shown);
    if (view.cursor) {
      context.translate(view.cursor.x * cell, height - (view.cursor.y + 1) * cell);
      assets.drawCursor(context, view.cursor.width * cell, cell);
    }
    context.restore();
  });
}
