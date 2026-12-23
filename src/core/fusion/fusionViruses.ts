import { Form } from "../capsule/capsuleCells";
import { RAISED_VIRUSES, VIRUS_ROWS } from "../capsule/capsuleRules";
import type { GameMode } from "../gameModes";
import { nextInt, type RandomStream } from "../random";
import { Tile } from "../tiles";
import { capsuleOf, findMatches, type FusionCells } from "./fusionCells";
import { FUSION_RULES, FUSION_WIDTH } from "./fusionRules";

/** One virus of each color in the bottom rows of an empty board. That few can't match. */
export function placeStartingViruses(cells: FusionCells, stream: RandomStream): void {
  for (let i = 0; i < FUSION_RULES.startingViruses; i++) {
    let at: number;
    do at = nextInt(stream, FUSION_WIDTH * VIRUS_ROWS);
    while (cells[at] !== Tile.Empty);
    cells[at] = capsuleOf(i % FUSION_RULES.colors, Form.Virus);
  }
}

/** Moves every row up. The top one must be empty. */
export function shiftUp(cells: FusionCells): void {
  cells.copyWithin(FUSION_WIDTH, 0, cells.length - FUSION_WIDTH);
  cells.fill(Tile.Empty, 0, FUSION_WIDTH);
}

/** Fills the empty bottom row as in Capsule: 3 or 4 viruses that don't complete a match. Returns how many. */
export function placeRaisedViruses(cells: FusionCells, games: readonly GameMode[], stream: RandomStream): number {
  const wanted = RAISED_VIRUSES + nextInt(stream, 2);
  const columns = Array.from({ length: FUSION_WIDTH }, (_, x) => x);
  let placed = 0;
  while (placed < wanted && columns.length > 0) {
    const x = columns.splice(nextInt(stream, columns.length), 1)[0]!;
    const first = nextInt(stream, FUSION_RULES.colors);
    const fits = Array.from({ length: FUSION_RULES.colors }, (_, i) => (first + i) % FUSION_RULES.colors).some((color) => {
      cells[x] = capsuleOf(color, Form.Virus);
      return !findMatches(cells, games).some((match) => match.cells.includes(x));
    });
    if (fits) placed++;
    else cells[x] = Tile.Empty;
  }
  return placed;
}
