import { Form } from "../../../core/capsule/capsuleCells";
import { CAPSULE_ORDER, MATCH_COLORS, type MatchColor } from "./palette";
import { disc, type Context } from "./shapes";

/** Where the shell is rounded, by form: top left, top right, bottom right, bottom left. Linked sides are flat and reach the edge. */
const SHELLS: Record<number, readonly [corners: readonly [number, number, number, number], open: readonly [left: number, top: number, right: number, bottom: number]]> = {
  [Form.Single]: [[1, 1, 1, 1], [0, 0, 0, 0]],
  [Form.Left]: [[1, 0, 0, 1], [0, 0, 1, 0]],
  [Form.Right]: [[0, 1, 1, 0], [1, 0, 0, 0]],
  [Form.Bottom]: [[0, 0, 1, 1], [0, 1, 0, 0]],
  [Form.Top]: [[1, 1, 0, 0], [0, 0, 0, 1]],
};

/** Which sides of a half are open towards its partner: left, top, right, bottom. */
export const openSides = (form: number) => SHELLS[form]![1];

/** Capsule: a glossy shell with a white rim. The rim is open towards the partner half, with a seam where they meet. */
export function drawHalf(c: Context, form: number, name: MatchColor, size: number): void {
  const color = MATCH_COLORS[name];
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
export function drawVirus(c: Context, name: MatchColor, size: number): void {
  const color = MATCH_COLORS[name];
  const kind = CAPSULE_ORDER.indexOf(name);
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
  const ink = "#1a1433";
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
