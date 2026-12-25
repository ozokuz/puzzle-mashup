import { isCapsuleTile } from "../../src/core/capsule/capsuleCells";
import { Tile } from "../../src/core/tiles";

/** Whose tile it is. */
export function gameModeOfTile(tile: number): string {
  if (isCapsuleTile(tile)) return "capsule";
  if (tile >= Tile.PanelRed) return "panel";
  return tile >= Tile.BlobRed ? "blob" : "tetra";
}
