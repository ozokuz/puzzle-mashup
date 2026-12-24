/**
 * What a cell holds, as one byte shared by every game. The asset layer decides how each tile looks.
 * Give each new game its own range.
 */
export const Tile = {
  Empty: 0,
  TetraI: 1,
  TetraJ: 2,
  TetraL: 3,
  TetraO: 4,
  TetraS: 5,
  TetraT: 6,
  TetraZ: 7,
  TetraGarbage: 8,
  BlobRed: 9,
  BlobGreen: 10,
  BlobBlue: 11,
  BlobYellow: 12,
  BlobPurple: 13,
  BlobGarbage: 14,
  /** 24 tiles from here: 4 colors in 6 forms, the fourth only for Fusion. capsule/capsuleCells.ts tells them apart. */
  CapsuleFirst: 40,
  PanelRed: 64,
  PanelGreen: 65,
  PanelBlue: 66,
  PanelYellow: 67,
  PanelPurple: 68,
  /** The first of 16: see JOINED in panel/panelCells.ts. */
  PanelGarbage: 72,
} as const;

/** The rows up to the highest cell that isn't empty. Bottom row first, as every board keeps its cells. */
export function rowsUsed(cells: readonly number[], width: number): number {
  let last = cells.length - 1;
  while (last >= 0 && cells[last] === Tile.Empty) last--;
  return Math.floor(last / width) + 1;
}
