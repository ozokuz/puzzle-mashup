import { Tile } from "../../../core/tiles";
import { TILE_COLORS } from "./palette";
import type { Context } from "./shapes";

/** Tetra: a crisp tile with a light corner and a shaded foot. */
function drawPiece(c: Context, color: string, size: number): void {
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
function drawGarbage(c: Context, color: string, size: number): void {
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

export function drawTetraTile(c: Context, tile: number, size: number): void {
  (tile === Tile.TetraGarbage ? drawGarbage : drawPiece)(c, TILE_COLORS[tile]!, size);
}
