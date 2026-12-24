import type { HelperKind } from "../../../core/boardView";
import { INK } from "./palette";
import { disc, type Context } from "./shapes";

/** What goes over and under tiles to say what happens to them. */

/** About to clear: lit up inside a bright line. */
export function drawClearing(c: Context, size: number): void {
  c.beginPath();
  c.roundRect(size * 0.07, size * 0.07, size * 0.86, size * 0.86, size * 0.34);
  c.fillStyle = "rgb(255 255 255 / 0.4)";
  c.fill();
  c.strokeStyle = "#ffffff";
  c.lineWidth = size * 0.1;
  c.stroke();
}

/** A dark plate with bolts: this stays where it is, and pieces land on it. */
export function drawSolidBase(c: Context, size: number): void {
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
export function drawHelperMark(c: Context, helper: HelperKind, size: number): void {
  const [x, y, arm] = [size * 0.76, size * 0.76, size * 0.12];
  disc(c, x, y, size * 0.24, INK);
  disc(c, x, y, size * 0.2, "#ffffff");
  c.strokeStyle = INK;
  if (helper === "shifter") {
    // Two arrows chasing each other: it changes.
    c.fillStyle = INK;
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
export function drawSinking(c: Context, size: number): void {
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
export function drawCrushed(c: Context, size: number): void {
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
export function drawFrozen(c: Context, size: number): void {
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

/** An arrow down, beside garbage that lands at the next chance. */
export function drawLanding(c: Context, size: number): void {
  c.fillStyle = "#ffffff";
  c.beginPath();
  for (const [x, y] of [[0.3, 0.05], [0.7, 0.05], [0.7, 0.45], [0.96, 0.45], [0.5, 0.95], [0.04, 0.45], [0.3, 0.45]] as const) c.lineTo(size * x, size * y);
  c.fill();
}
