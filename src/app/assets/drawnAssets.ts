import type { HelperKind } from "../../core/boardView";
import { Tile } from "../../core/tiles";
import { CAPSULE_TILE_COLORS, capsuleTile, colorOf, Form, formOf, isCapsuleTile } from "../../core/capsule/capsuleCells";
import { isPanel, isPanelGarbage, JOINED } from "../../core/panel/panelCells";
import type { AssetSet, Color } from "./assets";
import { SYNTH_MUSIC } from "./music";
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
  ...capsuleColors("#ff4b5c", "#ffd23e", "#3aa0ff", "#36c964"),
  [Tile.PanelRed]: "#f2385a",
  [Tile.PanelGreen]: "#1fb866",
  [Tile.PanelBlue]: "#2f86f0",
  [Tile.PanelYellow]: "#f5b81c",
  [Tile.PanelPurple]: "#a04be0",
};

/** Every form of a color looks alike from afar. */
function capsuleColors(...colors: string[]): Record<number, string> {
  const forms = Object.values(Form);
  return Object.fromEntries(Array.from({ length: CAPSULE_TILE_COLORS }, (_, i) => forms.map((form) => [capsuleTile(i, form), colors[i]!])).flat());
}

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

/** Where the shell is rounded, by form: top left, top right, bottom right, bottom left. Linked sides are flat and reach the edge. */
const SHELLS: Record<number, readonly [corners: readonly [number, number, number, number], open: readonly [left: number, top: number, right: number, bottom: number]]> = {
  [Form.Single]: [[1, 1, 1, 1], [0, 0, 0, 0]],
  [Form.Left]: [[1, 0, 0, 1], [0, 0, 1, 0]],
  [Form.Right]: [[0, 1, 1, 0], [1, 0, 0, 0]],
  [Form.Bottom]: [[0, 0, 1, 1], [0, 1, 0, 0]],
  [Form.Top]: [[1, 1, 0, 0], [0, 0, 0, 1]],
};

/** Capsule: a glossy shell with a white rim. The rim is open towards the partner half, with a seam where they meet. */
function drawHalf(c: CanvasRenderingContext2D, form: number, color: string, size: number): void {
  const [corners, open] = SHELLS[form]!;
  const shell = (edge: number) => {
    const [left, top, right, bottom] = open.map((isOpen) => (isOpen ? 0 : edge)) as [number, number, number, number];
    const radius = size * 0.42 - edge;
    c.beginPath();
    c.roundRect(left, top, size - left - right, size - top - bottom, corners.map((round) => (round ? radius : 0)));
  };
  shell(size * 0.04);
  c.fillStyle = "#ffffff";
  c.fill();
  shell(size * 0.11);
  c.fillStyle = color;
  c.fill();
  c.save();
  c.clip();
  const [left, top, right, bottom] = open;
  c.fillStyle = "rgb(20 10 60 / 0.28)";
  const seam = size * 0.05;
  if (left) c.fillRect(0, 0, seam, size);
  if (right) c.fillRect(size - seam, 0, seam, size);
  if (top) c.fillRect(0, 0, size, seam);
  if (bottom) c.fillRect(0, size - seam, size, seam);
  c.restore();
  c.fillStyle = "rgb(255 255 255 / 0.5)";
  c.beginPath();
  c.ellipse(size * 0.36, size * 0.3, size * 0.11, size * 0.07, -0.6, 0, Math.PI * 2);
  c.fill();
}

