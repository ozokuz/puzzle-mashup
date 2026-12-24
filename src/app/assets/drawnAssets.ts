import { colorOf, Form, formOf, isCapsuleTile } from "../../core/capsule/capsuleCells";
import { isPanelGarbage } from "../../core/panel/panelCells";
import { Tile } from "../../core/tiles";
import type { AssetSet } from "./assets";
import { drawBlob, drawPebble } from "./drawn/blobTiles";
import { drawCorner, drawIcon, drawRow } from "./drawn/boards";
import { drawHalf, drawVirus } from "./drawn/capsuleTiles";
import { drawLogo, LOGO_RATIO } from "./drawn/logo";
import { drawClearing, drawCrushed, drawFrozen, drawHelperMark, drawLanding, drawSinking, drawSolidBase } from "./drawn/marks";
import { BLOBS, CAPSULE_ORDER, GAME_COLORS, hex, PANEL_GREY, PANELS, TILE_COLORS } from "./drawn/palette";
import { drawFamiliarSmallTile, drawFamiliarTile, familiarTileColor } from "./drawn/familiarTiles";
import { drawCursor, drawPanel, drawSlab } from "./drawn/panelTiles";
import { drawSmallTile } from "./drawn/smallTiles";
import type { Context } from "./drawn/shapes";
import { drawTetraTile } from "./drawn/tetraTiles";
import { SYNTH_MUSIC } from "./music";
import { SYNTH_SOUNDS } from "./synthSounds";

/** Shapes drawn in code: bright and flat (GDD 8). Each game's are in a file of their own in `drawn/`. */
const FONT = "800 {size}px 'Trebuchet MS', 'Noto Sans', system-ui, sans-serif";

/** How pieces look. Everything around them is alike in both looks. */
type Pieces = Pick<AssetSet, "drawTile" | "drawSmallTile" | "tileColor" | "flatSmallBoards" | "ghost" | "joint">;

function drawTile(context: Context, tile: number, size: number): void {
  if (tile === Tile.BlobGarbage) drawPebble(context, size);
  else if (isPanelGarbage(tile)) drawSlab(context, tile - Tile.PanelGarbage, size);
  else if (tile in PANELS) drawPanel(context, PANELS[tile]!, size);
  else if (tile in BLOBS) drawBlob(context, BLOBS[tile]!, size);
  else if (!isCapsuleTile(tile)) drawTetraTile(context, tile, size);
  else if (formOf(tile) === Form.Virus) drawVirus(context, CAPSULE_ORDER[colorOf(tile)]!, size);
  else drawHalf(context, formOf(tile), CAPSULE_ORDER[colorOf(tile)]!, size);
}

/** Colors that color-blind people can tell apart as well, and a sign for each. */
const COLOR_BLIND: Pieces = {
  drawTile,
  drawSmallTile,
  tileColor: (tile) => hex(isPanelGarbage(tile) ? PANEL_GREY : (TILE_COLORS[tile] ?? "#ffffff")),
  flatSmallBoards: false,
  ghost: 0.42,
  joint: { thickness: 0.72, fillsSquares: true },
};

const FAMILIAR: Pieces = {
  drawTile: drawFamiliarTile,
  drawSmallTile: drawFamiliarSmallTile,
  tileColor: (tile) => hex(familiarTileColor(tile)),
  flatSmallBoards: true,
  ghost: 0.3,
  joint: { thickness: 0.56, fillsSquares: false },
};

const withPieces = (pieces: Pieces): AssetSet => ({
  ...pieces,
  drawIcon: (context, game, size) => drawIcon(context, game, size, pieces.drawTile),
  drawRow,
  drawCorner,
  logo: { ratio: LOGO_RATIO, draw: (context, height) => drawLogo(context, height, FONT) },
  drawClearing,
  drawCursor,
  isSolid: (tile) => isCapsuleTile(tile) && formOf(tile) === Form.Virus,
  drawSolidBase,
  drawHelperMark,
  drawSinking,
  drawCrushed,
  drawFrozen,
  drawLanding,
  joins: (tile) => tile in BLOBS,
  boards: {
    tetra: look("tetra"),
    blob: look("blob"),
    capsule: look("capsule"),
    panel: look("panel"),
    fusion: look("fusion"),
  },
  colors: {
    background: hex("#100c22"),
    frame: hex("#7d78c9"),
    panel: hex("#1f1940"),
    label: hex("#c9c6f2"),
    notice: hex("#ffffff"),
    garbageOnTheWay: hex("#2f7fd6"),
    garbageReady: hex("#ff5a2c"),
    meter: hex("#2fc4b2"),
    meterLow: hex("#ff6a3d"),
    chain: hex("#ffc94a"),
    // The first is for someone alone at this computer. None is near the attackers' red.
    targets: ["#ffd93b", "#4fe3ff", "#7dff8a", "#ff9df2", "#ffffff", "#a9a4ff", "#ffb04a", "#5affd0"].map((color) => hex(color)),
    attacker: hex("#ff4b5f"),
  },
  font: FONT,
  sounds: SYNTH_SOUNDS,
  music: SYNTH_MUSIC,
});

/** What everyone sees who doesn't ask for something else. */
export const drawnAssets = withPieces(FAMILIAR);
/** For players who turned on the color-blind look. */
export const colorBlindAssets = withPieces(COLOR_BLIND);

function look(game: keyof typeof GAME_COLORS) {
  const { frame, fill } = GAME_COLORS[game];
  return { frame: hex(frame), fill: hex(fill), hiddenRows: hex(fill, 0.55) };
}
