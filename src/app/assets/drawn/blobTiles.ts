import { GREY, MATCH_COLORS, type MatchColor } from "./palette";
import { disc, type Context } from "./shapes";

/** Where each color looks, so that colors differ in more than hue. */
const GLANCES: Record<MatchColor, readonly [number, number]> = { red: [-1, 0], green: [1, 0], blue: [0, -1], yellow: [0, 1], purple: [0, 0] };

/** Blob: a round body with eyes. */
export function drawBlob(c: Context, name: MatchColor, size: number): void {
  const [lookX, lookY] = GLANCES[name];
  const color = MATCH_COLORS[name];
  disc(c, size * 0.5, size * 0.5, size * 0.46, color);
  c.fillStyle = "rgb(255 255 255 / 0.35)";
  c.beginPath();
  c.ellipse(size * 0.36, size * 0.2, size * 0.14, size * 0.07, -0.5, 0, Math.PI * 2);
  c.fill();
  for (const side of [-1, 1]) {
    const x = size * (0.5 + side * 0.17);
    disc(c, x, size * 0.5, size * 0.135, "#ffffff");
    disc(c, x + lookX * size * 0.05, size * (0.5 + lookY * 0.05), size * 0.07, "#1a1433");
  }
}

/** Blob garbage: a pale glassy ball with closed eyes. */
export function drawPebble(c: Context, size: number): void {
  disc(c, size * 0.5, size * 0.5, size * 0.46, "rgb(255 255 255 / 0.55)");
  disc(c, size * 0.5, size * 0.5, size * 0.39, GREY);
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