/** Viruses: small creatures, one kind per color, so that they differ in more than hue. */
function drawVirus(c: CanvasRenderingContext2D, kind: number, color: string, size: number): void {
  const at = (x: number, y: number) => [size * x, size * y] as const;
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineWidth = size * 0.09;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  if (kind === 0) {
    // A spiky ball.
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2 - Math.PI / 2;
      const reach = i % 2 === 0 ? 0.44 : 0.31;
      c.lineTo(...at(0.5 + Math.cos(angle) * reach, 0.52 + Math.sin(angle) * reach));
    }
    c.closePath();
    c.fill();
  } else if (kind === 1) {
    // A squat dome on three feet, with feelers.
    c.moveTo(...at(0.32, 0.3));
    c.lineTo(...at(0.2, 0.09));
    c.moveTo(...at(0.68, 0.3));
    c.lineTo(...at(0.8, 0.09));
    c.stroke();
    c.beginPath();
    c.arc(...at(0.5, 0.54), size * 0.36, Math.PI, 0);
    c.lineTo(...at(0.86, 0.9));
    c.lineTo(...at(0.68, 0.78));
    c.lineTo(...at(0.5, 0.92));
    c.lineTo(...at(0.32, 0.78));
    c.lineTo(...at(0.14, 0.9));
    c.closePath();
    c.fill();
  } else if (kind === 3) {
    // A flame with a curl on top and a wavy hem.
    c.moveTo(...at(0.56, 0.05));
    c.bezierCurveTo(...at(0.62, 0.26), ...at(0.9, 0.3), ...at(0.9, 0.9));
    c.lineTo(...at(0.74, 0.76));
    c.lineTo(...at(0.62, 0.92));
    c.lineTo(...at(0.5, 0.78));
    c.lineTo(...at(0.38, 0.92));
    c.lineTo(...at(0.26, 0.76));
    c.lineTo(...at(0.1, 0.9));
    c.bezierCurveTo(...at(0.08, 0.36), ...at(0.36, 0.3), ...at(0.56, 0.05));
    c.closePath();
    c.fill();
  } else {
    // A horned square with stubby arms.
    c.moveTo(...at(0.09, 0.62));
    c.lineTo(...at(0.91, 0.62));
    c.stroke();
    c.beginPath();
    c.moveTo(...at(0.2, 0.06));
    c.lineTo(...at(0.4, 0.24));
    c.lineTo(...at(0.6, 0.24));
    c.lineTo(...at(0.8, 0.06));
    c.lineTo(...at(0.82, 0.84));
    c.quadraticCurveTo(...at(0.5, 1.02), ...at(0.18, 0.84));
    c.closePath();
    c.fill();
  }
  const ink = "#1c1538";
  if (kind === 1) {
    disc(c, ...at(0.5, 0.48), size * 0.17, "#ffffff");
    disc(c, ...at(0.5, 0.5), size * 0.085, ink);
  } else {
    for (const side of [-1, 1]) {
      disc(c, ...at(0.5 + side * 0.13, 0.46), size * 0.1, "#ffffff");
      disc(c, ...at(0.5 + side * 0.11, 0.48), size * 0.055, ink);
    }
  }
  c.strokeStyle = ink;
  c.lineWidth = size * 0.055;
  c.beginPath();
  if (kind === 0) c.arc(...at(0.5, 0.74), size * 0.08, Math.PI * 1.15, Math.PI * 1.85);
  else if (kind === 3) c.ellipse(...at(0.5, 0.66), size * 0.05, size * 0.06, 0, 0, Math.PI * 2);
  else if (kind === 1) c.arc(...at(0.5, 0.66), size * 0.09, Math.PI * 0.15, Math.PI * 0.85);
  else {
    c.moveTo(...at(0.36, 0.7));
    c.lineTo(...at(0.45, 0.76));
    c.lineTo(...at(0.55, 0.7));
    c.lineTo(...at(0.64, 0.76));
  }
  c.stroke();
}

