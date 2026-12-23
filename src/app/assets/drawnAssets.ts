import { Tile } from "../../core/tiles";
import type { AssetSet, Color } from "./assets";
import { SYNTH_SOUNDS } from "./synthSounds";

/** Shapes drawn in code: bright and flat (GDD 8). */

const TILE_COLORS: Record<number, string> = {
  [Tile.TetraI]: "#3fd0e6",
  [Tile.TetraJ]: "#5b7cfa",
  [Tile.TetraL]: "#ff9a3d",
  [Tile.TetraO]: "#ffd93b",
  [Tile.TetraS]: "#58d46b",
  [Tile.TetraT]: "#c26bf5",
  [Tile.TetraZ]: "#ff5c72",
  [Tile.TetraGarbage]: "#8c8aa6",
};

function hex(color: string, alpha = 1): Color {
  const value = Number.parseInt(color.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, alpha];
}

/** Tetra: a crisp tile with a light corner and a shaded foot. */
function drawTetraTile(c: CanvasRenderingContext2D, color: string, size: number): void {
  const edge = size * 0.03;
  const side = size - edge * 2;
  c.beginPath();
  c.roundRect(edge, edge, side, side, size * 0.12);
  c.fillStyle = color;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = "rgb(20 10 60 / 0.24)";
  c.fillRect(edge, size * 0.8, side, size * 0.2);
  c.fillStyle = "rgb(255 255 255 / 0.42)";
  c.beginPath();
  c.moveTo(edge, edge);
  c.lineTo(size * 0.5, edge);
  c.lineTo(edge, size * 0.5);
  c.fill();
  c.restore();
}

/** Garbage: a dull tile with a cross, so it reads as different without relying on color. */
function drawTetraGarbage(c: CanvasRenderingContext2D, color: string, size: number): void {
  const edge = size * 0.03;
  c.beginPath();
  c.roundRect(edge, edge, size - edge * 2, size - edge * 2, size * 0.12);
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = "rgb(20 10 60 / 0.35)";
  c.lineWidth = size * 0.1;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(size * 0.32, size * 0.32);
  c.lineTo(size * 0.68, size * 0.68);
  c.moveTo(size * 0.68, size * 0.32);
  c.lineTo(size * 0.32, size * 0.68);
  c.stroke();
}

export const drawnAssets: AssetSet = {
  drawTile(context, tile, size) {
    const color = TILE_COLORS[tile] ?? "#ffffff";
    if (tile === Tile.TetraGarbage) drawTetraGarbage(context, color, size);
    else drawTetraTile(context, color, size);
  },
  tileColor: (tile) => hex(TILE_COLORS[tile] ?? "#ffffff"),
  colors: {
    background: hex("#171432"),
    boardFill: hex("#0e0c22"),
    boardGrid: hex("#ffffff", 0.05),
    boardFrame: hex("#7d78c9"),
    hiddenRows: hex("#0e0c22", 0.55),
    panel: hex("#0e0c22"),
    label: hex("#c9c6f2"),
    notice: hex("#ffffff"),
  },
  font: "800 {size}px 'Trebuchet MS', 'Noto Sans', system-ui, sans-serif",
  sounds: SYNTH_SOUNDS,
};
