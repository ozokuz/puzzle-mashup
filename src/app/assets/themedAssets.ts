import { themeColors, type Theme } from "../shared/themes";
import type { AssetSet } from "./assets";

/** What a theme changes on the canvas: the colors around the boards. */
export function aroundBoards(theme: Theme): Pick<AssetSet["colors"], "background" | "frame" | "panel" | "label"> {
  const { canvas, surface, muted } = themeColors(theme);
  return { background: canvas, frame: muted, panel: surface, label: muted };
}

/** A look in a theme. Pieces, boards, and the colors of garbage, targets and attackers stay as they are. */
export function withTheme(look: AssetSet, theme: Theme): AssetSet {
  return { ...look, colors: { ...look.colors, ...aroundBoards(theme) } };
}