/** Panel: a square plate with a white sign, a different one per color. */
function drawPanel(c: CanvasRenderingContext2D, tile: number, color: string, size: number): void {
  const edge = size * 0.03;
  c.beginPath();
  c.roundRect(edge, edge, size - edge * 2, size - edge * 2, size * 0.2);
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = "rgb(255 255 255 / 0.45)";
  c.lineWidth = size * 0.05;
  c.beginPath();
  c.roundRect(size * 0.1, size * 0.1, size * 0.8, size * 0.8, size * 0.14);
  c.stroke();
  c.fillStyle = "#ffffff";
  const at = (points: readonly (readonly [number, number])[]) => {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(size * x, size * y);
    c.closePath();
    c.fill();
  };
  if (tile === Tile.PanelRed) {
    c.beginPath();
    c.moveTo(size * 0.5, size * 0.76);
    c.bezierCurveTo(size * 0.1, size * 0.5, size * 0.26, size * 0.2, size * 0.5, size * 0.38);
    c.bezierCurveTo(size * 0.74, size * 0.2, size * 0.9, size * 0.5, size * 0.5, size * 0.76);
    c.fill();
  } else if (tile === Tile.PanelGreen) at([[0.5, 0.24], [0.77, 0.72], [0.23, 0.72]]);
  else if (tile === Tile.PanelBlue) at([[0.5, 0.2], [0.77, 0.5], [0.5, 0.8], [0.23, 0.5]]);
  else if (tile === Tile.PanelYellow) {
    at(Array.from({ length: 10 }, (_, i) => {
      const radius = i % 2 === 0 ? 0.31 : 0.14;
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      return [0.5 + radius * Math.cos(angle), 0.52 + radius * Math.sin(angle)] as const;
    }));
  } else {
    disc(c, size * 0.5, size * 0.5, size * 0.27, "#ffffff");
    disc(c, size * 0.5, size * 0.5, size * 0.13, color);
  }
}

const PANEL_GARBAGE = "#6d7391";

/** One cell of a solid block: an outline where the block ends and nothing where it goes on. */
function drawPanelGarbage(c: CanvasRenderingContext2D, joined: number, size: number): void {
  const has = (side: number) => (joined & side) !== 0;
  c.fillStyle = PANEL_GARBAGE;
  c.fillRect(0, 0, size, size);
  c.fillStyle = "rgb(255 255 255 / 0.13)";
  c.beginPath();
  c.moveTo(0, size * 0.5);
  c.lineTo(size * 0.5, 0);
  c.lineTo(size, 0);
  c.lineTo(0, size);
  c.fill();
  c.beginPath();
  c.moveTo(size, size * 0.5);
  c.lineTo(size, size);
  c.lineTo(size * 0.5, size);
  c.fill();
  const thick = size * 0.1;
  const edges = [
    [JOINED.left, 0, 0, thick, size], [JOINED.right, size - thick, 0, thick, size],
    [JOINED.above, 0, 0, size, thick], [JOINED.below, 0, size - thick, size, thick],
  ] as const;
  c.fillStyle = "#dfe3f7";
  for (const [side, x, y, width, height] of edges) if (!has(side)) c.fillRect(x, y, width, height);
}

