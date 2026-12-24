import { INK, MATCH_COLORS, SIGN_COLORS, TILE_COLORS } from "./palette";
import { Tile } from "../../../core/tiles";
import { polygon, rounded, type Context } from "./shapes";

/** How wide the title is for its height. */
export const LOGO_RATIO = 3.1;

const SHELL = "#f4f7ff";

/** Blank tiles of the four games to write on, in a square of 1 × 1. A capsule takes two of them. */
const BLANKS: Record<string, (c: Context) => void> = {
  tetra: (c) => {
    polygon(c, [[0, 0], [1, 0], [1, 1], [0, 1]], TILE_COLORS[Tile.TetraO]!);
    polygon(c, [[0, 0], [1, 0], [0.88, 0.12], [0.12, 0.12]], "rgb(255 255 255 / 0.5)");
    polygon(c, [[0, 0], [0.12, 0.12], [0.12, 0.88], [0, 1]], "rgb(255 255 255 / 0.22)");
    polygon(c, [[1, 0], [1, 1], [0.88, 0.88], [0.88, 0.12]], "rgb(20 10 60 / 0.22)");
    polygon(c, [[0, 1], [0.12, 0.88], [0.88, 0.88], [1, 1]], "rgb(20 10 60 / 0.42)");
  },
  blob: (c) => rounded(c, 0, 0, 1, 1, 0.42, MATCH_COLORS.green),
  left: (c) => half(c, [0.46, 0, 0, 0.46], 0.08, MATCH_COLORS.red),
  right: (c) => half(c, [0, 0.46, 0.46, 0], 0, MATCH_COLORS.yellow),
  panel: (c) => {
    rounded(c, 0, 0, 1, 1, 0.2, "#58277a");
    rounded(c, 0, 0, 1, 0.88, 0.2, MATCH_COLORS.purple);
    c.strokeStyle = SIGN_COLORS.purple;
    c.globalAlpha = 0.4;
    c.lineWidth = 0.04;
    c.strokeRect(0.1, 0.1, 0.8, 0.68);
    c.globalAlpha = 1;
  },
};

function half(c: Context, corners: number[], left: number, color: string): void {
  c.fillStyle = SHELL;
  c.beginPath();
  c.roundRect(0, 0, 1, 1, corners);
  c.fill();
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(left, 0.08, 0.92, 0.84, corners.map((radius) => (radius ? 0.38 : 0)));
  c.fill();
}

const WORDS = [
  ["P", "tetra"], ["U", "blob"], ["Z", "left"], ["Z", "right"], ["L", "panel"], ["E", "tetra"],
  ["M", "panel"], ["A", "left"], ["S", "right"], ["H", "tetra"], ["U", "blob"], ["P", "panel"],
] as const;

/** The game's name, a letter on a tile of each game in turn, in a rectangle LOGO_RATIO times as wide as high. */
export function drawLogo(c: Context, height: number, font: string): void {
  const tile = height * 0.48;
  const width = height * LOGO_RATIO;
  WORDS.forEach(([letter, blank], i) => {
    const row = Math.floor(i / 6);
    // The lower word sits half a tile further in, as in a wall that has started to shift.
    const x = (width - tile * 6.5) / 2 + ((i % 6) + row * 0.5) * tile;
    c.save();
    c.translate(x, height * 0.02 + row * tile);
    c.save();
    // Halves of a capsule touch, and everything else has a little air.
    const gap = blank === "left" || blank === "right" ? 0 : tile * 0.02;
    c.translate(gap, tile * 0.02);
    c.scale(tile - gap * 2, tile * 0.96);
    BLANKS[blank]!(c);
    c.restore();
    c.font = font.replace("{size}", String(Math.round(tile * 0.72)));
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    c.lineJoin = "round";
    c.lineWidth = tile * 0.14;
    c.strokeStyle = INK;
    c.strokeText(letter, tile / 2, tile * 0.75);
    c.fillStyle = "#ffffff";
    c.fillText(letter, tile / 2, tile * 0.75);
    c.restore();
  });
}
