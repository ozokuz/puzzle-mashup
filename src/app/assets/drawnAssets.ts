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
  [Tile.BlobRed]: "#ff4f64",
  [Tile.BlobGreen]: "#3ecf5c",
  [Tile.BlobBlue]: "#3f8cff",
  [Tile.BlobYellow]: "#ffc928",
  [Tile.BlobPurple]: "#b65cf0",
  [Tile.BlobGarbage]: "#b9bdd0",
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

/** Where each color looks, so that colors differ in more than hue. */
const GLANCES: Record<number, readonly [number, number]> = {
  [Tile.BlobRed]: [-1, 0],
  [Tile.BlobGreen]: [1, 0],
  [Tile.BlobBlue]: [0, -1],
  [Tile.BlobYellow]: [0, 1],
  [Tile.BlobPurple]: [0, 0],
};

function disc(c: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
}

/** Blob: a round body with eyes. */
function drawBlob(c: CanvasRenderingContext2D, tile: number, color: string, size: number): void {
  const [lookX, lookY] = GLANCES[tile]!;
  disc(c, size * 0.5, size * 0.5, size * 0.46, color);
  c.fillStyle = "rgb(255 255 255 / 0.35)";
  c.beginPath();
  c.ellipse(size * 0.36, size * 0.2, size * 0.14, size * 0.07, -0.5, 0, Math.PI * 2);
  c.fill();
  for (const side of [-1, 1]) {
    const x = size * (0.5 + side * 0.17);
    disc(c, x, size * 0.5, size * 0.135, "#ffffff");
    disc(c, x + lookX * size * 0.05, size * (0.5 + lookY * 0.05), size * 0.07, "#1c1538");
  }
}

/** Blob garbage: a pale glassy ball with closed eyes. */
function drawBlobGarbage(c: CanvasRenderingContext2D, color: string, size: number): void {
  disc(c, size * 0.5, size * 0.5, size * 0.46, "rgb(255 255 255 / 0.55)");
  disc(c, size * 0.5, size * 0.5, size * 0.39, color);
  c.strokeStyle = "#4a4763";
  c.lineWidth = size * 0.055;
  c.lineCap = "round";
  c.beginPath();
  for (const x of [0.33, 0.67]) {
    c.moveTo(size * (x - 0.08), size * 0.52);
    c.lineTo(size * (x + 0.08), size * 0.52);
  }
  c.stroke();
}

function drawClearing(c: CanvasRenderingContext2D, size: number): void {
  disc(c, size * 0.5, size * 0.5, size * 0.46, "rgb(255 255 255 / 0.4)");
  c.strokeStyle = "#ffffff";
  c.lineWidth = size * 0.09;
  c.beginPath();
  c.arc(size * 0.5, size * 0.5, size * 0.43, 0, Math.PI * 2);
  c.stroke();
}

export const drawnAssets: AssetSet = {
  drawTile(context, tile, size) {
    const color = TILE_COLORS[tile] ?? "#ffffff";
    if (tile === Tile.TetraGarbage) drawTetraGarbage(context, color, size);
    else if (tile === Tile.BlobGarbage) drawBlobGarbage(context, color, size);
    else if (tile in GLANCES) drawBlob(context, tile, color, size);
    else drawTetraTile(context, color, size);
  },
  drawClearing,
  joins: (tile) => tile in GLANCES,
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
    garbageOnTheWay: hex("#2f7fd6"),
    garbageReady: hex("#e8412f"),
  },
  font: "800 {size}px 'Trebuchet MS', 'Noto Sans', system-ui, sans-serif",
  sounds: SYNTH_SOUNDS,
};
