import { colorOf, Form, formOf, isCapsuleTile } from "../../../core/capsule/capsuleCells";
import { isPanelGarbage } from "../../../core/panel/panelCells";
import { Tile } from "../../../core/tiles";
import { BLOBS, CAPSULE_ORDER, PANEL_GREY, PANELS, SIGN_COLORS, TILE_COLORS } from "./palette";
import { openSides } from "./capsuleTiles";
import type { Context } from "./shapes";

/**
 * A few pixels per block: Tetra fills its cell, blobs are round, capsules have a white rim around both
 * halves, panels a mark in the middle, viruses are crosses, and garbage is a small grey block.
 */
export function drawSmallTile(c: Context, tile: number, size: number): void {
  const color = TILE_COLORS[tile] ?? PANEL_GREY;
  const block = (inset: number, fill: string, round = 0) => {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(size * inset, size * inset, size * (1 - inset * 2), size * (1 - inset * 2), size * round);
    c.fill();
  };
  if (isPanelGarbage(tile)) block(0, color);
  else if (tile === Tile.BlobGarbage) block(0.2, color, 0.1);
  else if (tile in PANELS) {
    block(0.05, color);
    // A shade of the color itself: white and dark signs would make colors alike at a size where the eye mixes them.
    block(0.34, "rgb(0 0 0 / 0.45)");
  } else if (tile in BLOBS) block(0.03, color, 0.47);
  else if (isCapsuleTile(tile) && formOf(tile) === Form.Virus) {
    c.strokeStyle = color;
    c.lineWidth = size * 0.3;
    c.lineCap = "square";
    c.beginPath();
    c.moveTo(size * 0.2, size * 0.2);
    c.lineTo(size * 0.8, size * 0.8);
    c.moveTo(size * 0.8, size * 0.2);
    c.lineTo(size * 0.2, size * 0.8);
    c.stroke();
    // From here on there is room for an eye.
    if (size >= 7) {
      c.fillStyle = SIGN_COLORS[CAPSULE_ORDER[colorOf(tile)]!];
      c.fillRect(size * 0.4, size * 0.4, size * 0.2, size * 0.2);
    }
  } else if (isCapsuleTile(tile)) {
    const sides = openSides(formOf(tile));
    const isLinked = sides.includes(1);
    const line = Math.max(1, Math.floor(size * 0.18));
    const [left, top, right, bottom] = sides.map((isOpen) => (isOpen ? 0 : line)) as [number, number, number, number];
    if (isLinked) {
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, size, size);
    } else block(0.02, "#ffffff", 0.3);
    c.fillStyle = color;
    // On the smallest tiles most of a half is rim, which therefore takes on some of the color.
    if (size < 8) {
      c.globalAlpha = 0.5;
      if (isLinked) c.fillRect(0, 0, size, size);
      else block(0.02, color, 0.3);
      c.globalAlpha = 1;
    }
    c.fillRect(left, top, size - left - right, size - top - bottom);
  } else {
    block(0, color);
    // A shaded edge, so that blocks can be counted.
    const edge = Math.max(1, Math.round(size / 8));
    c.fillStyle = "rgb(20 10 60 / 0.35)";
    if (size < 5) return;
    c.fillRect(0, size - edge, size, edge);
    c.fillRect(size - edge, 0, edge, size - edge);
  }
}
