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
  /** 18 tiles from here: 3 colors in 6 forms. capsule/capsuleCells.ts tells them apart. */
  CapsuleFirst: 40,
} as const;
