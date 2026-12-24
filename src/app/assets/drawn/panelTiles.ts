import { JOINED } from "../../../core/panel/panelCells";
import { MATCH_COLORS, PANEL_GREY, SIGN_COLORS, type MatchColor } from "./palette";
import { drawSign, inUnits, polygon, rounded, type Context } from "./shapes";

/** Panel: a thick enamel button, with its sign as large as it goes. */
export function drawPanel(c: Context, color: MatchColor, size: number): void {
  inUnits(c, size, () => {
    rounded(c, 0.03, 0.03, 0.94, 0.94, 0.2, MATCH_COLORS[color]);
    rounded(c, 0.03, 0.03, 0.94, 0.94, 0.2, "rgb(20 10 60 / 0.38)");
    rounded(c, 0.03, 0.03, 0.94, 0.83, 0.2, MATCH_COLORS[color]);
    c.strokeStyle = SIGN_COLORS[color];
    c.globalAlpha = 0.4;
    c.lineWidth = 0.04;
    c.beginPath();
    c.roundRect(0.1, 0.1, 0.8, 0.69, 0.13);
    c.stroke();
    c.globalAlpha = 1;
    drawSign(c, color, 0.5, 0.45, 0.27);
  });
}

/** One cell of a slab: a bright edge where the slab ends and nothing where it goes on. */
export function drawSlab(c: Context, joined: number, size: number): void {
  inUnits(c, size, () => {
    c.fillStyle = PANEL_GREY;
    c.fillRect(-0.05, -0.05, 1.1, 1.1);
    polygon(c, [[0, 0.5], [0.5, 0], [1, 0], [0, 1]], "rgb(255 255 255 / 0.12)");
    polygon(c, [[1, 0.5], [1, 1], [0.5, 1]], "rgb(255 255 255 / 0.12)");
    c.fillStyle = "#d9dcec";
    const thick = 0.1;
    if (!(joined & JOINED.left)) c.fillRect(0, 0, thick, 1);
    if (!(joined & JOINED.above)) c.fillRect(0, 0, 1, thick);
    c.fillStyle = "#4a4e6b";
    if (!(joined & JOINED.right)) c.fillRect(1 - thick, 0, thick, 1);
    if (!(joined & JOINED.below)) c.fillRect(0, 1 - thick, 1, thick);
  });
}

/** Two brackets around the panels, with an arrow above and below the middle: these trade places. Painted in white to take a tint. */
export function drawCursor(c: Context, width: number, height: number): void {
  const arm = height * 0.26;
  const inset = height * 0.08;
  c.lineJoin = c.lineCap = "round";
  for (const [color, line] of [["#1a1433", 0.2], ["#ffffff", 0.1]] as const) {
    c.strokeStyle = c.fillStyle = color;
    c.lineWidth = height * line;
    for (const [x, inward] of [[inset, 1], [width - inset, -1]] as const) {
      c.beginPath();
      c.moveTo(x + inward * arm, inset);
      c.lineTo(x, inset);
      c.lineTo(x, height - inset);
      c.lineTo(x + inward * arm, height - inset);
      c.stroke();
    }
    c.lineWidth = height * (line - 0.06);
    for (const [y, side] of [[inset * 1.2, 1], [height - inset * 1.2, -1]] as const) {
      c.beginPath();
      c.moveTo(width / 2 - side * height * 0.12, y - height * 0.05);
      c.lineTo(width / 2 + side * height * 0.12, y);
      c.lineTo(width / 2 - side * height * 0.12, y + height * 0.05);
      c.closePath();
      c.stroke();
      c.fill();
    }
  }
}
