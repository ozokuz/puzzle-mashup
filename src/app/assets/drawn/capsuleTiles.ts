import { Form } from "../../../core/capsule/capsuleCells";
import { INK, MATCH_COLORS, SIGN_COLORS, type MatchColor } from "./palette";
import { burst, disc, drawSign, inUnits, polygon, type Context, type Point } from "./shapes";

const SHELL = "#f4f7ff";

/** By form: which corners are round (top left, top right, bottom right, bottom left), and which side is open towards the partner (left, top, right, bottom). */
const SHELLS: Record<number, readonly [corners: readonly number[], open: readonly [number, number, number, number]]> = {
  [Form.Single]: [[1, 1, 1, 1], [0, 0, 0, 0]],
  [Form.Left]: [[1, 0, 0, 1], [0, 0, 1, 0]],
  [Form.Right]: [[0, 1, 1, 0], [1, 0, 0, 0]],
  [Form.Bottom]: [[0, 0, 1, 1], [0, 1, 0, 0]],
  [Form.Top]: [[1, 1, 0, 0], [0, 0, 0, 1]],
};

/** How far an open side goes over the edge, so that no gap shows where two halves meet at any size. */
const OVER = 0.05;

/** Which sides of a half are open towards its partner: left, top, right, bottom. */
export const openSides = (form: number) => SHELLS[form]![1];

/** Capsule: a white shell filled with color. Rim and shine run on into the partner half, held by a white clasp. */
export function drawHalf(c: Context, form: number, color: MatchColor, size: number): void {
  const [corners, open] = SHELLS[form]!;
  const shell = (edge: number, fill: string) => {
    const [left, top, right, bottom] = open.map((isOpen) => (isOpen ? -OVER : edge)) as [number, number, number, number];
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(left, top, 1 - left - right, 1 - top - bottom, corners.map((round) => (round ? 0.48 - edge : 0)));
    c.fill();
  };
  inUnits(c, size, () => {
    shell(0.03, SHELL);
    shell(0.12, MATCH_COLORS[color]);
    const [left, top, right, bottom] = open;
    // The clasp, in the middle of the whole capsule.
    c.fillStyle = SHELL;
    if (left || right) c.fillRect(left ? -OVER : 0.92, 0.3, 0.08 + OVER, 0.4);
    if (top || bottom) c.fillRect(0.3, top ? -OVER : 0.92, 0.4, 0.08 + OVER);
    c.strokeStyle = "rgb(255 255 255 / 0.7)";
    c.lineWidth = 0.07;
    c.lineCap = "round";
    c.beginPath();
    if (left || right) {
      c.moveTo(left ? 0 : 0.34, 0.21);
      c.lineTo(left ? 0.6 : 1, 0.21);
    } else if (top || bottom) {
      c.moveTo(0.21, top ? 0 : 0.34);
      c.lineTo(0.21, top ? 0.6 : 1);
    } else c.arc(0.44, 0.44, 0.24, Math.PI * 1.02, Math.PI * 1.42);
    c.stroke();
    drawSign(c, color, 0.5 + (left - right) * 0.02, 0.53, 0.21);
  });
}

const WHITE = "#ffffff";

function eye(c: Context, x: number, y: number, radius: number, lookX = 0, lookY = 0.02): void {
  disc(c, x, y, radius, WHITE);
  disc(c, x + lookX, y + lookY, radius * 0.55, INK);
}

function mouth(c: Context, points: readonly Point[]): void {
  c.strokeStyle = INK;
  c.lineWidth = 0.055;
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.stroke();
}

/** Viruses: one creature per color, grown from the color's sign. */
const CREATURES: Record<MatchColor, (c: Context, color: string) => void> = {
  // Zapper: all jags, with bolts for horns and a scowl.
  red: (c, color) => {
    polygon(c, [[0.1, 0.03], [0.36, 0.2], [0.5, 0.1], [0.64, 0.2], [0.9, 0.03], [0.8, 0.32], [0.98, 0.44], [0.84, 0.58], [0.94, 0.78], [0.72, 0.78], [0.66, 0.97], [0.5, 0.84], [0.34, 0.97], [0.28, 0.78], [0.06, 0.78], [0.16, 0.58], [0.02, 0.44], [0.2, 0.32]], color);
    for (const side of [-1, 1]) {
      polygon(c, [[0.5 + side * 0.06, 0.48], [0.5 + side * 0.3, 0.33], [0.5 + side * 0.26, 0.56], [0.5 + side * 0.12, 0.58]], WHITE);
      disc(c, 0.5 + side * 0.16, 0.5, 0.05, INK);
    }
    mouth(c, [[0.34, 0.73], [0.42, 0.67], [0.5, 0.73], [0.58, 0.67], [0.66, 0.73]]);
  },
  // Glowball: a ring of rays around three small eyes.
  yellow: (c, color) => {
    polygon(c, burst(0.5, 0.5, 10, 0.49, 0.34), color);
    disc(c, 0.5, 0.5, 0.36, color);
    disc(c, 0.5, 0.5, 0.29, "rgb(90 58 0 / 0.28)");
    for (const [x, y] of [[0.36, 0.46], [0.5, 0.36], [0.64, 0.46]] as const) eye(c, x, y, 0.09);
    c.fillStyle = INK;
    c.beginPath();
    c.arc(0.5, 0.59, 0.12, 0, Math.PI);
    c.fill();
  },
  // Drifter: a bell with one large eye, over three waving arms.
  blue: (c, color) => {
    c.strokeStyle = color;
    c.lineWidth = 0.13;
    c.lineCap = "round";
    for (const x of [0.22, 0.5, 0.78]) {
      c.beginPath();
      c.moveTo(x, 0.58);
      c.bezierCurveTo(x + 0.14, 0.7, x - 0.14, 0.78, x + 0.03, 0.91);
      c.stroke();
    }
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0.04, 0.62);
    c.bezierCurveTo(0.02, -0.12, 0.98, -0.12, 0.96, 0.62);
    c.closePath();
    c.fill();
    eye(c, 0.5, 0.36, 0.2, 0.03, 0.03);
    disc(c, 0.57, 0.34, 0.035, WHITE);
  },
  // Bulblet: a round bulb under two leaves, half asleep.
  green: (c, color) => {
    c.fillStyle = color;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(0.5, 0.36);
      c.quadraticCurveTo(0.5 + side * 0.04, 0.03, 0.5 + side * 0.42, 0.02);
      c.quadraticCurveTo(0.5 + side * 0.4, 0.34, 0.5, 0.36);
      c.fill();
    }
    c.beginPath();
    c.ellipse(0.5, 0.63, 0.42, 0.34, 0, 0, Math.PI * 2);
    c.fill();
    for (const side of [-1, 1]) {
      eye(c, 0.5 + side * 0.18, 0.58, 0.115);
      c.fillStyle = SIGN_COLORS.green;
      c.beginPath();
      c.arc(0.5 + side * 0.18, 0.575, 0.125, Math.PI, 0);
      c.fill();
    }
    mouth(c, [[0.42, 0.8], [0.5, 0.83], [0.58, 0.8]]);
  },
  // Capsule has no purple.
  purple: () => {},
};

export function drawVirus(c: Context, color: MatchColor, size: number): void {
  inUnits(c, size, () => CREATURES[color](c, MATCH_COLORS[color]));
}
