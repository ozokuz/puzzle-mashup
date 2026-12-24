import type { BoardGame } from "../../core/gameModes";
import type { AssetSet } from "../assets/assets";
import { drawnAssets } from "../assets/drawnAssets";
import { el } from "./dom";

/** Pixels per CSS pixel, so that pictures stay sharp in fullscreen on a fine screen. */
const SHARPNESS = 3;

function picture(name: string, width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  // The style sheet sets the size on the screen.
  const canvas = el("canvas", { class: name, width: String(Math.round(width * SHARPNESS)), height: String(Math.round(height * SHARPNESS)), "aria-hidden": "true" });
  const context = canvas.getContext("2d")!;
  context.scale(SHARPNESS, SHARPNESS);
  draw(context);
  return canvas;
}

let iconAssets: AssetSet = drawnAssets;

/** What stands for a game in a menu. The name is always beside it. */
export function gameIcon(game: BoardGame): HTMLCanvasElement {
  const icon = picture("game-icon", 24, 24, (context) => iconAssets.drawIcon(context, game, 24));
  icon.dataset.game = game;
  return icon;
}

/** Changes the look of every icon, on open screens too. */
export function useIconsOf(assets: AssetSet): void {
  iconAssets = assets;
  for (const icon of document.querySelectorAll<HTMLCanvasElement>("canvas.game-icon")) icon.replaceWith(gameIcon(icon.dataset.game as BoardGame));
}

const LOGO_HEIGHT = 160;

export const logo = ({ logo: { ratio, draw } }: AssetSet = drawnAssets): HTMLElement =>
  el("h1", { "aria-label": "Puzzle Mashup" }, picture("logo", LOGO_HEIGHT * ratio, LOGO_HEIGHT, (context) => draw(context, LOGO_HEIGHT)));
