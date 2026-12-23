import { Tile } from "../tiles";

/** SRS shapes as [x, y] in a box whose bottom-left is 0,0. Rotation 0 is the spawn orientation, then clockwise. */
export interface TetraPiece {
  tile: number;
  size: number;
  rotations: readonly (readonly (readonly [number, number])[])[];
}

function piece(tile: number, ...rows: string[]): TetraPiece {
  const size = rows.length;
  let cells: [number, number][] = [];
  rows.forEach((row, r) => [...row].forEach((c, x) => c === "#" && cells.push([x, size - 1 - r])));
  const rotations: [number, number][][] = [];
  for (let i = 0; i < 4; i++) {
    rotations.push(cells);
    cells = cells.map(([x, y]) => [y, size - 1 - x]);
  }
  return { tile, size, rotations };
}

/** Index + 1 is the piece's tile. */
export const TETRA_PIECES: readonly TetraPiece[] = [
  piece(Tile.TetraI, "....", "####", "....", "...."),
  piece(Tile.TetraJ, "#..", "###", "..."),
  piece(Tile.TetraL, "..#", "###", "..."),
  piece(Tile.TetraO, "##", "##"),
  piece(Tile.TetraS, ".##", "##.", "..."),
  piece(Tile.TetraT, ".#.", "###", "..."),
  piece(Tile.TetraZ, "##.", ".##", "..."),
];

export const TETRA_LETTERS = "IJLOSTZ";
