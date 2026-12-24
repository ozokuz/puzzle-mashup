import { JOINED } from "../../../core/panel/panelCells";
import { MATCH_COLORS, PANEL_GREY, type MatchColor } from "./palette";
import { disc, type Context } from "./shapes";

/** Panel: a square plate with a white sign, a different one per color. */
export function drawPanel(c: Context, name: MatchColor, size: number): void {
  const color = MATCH_COLORS[name];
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
  if (name === "red") {
    c.beginPath();
    c.moveTo(size * 0.5, size * 0.76);
    c.bezierCurveTo(size * 0.1, size * 0.5, size * 0.26, size * 0.2, size * 0.5, size * 0.38);
    c.bezierCurveTo(size * 0.74, size * 0.2, size * 0.9, size * 0.5, size * 0.5, size * 0.76);
    c.fill();
  } else if (name === "green") at([[0.5, 0.24], [0.77, 0.72], [0.23, 0.72]]);
  else if (name === "blue") at([[0.5, 0.2], [0.77, 0.5], [0.5, 0.8], [0.23, 0.5]]);
  else if (name === "yellow") {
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

/** One cell of a solid block: an outline where the block ends and nothing where it goes on. */
export function drawSlab(c: Context, joined: number, size: number): void {
  const has = (side: number) => (joined & side) !== 0;
  c.fillStyle = PANEL_GREY;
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
export function drawCursor(c: Context, width: number, height: number): void {
  const arm = height * 0.3;
  const inset = height * 0.09;
  for (const [color, line] of [["#1a1433", 0.18], ["#ffffff", 0.1]] as const) {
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
