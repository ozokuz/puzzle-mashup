import { SIGN_COLORS, type MatchColor } from "./palette";

export type Context = CanvasRenderingContext2D;
export type Point = readonly [x: number, y: number];

export function disc(c: Context, x: number, y: number, radius: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
}

export function polygon(c: Context, points: readonly Point[], color: string): void {
  c.fillStyle = color;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  c.fill();
}

export function rounded(c: Context, x: number, y: number, width: number, height: number, radius: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, width, height, radius);
  c.fill();
}

/** Draws in a square of 1 × 1 instead of size × size. */
export function inUnits(c: Context, size: number, draw: () => void): void {
  c.save();
  c.scale(size, size);
  draw();
  c.restore();
}

/** A burst with this many rays, as a polygon. */
export function burst(x: number, y: number, rays: number, outer: number, inner: number): Point[] {
  return Array.from({ length: rays * 2 }, (_, i) => {
    const angle = (i * Math.PI) / rays - Math.PI / 2;
    const reach = i % 2 === 0 ? outer : inner;
    return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach] as const;
  });
}

/** One sign per color, the same in every game: a bolt, a sprout, waves, a sun and a moon. In Fusion it shows what matches. */
const SIGNS: Record<MatchColor, (c: Context) => void> = {
  red: (c) => polygon(c, [[0.3, -1], [-0.72, 0.16], [-0.1, 0.16], [-0.3, 1], [0.72, -0.22], [0.1, -0.22], [0.62, -1]], SIGN_COLORS.red),
  green: (c) => {
    c.fillStyle = c.strokeStyle = SIGN_COLORS.green;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, 0.42);
      c.quadraticCurveTo(side * 0.08, -0.78, side, -0.8);
      c.quadraticCurveTo(side * 1.05, 0.34, 0, 0.42);
      c.fill();
    }
    c.lineWidth = 0.3;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(0, 0.2);
    c.lineTo(0, 0.85);
    c.stroke();
  },
  blue: (c) => {
    c.strokeStyle = SIGN_COLORS.blue;
    c.lineWidth = 0.36;
    c.lineCap = "round";
    c.lineJoin = "round";
    for (const y of [-0.42, 0.42]) {
      c.beginPath();
      c.moveTo(-0.85, y + 0.14);
      c.bezierCurveTo(-0.45, y - 0.5, -0.3, y - 0.3, 0, y);
      c.bezierCurveTo(0.3, y + 0.3, 0.45, y + 0.5, 0.85, y - 0.14);
      c.stroke();
    }
  },
  yellow: (c) => polygon(c, burst(0, 0, 8, 1, 0.58), SIGN_COLORS.yellow),
  purple: (c) => {
    c.fillStyle = SIGN_COLORS.purple;
    c.beginPath();
    c.arc(-0.02, 0, 0.92, -0.9, 0.9, true);
    c.quadraticCurveTo(-0.32, 0, 0.55, -0.72);
    c.fill();
  },
};

/** A color's sign around x, y, reaching this far. */
export function drawSign(c: Context, color: MatchColor, x: number, y: number, reach: number): void {
  c.save();
  c.translate(x, y);
  c.scale(reach, reach);
  SIGNS[color](c);
  c.restore();
}
