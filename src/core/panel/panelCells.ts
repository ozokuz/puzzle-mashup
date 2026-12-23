import { Tile } from "../tiles";
import { PANEL_VISIBLE_HEIGHT, PANEL_WIDTH } from "./panelRules";

/** Which neighbors belong to the same garbage block, added to `Tile.PanelGarbage`. */
export const JOINED = { left: 1, right: 2, below: 4, above: 8 } as const;

export function isPanel(tile: number): boolean {
  return tile >= Tile.PanelRed && tile <= Tile.PanelPurple;
}

export function isPanelGarbage(tile: number): boolean {
  return tile >= Tile.PanelGarbage && tile <= Tile.PanelGarbage + 15;
}

/** The tile for one cell of a garbage block. */
export function garbageTile(x: number, y: number, width: number, height: number): number {
  return (
    Tile.PanelGarbage +
    (x > 0 ? JOINED.left : 0) + (x < width - 1 ? JOINED.right : 0) +
    (y > 0 ? JOINED.below : 0) + (y < height - 1 ? JOINED.above : 0)
  );
}

/**
 * Every visible cell in a straight line of three or more of one color. `colorAt` gives 0 for a cell
 * that can't match now.
 */
export function matchedCells(colorAt: (at: number) => number): number[] {
  const matched = new Set<number>();
  const scan = (start: number, step: number, length: number) => {
    let run = 1;
    for (let i = 1; i <= length; i++) {
      const at = start + i * step;
      const color = colorAt(at - step);
      if (i < length && color !== 0 && colorAt(at) === color) {
        run++;
        continue;
      }
      if (run >= 3) for (let k = 1; k <= run; k++) matched.add(at - k * step);
      run = 1;
    }
  };
  for (let y = 0; y < PANEL_VISIBLE_HEIGHT; y++) scan(y * PANEL_WIDTH, 1, PANEL_WIDTH);
  for (let x = 0; x < PANEL_WIDTH; x++) scan(x, PANEL_WIDTH, PANEL_VISIBLE_HEIGHT);
  return [...matched].sort((a, b) => a - b);
}
