import { Tile } from "../tiles";
import { CAPSULE_HEIGHT, CAPSULE_VISIBLE_HEIGHT, CAPSULE_WIDTH } from "./capsuleRules";

/**
 * What locked halves and viruses do by themselves: fall, line up and clear. Cells are tiles, bottom
 * row first. Players that plan ahead use these too.
 */
export type CapsuleCells = number[] | Uint8Array;

export const CAPSULE_COLORS = 3;
/** Fusion's capsules also come in green, which has tiles here but never appears in Capsule itself. */
export const CAPSULE_TILE_COLORS = 4;

/** A tile is a color and a form. A linked half's form says where its partner is. */
export const Form = { Virus: 0, Single: 1, Left: 2, Right: 3, Bottom: 4, Top: 5 } as const;
const FORMS = 6;
const LAST_TILE = Tile.CapsuleFirst + CAPSULE_TILE_COLORS * FORMS - 1;

/** `color` counts from 0: red, yellow, blue, green. */
export const capsuleTile = (color: number, form: number): number => Tile.CapsuleFirst + color * FORMS + form;
export const isCapsuleTile = (tile: number): boolean => tile >= Tile.CapsuleFirst && tile <= LAST_TILE;

/** By tile, because planning players ask for these constantly. No color, or no form, is NONE. */
const NONE = 255;
const COLORS = new Uint8Array(256).fill(NONE);
const FORMS_OF = new Uint8Array(256).fill(NONE);
for (let tile = Tile.CapsuleFirst; tile <= LAST_TILE; tile++) {
  COLORS[tile] = Math.floor((tile - Tile.CapsuleFirst) / FORMS);
  FORMS_OF[tile] = (tile - Tile.CapsuleFirst) % FORMS;
}
export const colorOf = (tile: number): number => COLORS[tile]!;
export const formOf = (tile: number): number => FORMS_OF[tile]!;
export const isVirus = (tile: number): boolean => FORMS_OF[tile] === Form.Virus;

const WIDTH = CAPSULE_WIDTH;
const VISIBLE_CELLS = WIDTH * CAPSULE_VISIBLE_HEIGHT;
const LINE = 4;

/** Where a linked half's partner is, by form. */
const PARTNER: readonly number[] = [0, 0, 1, -1, WIDTH, -WIDTH];

export function countViruses(cells: CapsuleCells): number {
  let count = 0;
  for (let at = 0; at < cells.length; at++) if (isVirus(cells[at]!)) count++;
  return count;
}

/** The row above everything in this column. Gaps further down don't count. */
export function columnTop(cells: CapsuleCells, x: number): number {
  let y = CAPSULE_HEIGHT;
  while (y > 0 && cells[(y - 1) * WIDTH + x] === Tile.Empty) y--;
  return y;
}

/** Lets everything fall that nothing holds up. Linked halves fall together, and viruses stay. */
export function settle(cells: CapsuleCells): void {
  // From the bottom up, so whatever could hold a half up has already come to rest.
  for (let at = WIDTH; at < cells.length; at++) {
    const tile = cells[at]!;
    if (tile === Tile.Empty) continue;
    const form = formOf(tile);
    // Virus, or moved along with its partner.
    if (form === Form.Virus || form === Form.Right || form === Form.Top) continue;
    let to = at;
    while (to >= WIDTH && cells[to - WIDTH] === Tile.Empty && (form !== Form.Left || cells[to - WIDTH + 1] === Tile.Empty)) to -= WIDTH;
    if (to === at) continue;
    const partner = PARTNER[form]!;
    const other = cells[at + partner]!;
    cells[at] = cells[at + partner] = Tile.Empty;
    cells[to + partner] = other;
    cells[to] = tile;
  }
}

/** Working memory, reused because planning players look for lines constantly. */
const marked = new Uint8Array(VISIBLE_CELLS);

function markLines(cells: CapsuleCells, rows: number, columns: number, alongRow: number, acrossRow: number): number {
  let lines = 0;
  for (let row = 0; row < rows; row++) {
    let length = 0;
    let color = NONE;
    let at = row * acrossRow;
    for (let i = 0; i <= columns; i++, at += alongRow) {
      const here = i < columns ? COLORS[cells[at]!]! : NONE;
      if (here === color) {
        length++;
        continue;
      }
      if (length >= LINE && color !== NONE) {
        lines++;
        for (let back = 1; back <= length; back++) marked[at - back * alongRow] = 1;
      }
      color = here;
      length = 1;
    }
  }
  return lines;
}

/** Marks every line of four or more in the visible rows. Returns how many there are. */
function findLines(cells: CapsuleCells): number {
  marked.fill(0);
  return markLines(cells, CAPSULE_VISIBLE_HEIGHT, WIDTH, 1, WIDTH) + markLines(cells, WIDTH, CAPSULE_VISIBLE_HEIGHT, WIDTH, 1);
}

/** The cells in lines, once each. */
export function linedUp(cells: CapsuleCells): number[] {
  if (findLines(cells) === 0) return [];
  return Array.from(marked.keys()).filter((at) => marked[at]);
}

export interface Clear {
  lines: number;
  viruses: number;
  /** Viruses included. */
  tiles: number;
}

/** Clears every line, splits the capsules that lost a half and lets the rest fall. Null if there is no line. */
export function clearLines(cells: CapsuleCells): Clear | null {
  const lines = findLines(cells);
  if (lines === 0) return null;
  let viruses = 0;
  let tiles = 0;
  for (let at = 0; at < VISIBLE_CELLS; at++) {
    if (!marked[at]) continue;
    const form = formOf(cells[at]!);
    if (form === Form.Virus) viruses++;
    const partner = at + PARTNER[form]!;
    if (partner !== at && cells[partner] !== Tile.Empty) cells[partner] = capsuleTile(colorOf(cells[partner]!), Form.Single);
    cells[at] = Tile.Empty;
    tiles++;
  }
  settle(cells);
  return { lines, viruses, tiles };
}
