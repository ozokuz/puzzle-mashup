import type { BoardGame } from "../../../core/gameModes";
import { CAPSULE_TILE_COLORS, capsuleTile, Form } from "../../../core/capsule/capsuleCells";
import { Tile } from "../../../core/tiles";
import type { Color } from "../assets";

/**
 * Every color of the drawn look. They were chosen by measuring how far apart they are, also for people who see fewer
 * colors, and `tests/render/colors.test.ts` keeps it that way.
 */

/** What matches in Blob, Capsule, Panel and Fusion. One red for all of them, because in Fusion they match each other. */
export type MatchColor = "red" | "green" | "blue" | "yellow" | "purple";
export const MATCH_COLORS: Record<MatchColor, string> = { red: "#db344c", green: "#1eecb6", blue: "#01a8fc", yellow: "#eddc3f", purple: "#8e3fbe" };
/** The sign on it: light on the dark ones and dark on the light ones, so that this differs too. */
export const SIGN_COLORS: Record<MatchColor, string> = { red: "#ffffff", green: "#04483f", blue: "#062a5c", yellow: "#5a3a00", purple: "#ffffff" };

export const INK = "#1a1433";
export const GREY = "#8f93a8";
export const PANEL_GREY = "#737894";

/** Capsule's order of colors. */
export const CAPSULE_ORDER: readonly MatchColor[] = ["red", "yellow", "blue", "green"];

export const BLOBS: Record<number, MatchColor> = {
  [Tile.BlobRed]: "red", [Tile.BlobGreen]: "green", [Tile.BlobBlue]: "blue", [Tile.BlobYellow]: "yellow", [Tile.BlobPurple]: "purple",
};
export const PANELS: Record<number, MatchColor> = {
  [Tile.PanelRed]: "red", [Tile.PanelGreen]: "green", [Tile.PanelBlue]: "blue", [Tile.PanelYellow]: "yellow", [Tile.PanelPurple]: "purple",
};

const inMatchColors = (tiles: Record<number, MatchColor>) => Object.entries(tiles).map(([tile, color]) => [tile, MATCH_COLORS[color]] as const);

export const TILE_COLORS: Record<number, string> = {
  [Tile.TetraI]: "#c53046",
  [Tile.TetraJ]: "#2df1ac",
  [Tile.TetraL]: "#feb9dc",
  [Tile.TetraO]: "#01abed",
  [Tile.TetraS]: "#f89459",
  [Tile.TetraT]: "#e9f644",
  [Tile.TetraZ]: "#645de3",
  [Tile.TetraGarbage]: GREY,
  [Tile.BlobGarbage]: GREY,
  ...Object.fromEntries([...inMatchColors(BLOBS), ...inMatchColors(PANELS)]),
  // Every form of a color looks alike from afar.
  ...Object.fromEntries(Array.from({ length: CAPSULE_TILE_COLORS }, (_, i) => Object.values(Form).map((form) => [capsuleTile(i, form), MATCH_COLORS[CAPSULE_ORDER[i]!]])).flat()),
};

/** Each game's place: the color of its frame, and the tinted dark of its board. */
export const GAME_COLORS: Record<BoardGame, { frame: string; fill: string }> = {
  tetra: { frame: "#1c78c4", fill: "#071529" },
  blob: { frame: "#a04c66", fill: "#260c1f" },
  capsule: { frame: "#8dcfab", fill: "#04211f" },
  panel: { frame: "#cc852e", fill: "#24140a" },
  fusion: { frame: "#b4a6d0", fill: "#150f2e" },
};

export function hex(color: string, alpha = 1): Color {
  const value = Number.parseInt(color.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, alpha];
}
