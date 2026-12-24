import { CAPSULE_TILE_COLORS, capsuleTile, Form } from "../../src/core/capsule/capsuleCells";
import { Tile } from "../../src/core/tiles";

const named = Object.entries(Tile).filter(([name]) => /^(Tetra|Blob|Panel(Red|Green|Blue|Yellow|Purple)$)/.test(name));

/** Every tile that is drawn differently from the others, by name. */
export const EVERY_TILE: Record<string, number> = Object.fromEntries([
  ...named,
  ...Array.from({ length: CAPSULE_TILE_COLORS }, (_, color) => Object.entries(Form).map(([form, value]) => [`Capsule${color}${form}`, capsuleTile(color, value)])).flat(),
  ...Array.from({ length: 16 }, (_, joined) => [`PanelGarbage${joined}`, Tile.PanelGarbage + joined]),
]);
