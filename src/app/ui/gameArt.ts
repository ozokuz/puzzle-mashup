import type { BoardGame } from "../../core/gameModes";
import type { AssetSet } from "../assets/assets";
import { drawnAssets } from "../assets/drawnAssets";
import { el } from "./dom";

/** Pixels per CSS pixel, so that pictures stay sharp in fullscreen on a fine screen. */
const SHARPNESS = 3;

type Draw = (context: CanvasRenderingContext2D, assets: AssetSet) => void;

/** The look that pictures are painted in. */
let art: AssetSet = drawnAssets;
const painters = new WeakMap<Element, () => void>();

/** A picture painted by the current look, which follows it for as long as it is on the page. */
export function picture(name: string, width: number, height: number, draw: Draw): HTMLCanvasElement {
  // The style sheet sets the size on the screen.
  const canvas = el("canvas", { class: `art ${name}`, width: String(Math.round(width * SHARPNESS)), height: String(Math.round(height * SHARPNESS)), "aria-hidden": "true" });
  const context = canvas.getContext("2d")!;
  context.scale(SHARPNESS, SHARPNESS);
  const paint = () => {
    context.clearRect(0, 0, width, height);
    draw(context, art);
  };
  painters.set(canvas, paint);
  paint();
  return canvas;
}

/** Paints one tile with its top-left corner at x, y. */
export function drawTileAt(context: CanvasRenderingContext2D, { drawTile }: AssetSet, tile: number, x: number, y: number, size: number): void {
  context.save();
  context.translate(x, y);
  drawTile(context, tile, size);
  context.restore();
}

/** What stands for a game in a menu. The name is always beside it. */
export function gameIcon(game: BoardGame): HTMLCanvasElement {
  const icon = picture("game-icon", 24, 24, (context, assets) => assets.drawIcon(context, game, 24));
  icon.dataset.game = game;
  return icon;
}

/** Changes the look of every picture, on open screens too. */
export function useArtOf(assets: AssetSet): void {
  art = assets;
  for (const canvas of document.querySelectorAll("canvas.art")) painters.get(canvas)?.();
}