/** Two brackets that hold the panels between them. */
function drawCursor(c: CanvasRenderingContext2D, width: number, height: number): void {
  const arm = height * 0.3;
  const inset = height * 0.09;
  for (const [color, line] of [["#1c1538", 0.18], ["#ffffff", 0.1]] as const) {
    c.strokeStyle = color;
    c.lineWidth = height * line;
    c.lineJoin = "round";
    c.lineCap = "round";
    for (const [x, inward] of [[inset, 1], [width - inset, -1]] as const) {
      c.beginPath();
      c.moveTo(x + inward * arm, inset);
      c.lineTo(x, inset);
      c.lineTo(x, height - inset);
      c.lineTo(x + inward * arm, height - inset);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(width / 2, inset);
    c.lineTo(width / 2, inset + arm * 0.4);
    c.moveTo(width / 2, height - inset);
    c.lineTo(width / 2, height - inset - arm * 0.4);
    c.stroke();
  }
}

function drawClearing(c: CanvasRenderingContext2D, size: number): void {
  disc(c, size * 0.5, size * 0.5, size * 0.46, "rgb(255 255 255 / 0.4)");
  c.strokeStyle = "#ffffff";
  c.lineWidth = size * 0.09;
  c.beginPath();
  c.arc(size * 0.5, size * 0.5, size * 0.43, 0, Math.PI * 2);
  c.stroke();
}

/**
 * A few pixels per block: Tetra fills its cell, blobs are round, capsules have a white rim, panels a
 * white middle, viruses are crosses, and garbage is a small grey block.
 */
function drawSmallTile(c: CanvasRenderingContext2D, tile: number, size: number): void {
  const color = TILE_COLORS[tile] ?? "#ffffff";
  const block = (inset: number, fill: string, round = 0) => {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(size * inset, size * inset, size * (1 - inset * 2), size * (1 - inset * 2), size * round);
    c.fill();
  };
  if (isPanelGarbage(tile)) block(0, PANEL_GARBAGE);
  else if (tile === Tile.BlobGarbage) block(0.2, color, 0.1);
  else if (isPanel(tile)) {
    block(0.05, color);
    block(0.34, "#ffffff");
  } else if (tile in GLANCES) disc(c, size * 0.5, size * 0.5, size * 0.46, color);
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
  } else if (isCapsuleTile(tile)) {
    block(0.02, "#ffffff", 0.3);
    block(0.2, color, 0.2);
  } else block(0, color);
}

const isVirus = (tile: number) => isCapsuleTile(tile) && formOf(tile) === Form.Virus;

/** A dark plate with bolts: this stays where it is, and pieces land on it. */
function drawSolidBase(c: CanvasRenderingContext2D, size: number): void {
  const edge = size * 0.03;
  c.beginPath();
  c.roundRect(edge, edge, size - edge * 2, size - edge * 2, size * 0.08);
  c.fillStyle = "#3a3566";
  c.fill();
  c.strokeStyle = "#6b64a8";
  c.lineWidth = size * 0.05;
  c.stroke();
  for (const x of [0.13, 0.87]) for (const y of [0.13, 0.87]) disc(c, size * x, size * y, size * 0.045, "#a7a1e0");
}

/** A badge in the corner, so that the block below stays readable. */
function drawHelperMark(c: CanvasRenderingContext2D, helper: HelperKind, size: number): void {
  const [x, y, arm] = [size * 0.76, size * 0.76, size * 0.12];
  disc(c, x, y, size * 0.24, "#1c1538");
  disc(c, x, y, size * 0.2, "#ffffff");
  c.strokeStyle = "#1c1538";
  if (helper === "shifter") {
    // Two arrows chasing each other: it changes.
    c.fillStyle = "#1c1538";
    c.lineWidth = size * 0.055;
    c.lineCap = "butt";
    for (const start of [Math.PI, 0]) {
      const end = start + Math.PI * 0.62;
      c.beginPath();
      c.arc(x, y, arm, start, end);
      c.stroke();
      const [tipX, tipY] = [x + arm * Math.cos(end), y + arm * Math.sin(end)];
      const point = (along: number, across: number) => c.lineTo(tipX - Math.sin(end) * along + Math.cos(end) * across, tipY + Math.cos(end) * along + Math.sin(end) * across);
      c.beginPath();
      point(size * 0.09, 0);
      point(-size * 0.01, size * 0.07);
      point(-size * 0.01, -size * 0.07);
      c.fill();
    }
    return;
  }
  c.lineWidth = size * 0.085;
  c.lineCap = "butt";
  c.beginPath();
  c.moveTo(x - arm, y);
  c.lineTo(x + arm, y);
  c.moveTo(x, y - arm);
  c.lineTo(x, y + arm);
  c.stroke();
}

