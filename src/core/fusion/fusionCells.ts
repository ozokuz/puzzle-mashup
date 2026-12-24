import type { GameMode } from "../gameModes";
import { capsuleTile, colorOf, Form, formOf, isCapsuleTile } from "../capsule/capsuleCells";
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

/** By tile. A plain list, because CPUs look tiles up all the time. */
const TILES: (FusionTile | undefined)[] = Array.from({ length: 256 }, () => undefined);
TILES[Tile.BlobGarbage] = { game: null, color: -1, loose: true };
for (let tile: number = Tile.TetraI; tile <= Tile.TetraZ; tile++) TILES[tile] = { game: "tetra", color: -1, loose: false };
for (let color = 0; color < 4; color++) {
  TILES[Tile.BlobRed + color] = { game: "blob", color, loose: true };
  for (const form of Object.values(Form)) TILES[capsuleOf(color, form)] = { game: "capsule", color, loose: form !== Form.Virus };
  TILES[Tile.PanelRed + color] = { game: "panel", color, loose: true };
}

/** A capsule half or virus in one of Fusion's colors. Capsule counts its own in another order. */
export function capsuleOf(color: number, form: number): number {
  return capsuleTile([0, 3, 2, 1][color]!, form);
}

/** A virus is solid: it never falls, and only a color match removes it. */
export function isVirus(tile: number): boolean {
  return isCapsuleTile(tile) && formOf(tile) === Form.Virus;
}

export function countViruses(cells: FusionCells): number {
  let count = 0;
  for (const tile of cells) if (isVirus(tile)) count++;
  return count;
}

/** The same half without its partner. Other tiles stay as they are. */
export function unlinked(tile: number): number {
  return isCapsuleTile(tile) && !isVirus(tile) ? capsuleTile(colorOf(tile), Form.Single) : tile;
}

/** Where each linked form's partner is. */
const PARTNER: Partial<Record<number, number>> = { [Form.Left]: 1, [Form.Right]: -1, [Form.Bottom]: FUSION_WIDTH, [Form.Top]: -FUSION_WIDTH };

export function partnerOf(cells: FusionCells, at: number): number | null {
  const tile = cells[at]!;
  const offset = isCapsuleTile(tile) ? PARTNER[formOf(tile)] : undefined;
  return offset === undefined ? null : at + offset;
}

/** Empties a cell. A capsule half that was linked to it is single from now on. */
export function removeCell(cells: FusionCells, at: number): void {
  const partner = partnerOf(cells, at);
  if (partner !== null) cells[partner] = unlinked(cells[partner]!);
  cells[at] = Tile.Empty;
}

/** Stands in for a frozen falling piece, so that nothing moves into it. Never part of a saved board. */
export const BLOCKED = 255;

/** Undefined for an empty cell and for tiles that have no place in Fusion. */
export function fusionTile(tile: number): FusionTile | undefined {
  return TILES[tile];
}

export function isLoose(tile: number): boolean {
  return TILES[tile]?.loose ?? false;
}

function isGarbage(tile: number): boolean {
  return tile === Tile.BlobGarbage;
}

/** Moves a tile down by up to `rows`, until something holds it. Linked halves move together, started from the left or bottom one. */
function lower(cells: FusionCells, at: number, rows: number): void {
  const tile = cells[at]!;
  const partner = partnerOf(cells, at);
  if (partner !== null && partner < at) return;
  const beside = partner === at + 1;
  let to = at;
  for (let i = 0; i < rows && to >= FUSION_WIDTH; i++) {
    if (cells[to - FUSION_WIDTH] !== Tile.Empty || (beside && cells[to + 1 - FUSION_WIDTH] !== Tile.Empty)) break;
    to -= FUSION_WIDTH;
  }
  if (to === at) return;
  const other = partner === null ? null : cells[partner]!;
  cells[at] = Tile.Empty;
  if (partner !== null) cells[partner] = Tile.Empty;
  cells[to] = tile;
  if (partner !== null) cells[to + partner - at] = other!;
}

/** Drops loose cells straight down until something holds them. */
export function settle(cells: FusionCells): void {
  for (let at = FUSION_WIDTH; at < cells.length; at++) if (isLoose(cells[at]!)) lower(cells, at, FUSION_HEIGHT);
}

