import { Tile } from "../../core/tiles";
import { CAPSULE_COLORS, capsuleTile, colorOf, Form, formOf, isCapsuleTile } from "../../core/capsule/capsuleCells";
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
  ...capsuleColors("#ff4b5c", "#ffd23e", "#3aa0ff"),
};

/** Every form of a color looks alike from afar. */
function capsuleColors(...colors: string[]): Record<number, string> {
  const forms = Object.values(Form);
  return Object.fromEntries(Array.from({ length: CAPSULE_COLORS }, (_, i) => forms.map((form) => [capsuleTile(i, form), colors[i]!])).flat());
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
  else if (kind === 1) c.arc(...at(0.5, 0.66), size * 0.09, Math.PI * 0.15, Math.PI * 0.85);
  else {
    c.moveTo(...at(0.36, 0.7));
    c.lineTo(...at(0.45, 0.76));
    c.lineTo(...at(0.55, 0.7));
    c.lineTo(...at(0.64, 0.76));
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
    else if (isCapsuleTile(tile) && formOf(tile) === Form.Virus) drawVirus(context, colorOf(tile), color, size);
    else if (isCapsuleTile(tile)) drawHalf(context, formOf(tile), color, size);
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
