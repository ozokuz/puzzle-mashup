import { GREY, INK, MATCH_COLORS, type MatchColor } from "./palette";
import { drawSign, inUnits, polygon, rounded, type Context } from "./shapes";

/** Blob: soft jelly with its sign set in it. Flat, so that joined blobs become one body. */
export function drawBlob(c: Context, color: MatchColor, size: number): void {
  inUnits(c, size, () => {
    rounded(c, 0.03, 0.03, 0.94, 0.94, 0.4, MATCH_COLORS[color]);
    c.strokeStyle = "rgb(255 255 255 / 0.75)";
    c.lineWidth = 0.07;
    c.lineCap = "round";
    c.beginPath();
    c.arc(0.42, 0.42, 0.27, Math.PI * 1.02, Math.PI * 1.42);
    c.stroke();
    drawSign(c, color, 0.52, 0.54, 0.24);
  });
}

/** Blob's garbage: a pebble with a crack, which nothing joins. */
export function drawPebble(c: Context, size: number): void {
  inUnits(c, size, () => {
    const outline = [[0.3, 0.1], [0.68, 0.07], [0.93, 0.34], [0.9, 0.7], [0.66, 0.93], [0.27, 0.9], [0.07, 0.62], [0.09, 0.3]] as const;
    polygon(c, outline, GREY);
    polygon(c, [[0.3, 0.1], [0.68, 0.07], [0.93, 0.34], [0.58, 0.3], [0.09, 0.3]], "rgb(255 255 255 / 0.4)");
    polygon(c, [[0.07, 0.62], [0.42, 0.72], [0.9, 0.7], [0.66, 0.93], [0.27, 0.9]], "rgb(20 10 60 / 0.28)");
    c.strokeStyle = INK;
    c.lineWidth = 0.06;
    c.lineJoin = c.lineCap = "round";
    c.beginPath();
    for (const [x, y] of [[0.62, 0.3], [0.48, 0.46], [0.6, 0.56], [0.46, 0.72]] as const) c.lineTo(x, y);
    c.stroke();
  });
}
