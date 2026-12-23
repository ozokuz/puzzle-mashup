import type { GameMode } from "../gameModes";
import { Tile } from "../tiles";
import { FUSION_HEIGHT, FUSION_VISIBLE_HEIGHT, FUSION_WIDTH } from "./fusionRules";

/**
 * What the cells of a Fusion board are and how they fall and clear. Cells are tiles, bottom row first.
 * Players that plan ahead can use these too.
 */
export type FusionCells = number[] | Uint8Array;

/** What a tile is in Fusion. The tile alone says so, whichever game it came from. */
export interface FusionTile {
  /** Null for garbage. */
  game: GameMode | null;
  /** 0–3 are the four shared colors: red, green, blue, yellow. -1 joins no color match. */
  color: number;
  /** Loose pieces and garbage fall and are crushed. The others stay, and Tetra pieces land on them. */
  loose: boolean;
}

const TILES = new Map<number, FusionTile>([[Tile.BlobGarbage, { game: null, color: -1, loose: true }]]);
for (let tile: number = Tile.TetraI; tile <= Tile.TetraZ; tile++) TILES.set(tile, { game: "tetra", color: -1, loose: false });
for (let color = 0; color < 4; color++) TILES.set(Tile.BlobRed + color, { game: "blob", color, loose: true });

/** Undefined for an empty cell and for tiles that have no place in Fusion. */
export function fusionTile(tile: number): FusionTile | undefined {
  return TILES.get(tile);
}

export function isLoose(tile: number): boolean {
  return TILES.get(tile)?.loose ?? false;
}

function isGarbage(tile: number): boolean {
  return tile === Tile.BlobGarbage;
}

/** Drops loose cells straight down until something holds them. */
export function settle(cells: FusionCells): void {
  for (let from = FUSION_WIDTH; from < cells.length; from++) {
    const tile = cells[from]!;
    if (!isLoose(tile)) continue;
    let to = from;
    while (to >= FUSION_WIDTH && cells[to - FUSION_WIDTH] === Tile.Empty) to -= FUSION_WIDTH;
    cells[from] = Tile.Empty;
    cells[to] = tile;
  }
}

/** Lands a tile on top of a column. False means the column is full and the tile is lost. */
export function dropFromTop(cells: FusionCells, x: number, tile: number): boolean {
  let y = FUSION_HEIGHT;
  while (y > 0 && cells[(y - 1) * FUSION_WIDTH + x] === Tile.Empty) y--;
  if (y === FUSION_HEIGHT) return false;
  cells[y * FUSION_WIDTH + x] = tile;
  return true;
}

/** Cells that clear together by one game's rule. */
export interface FusionMatch {
  game: GameMode;
  cells: number[];
  /** -1 for a line. */
  color: number;
}

/** A chosen game's clear rule. */
type ClearRule = (cells: FusionCells) => FusionMatch[];

const VISIBLE_CELLS = FUSION_WIDTH * FUSION_VISIBLE_HEIGHT;
const BLOB_GROUP = 4;

/** Only Tetra blocks count towards a full line. */
function fullLines(cells: FusionCells): FusionMatch[] {
  const lines: FusionMatch[] = [];
  for (let start = 0; start < cells.length; start += FUSION_WIDTH) {
    const row = Array.from({ length: FUSION_WIDTH }, (_, x) => start + x);
    if (row.every((at) => fusionTile(cells[at]!)?.game === "tetra")) lines.push({ game: "tetra", cells: row, color: -1 });
  }
  return lines;
}

/** Color matches need a piece of the game whose rule it is. The hidden rows take no part. */
const colorAt = (cells: FusionCells, at: number) => fusionTile(cells[at]!)?.color ?? -1;
const hasPieceOf = (cells: FusionCells, match: number[], game: GameMode) => match.some((at) => fusionTile(cells[at]!)?.game === game);

function connectedGroups(cells: FusionCells): FusionMatch[] {
  const groups: FusionMatch[] = [];
  const seen = new Set<number>();
  for (let start = 0; start < VISIBLE_CELLS; start++) {
    const color = colorAt(cells, start);
    if (color < 0 || seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    // `group` grows while the loop runs.
    for (const at of group) {
      for (const next of neighbors(at)) {
        if (next >= VISIBLE_CELLS || seen.has(next) || colorAt(cells, next) !== color) continue;
        seen.add(next);
        group.push(next);
      }
    }
    if (group.length >= BLOB_GROUP && hasPieceOf(cells, group, "blob")) groups.push({ game: "blob", cells: group, color });
  }
  return groups;
}

/** The rule each chosen game adds. */
const CLEAR_RULES: Partial<Record<GameMode, ClearRule>> = {
  tetra: fullLines,
  blob: connectedGroups,
};

/** Everything that clears now. A cell can be in several matches. */
export function findMatches(cells: FusionCells, games: readonly GameMode[]): FusionMatch[] {
  return games.flatMap((game) => CLEAR_RULES[game]?.(cells) ?? []);
}

function neighbors(at: number): number[] {
  const x = at % FUSION_WIDTH;
  return [
    ...(x > 0 ? [at - 1] : []),
    ...(x < FUSION_WIDTH - 1 ? [at + 1] : []),
    ...(at >= FUSION_WIDTH ? [at - FUSION_WIDTH] : []),
    ...(at + FUSION_WIDTH < FUSION_WIDTH * FUSION_HEIGHT ? [at + FUSION_WIDTH] : []),
  ];
}

/** The cells these matches remove, each once: the matched ones, and garbage beside them. */
export function cellsRemoved(cells: FusionCells, matches: readonly FusionMatch[]): { matched: number[]; garbage: number[] } {
  const matched = new Set(matches.flatMap((match) => match.cells));
  const beside = new Set([...matched].flatMap(neighbors).filter((at) => isGarbage(cells[at]!)));
  return { matched: [...matched], garbage: [...beside] };
}

/** Removes them. Rows above a full line move down with it, and then loose cells fall. */
export function removeMatches(cells: FusionCells, matches: readonly FusionMatch[]): void {
  const { matched, garbage } = cellsRemoved(cells, matches);
  for (const at of [...matched, ...garbage]) cells[at] = Tile.Empty;
  const lines = matches.filter(({ game }) => game === "tetra").map((line) => Math.floor(line.cells[0]! / FUSION_WIDTH));
  if (lines.length > 0) {
    for (let from = FUSION_WIDTH; from < cells.length; from++) {
      const tile = cells[from]!;
      const rows = lines.filter((line) => line < Math.floor(from / FUSION_WIDTH)).length;
      if (tile === Tile.Empty) continue;
      let to = from;
      for (let i = 0; i < rows && cells[to - FUSION_WIDTH] === Tile.Empty; i++) to -= FUSION_WIDTH;
      cells[from] = Tile.Empty;
      cells[to] = tile;
    }
  }
  settle(cells);
}
