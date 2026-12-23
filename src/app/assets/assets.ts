/**
 * The replaceable asset layer. Everything else asks for looks by tile id or role and never draws
 * shapes itself, so another set (images, generated art) can be passed in from app.ts instead.
 */
export type Color = readonly [red: number, green: number, blue: number, alpha: number];

export interface AssetSet {
  /** Paints one tile into a size × size square at 0,0. */
  drawTile(context: CanvasRenderingContext2D, tile: number, size: number): void;
  /** A flat color per tile, for boards too small to show shapes. */
  tileColor(tile: number): Color;
  colors: {
    background: Color;
    boardFill: Color;
    boardGrid: Color;
    boardFrame: Color;
    hiddenRows: Color;
    panel: Color;
    label: Color;
    notice: Color;
  };
  font: string;
}
