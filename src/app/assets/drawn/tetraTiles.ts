import { Tile } from "../../../core/tiles";
import { TILE_COLORS } from "./palette";
import { inUnits, polygon, type Context } from "./shapes";

/** Tetra: cut stone. Hard edges, four facets, and a mark engraved in the middle that differs from piece to piece. */
const ENGRAVED: Record<number, (c: Context) => void> = {
  [Tile.TetraI]: (c) => line(c, [0.5, 0.33], [0.5, 0.67]),
  [Tile.TetraO]: (c) => c.rect(0.36, 0.36, 0.28, 0.28),
  [Tile.TetraT]: (c) => {
    line(c, [0.35, 0.4], [0.65, 0.4]);
    line(c, [0.5, 0.4], [0.5, 0.66]);
  },
  [Tile.TetraS]: (c) => line(c, [0.35, 0.65], [0.65, 0.35]),
  [Tile.TetraZ]: (c) => line(c, [0.35, 0.35], [0.65, 0.65]),
  [Tile.TetraJ]: (c) => line(c, [0.62, 0.34], [0.62, 0.64], [0.36, 0.64]),
  [Tile.TetraL]: (c) => line(c, [0.38, 0.34], [0.38, 0.64], [0.64, 0.64]),
  [Tile.TetraGarbage]: (c) => {
    line(c, [0.33, 0.33], [0.67, 0.67]);
    line(c, [0.67, 0.33], [0.33, 0.67]);
  },
};

function line(c: Context, ...points: (readonly [number, number])[]): void {
  points.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
}

export function drawTetraTile(c: Context, tile: number, size: number): void {
  inUnits(c, size, () => {
    const [from, to, near, far] = [0.02, 0.98, 0.18, 0.82];
    polygon(c, [[from, from], [to, from], [to, to], [from, to]], TILE_COLORS[tile]!);
    polygon(c, [[from, from], [to, from], [far, near], [near, near]], "rgb(255 255 255 / 0.5)");
    polygon(c, [[from, from], [near, near], [near, far], [from, to]], "rgb(255 255 255 / 0.22)");
    polygon(c, [[to, from], [to, to], [far, far], [far, near]], "rgb(20 10 60 / 0.22)");
    polygon(c, [[from, to], [near, far], [far, far], [to, to]], "rgb(20 10 60 / 0.42)");
    c.strokeStyle = tile === Tile.TetraGarbage ? "rgb(20 10 60 / 0.5)" : "rgb(20 10 60 / 0.3)";
    c.lineWidth = 0.09;
    c.lineCap = "square";
    c.beginPath();
    ENGRAVED[tile]?.(c);
    c.stroke();
  });
}