/** Two arrowheads pointing down. */
function drawSinking(c: CanvasRenderingContext2D, size: number): void {
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const [color, line] of [["rgb(20 10 60 / 0.55)", 0.2], ["#ffffff", 0.1]] as const) {
    c.strokeStyle = color;
    c.lineWidth = size * line;
    c.beginPath();
    for (const y of [0.26, 0.54]) {
      c.moveTo(size * 0.28, size * y);
      c.lineTo(size * 0.5, size * (y + 0.2));
      c.lineTo(size * 0.72, size * y);
    }
    c.stroke();
  }
}

/** Cracks from the middle. */
function drawCrushed(c: CanvasRenderingContext2D, size: number): void {
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const [color, line] of [["rgb(20 10 60 / 0.5)", 0.09], ["#ffffff", 0.04]] as const) {
    c.strokeStyle = color;
    c.lineWidth = size * line;
    c.beginPath();
    for (const [bendX, bendY, endX, endY] of [[0.36, 0.3, 0.1, 0.16], [0.68, 0.36, 0.88, 0.1], [0.62, 0.7, 0.9, 0.84], [0.32, 0.66, 0.14, 0.9]] as const) {
      c.moveTo(size * 0.5, size * 0.5);
      c.lineTo(size * bendX, size * bendY);
      c.lineTo(size * endX, size * endY);
    }
    c.stroke();
  }
}

/** Ice: a pale block with a bright rim and streaks of light. What is below still shows. */
function drawFrozen(c: CanvasRenderingContext2D, size: number): void {
  c.fillStyle = "rgb(170 226 255 / 0.3)";
  c.fillRect(0, 0, size, size);
  c.strokeStyle = "#dff5ff";
  c.lineWidth = size * 0.1;
  c.strokeRect(size * 0.05, size * 0.05, size * 0.9, size * 0.9);
  c.lineCap = "round";
  c.lineWidth = size * 0.07;
  c.beginPath();
  for (const [x, y, length] of [[0.2, 0.52, 0.3], [0.2, 0.76, 0.14], [0.56, 0.8, 0.24]] as const) {
    c.moveTo(size * x, size * y);
    c.lineTo(size * (x + length), size * (y - length));
  }
  c.stroke();
}

export const drawnAssets: AssetSet = {
  drawTile(context, tile, size) {
    const color = TILE_COLORS[tile] ?? "#ffffff";
    if (tile === Tile.TetraGarbage) drawTetraGarbage(context, color, size);
    else if (tile === Tile.BlobGarbage) drawBlobGarbage(context, color, size);
    else if (isPanelGarbage(tile)) drawPanelGarbage(context, tile - Tile.PanelGarbage, size);
    else if (isPanel(tile)) drawPanel(context, tile, color, size);
    else if (tile in GLANCES) drawBlob(context, tile, color, size);
    else if (isCapsuleTile(tile) && formOf(tile) === Form.Virus) drawVirus(context, colorOf(tile), color, size);
    else if (isCapsuleTile(tile)) drawHalf(context, formOf(tile), color, size);
    else drawTetraTile(context, color, size);
  },
  drawClearing,
  drawCursor,
  drawSmallTile,
  isSolid: isVirus,
  drawSolidBase,
  drawHelperMark,
  drawSinking,
  drawCrushed,
  drawFrozen,
  joins: (tile) => tile in GLANCES,
  tileColor: (tile) => hex(isPanelGarbage(tile) ? PANEL_GARBAGE : (TILE_COLORS[tile] ?? "#ffffff")),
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
    meter: hex("#2fc4b2"),
    meterLow: hex("#ff6a3d"),
    chain: hex("#ffc94a"),
    // The first is for someone alone at this computer. None is near the attackers' red.
    targets: ["#ffd93b", "#4fe3ff", "#7dff8a", "#ff9df2", "#ffffff", "#a9a4ff", "#ffb04a", "#5affd0"].map((color) => hex(color)),
    attacker: hex("#ff4b5f"),
  },
  font: "800 {size}px 'Trebuchet MS', 'Noto Sans', system-ui, sans-serif",
  sounds: SYNTH_SOUNDS,
  music: SYNTH_MUSIC,
};