/** Lands a tile on top of a column. Returns its row, or null if the column is full and the tile is lost. */
export function dropFromTop(cells: FusionCells, x: number, tile: number): number | null {
  let y = FUSION_HEIGHT;
  while (y > 0 && cells[(y - 1) * FUSION_WIDTH + x] === Tile.Empty) y--;
  if (y === FUSION_HEIGHT) return null;
  cells[y * FUSION_WIDTH + x] = tile;
  return y;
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
    let filled = 0;
    while (filled < FUSION_WIDTH && fusionTile(cells[start + filled]!)?.game === "tetra") filled++;
    if (filled === FUSION_WIDTH) lines.push({ game: "tetra", cells: Array.from({ length: FUSION_WIDTH }, (_, x) => start + x), color: -1 });
  }
  return lines;
}

/** Color matches need a piece of the game whose rule it is. The hidden rows take no part. */
const colorAt = (cells: FusionCells, at: number) => fusionTile(cells[at]!)?.color ?? -1;
const hasPieceOf = (cells: FusionCells, match: number[], game: GameMode) => match.some((at) => fusionTile(cells[at]!)?.game === game);

function connectedGroups(cells: FusionCells): FusionMatch[] {
  const groups: FusionMatch[] = [];
  const seen = new Uint8Array(VISIBLE_CELLS);
  for (let start = 0; start < VISIBLE_CELLS; start++) {
    const color = colorAt(cells, start);
    if (color < 0 || seen[start]) continue;
    const group = [start];
    seen[start] = 1;
    // `group` grows while the loop runs.
    for (const at of group) {
      for (const next of neighbors(at)) {
        if (next >= VISIBLE_CELLS || seen[next] || colorAt(cells, next) !== color) continue;
        seen[next] = 1;
        group.push(next);
      }
    }
    if (group.length >= BLOB_GROUP && hasPieceOf(cells, group, "blob")) groups.push({ game: "blob", cells: group, color });
  }
  return groups;
}

/** Runs of one color along rows and columns, as long as they go. */
function straightLines(cells: FusionCells, game: GameMode, shortest: number): FusionMatch[] {
  const lines: FusionMatch[] = [];
  const scan = (start: number, length: number, stride: number) => {
    let from = 0;
    let color = -1;
    for (let i = 0; i <= length; i++) {
      const here = i < length ? colorAt(cells, start + i * stride) : -1;
      if (here === color) continue;
      if (color >= 0 && i - from >= shortest) {
        const run = Array.from({ length: i - from }, (_, j) => start + (from + j) * stride);
        if (hasPieceOf(cells, run, game)) lines.push({ game, cells: run, color });
      }
      from = i;
      color = here;
    }
  };
  for (let y = 0; y < FUSION_VISIBLE_HEIGHT; y++) scan(y * FUSION_WIDTH, FUSION_WIDTH, 1);
  for (let x = 0; x < FUSION_WIDTH; x++) scan(x, FUSION_VISIBLE_HEIGHT, FUSION_WIDTH);
  return lines;
}

/** The rule each game adds. A virus is a piece of Capsule here. */
const CLEAR_RULES: Record<GameMode, ClearRule> = {
  tetra: fullLines,
  blob: connectedGroups,
  capsule: (cells) => straightLines(cells, "capsule", 4),
  panel: (cells) => straightLines(cells, "panel", 3),
};

/** Everything that clears now. A cell can be in several matches. */
export function findMatches(cells: FusionCells, games: readonly GameMode[]): FusionMatch[] {
  return games.flatMap((game) => CLEAR_RULES[game](cells));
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

/** Removes them. Rows above a full line move down with it, but viruses stay and hold up what is on them. Then loose cells fall. */
export function removeMatches(cells: FusionCells, matches: readonly FusionMatch[]): void {
  const { matched, garbage } = cellsRemoved(cells, matches);
  for (const at of [...matched, ...garbage]) removeCell(cells, at);
  const lines = matches.filter(({ game }) => game === "tetra").map((line) => Math.floor(line.cells[0]! / FUSION_WIDTH));
  if (lines.length > 0) {
    for (let at = FUSION_WIDTH; at < cells.length; at++) {
      if (!fusionTile(cells[at]!) || isVirus(cells[at]!)) continue;
      lower(cells, at, lines.filter((line) => line < Math.floor(at / FUSION_WIDTH)).length);
    }
  }
  settle(cells);
}
