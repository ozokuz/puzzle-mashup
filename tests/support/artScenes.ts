// Runs inside the app's window: every game by itself at moments that show its art, and a sheet of all tiles at every size.
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { capsuleTile, Form } from "../../src/core/capsule/capsuleCells";
import { builtBoards, type BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { Tile } from "../../src/core/tiles";
import { difference, EVERY_VISION } from "./colorVision";
import { cpuRound, offerScenes, type Drawn } from "./scenes";

const board = (gameMode: "tetra" | "blob" | "capsule" | "panel", rulePreset: "classic" | "modern" = "modern"): BoardSetup => ({ gameMode, rulePreset });
const twice = (one: BoardSetup) => [one, one];
const waits = (onTheWay: boolean) => (views: readonly BoardView[]) => views[0]!.incoming.some((garbage) => garbage.onTheWay === onTheWay);
const clears = (views: readonly BoardView[]) => views[0]!.clearing.length > 0;

/** Every built board at once, the first with something to clear. */
const mixed = (): Drawn[] => {
  const all = cpuRound(builtBoards(), 1300, (views) => views.filter((view) => view.alive).length >= 5);
  return all.map((one, i) => (i === 2 ? { ...one, mark: { aimedAtBy: [0], isAttacker: false } } : i === 4 ? { ...one, mark: { aimedAtBy: [], isAttacker: true } } : one));
};
const noticed = (one: Drawn, ...lines: string[]): Drawn => ({ ...one, notice: { lines, strength: 1 } });

offerScenes("artScenes", {
  tetra: () => cpuRound(twice(board("tetra")), 1500, waits(true)),
  blob: () => cpuRound(twice(board("blob")), 1500, clears),
  "blob-classic": () => cpuRound(twice(board("blob", "classic")), 2000, waits(false)),
  capsule: () => cpuRound(twice(board("capsule")), 900, clears),
  panel: () => cpuRound(twice(board("panel")), 900, clears),
  "tetra-and-blob": () => cpuRound([board("tetra"), board("blob")], 1200, waits(false)),
  "capsule-and-panel": () => cpuRound([board("capsule"), board("panel")], 1200, waits(true)),
  notices: () => {
    const [tetra, blob] = cpuRound([board("tetra"), board("blob")], 1200);
    return [noticed(tetra!, "T-spin Double", "Back-to-back", "Combo 4"), noticed(blob!, "4-chain", "All clear")];
  },
  mixed,
});

/** All tiles in a row at each size, over the board of their game. Painted at the very size, as small tiles are. */
function sheet(): void {
  const canvas = document.createElement("canvas");
  Object.assign(canvas.style, { position: "fixed", inset: "0", zIndex: "2000", background: "#100c22" });
  [canvas.width, canvas.height] = [innerWidth, innerHeight];
  document.body.append(canvas);
  const c = canvas.getContext("2d")!;
  const colors = [0, 1, 2, 3];
  const rows = [
    ["tetra", [1, 2, 3, 4, 5, 6, 7, 8]], ["blob", [9, 10, 11, 12, 13, 14]],
    ["capsule", [...colors.map((color) => capsuleTile(color, Form.Virus)), ...colors.map((color) => capsuleTile(color, Form.Single)), capsuleTile(0, Form.Left), capsuleTile(1, Form.Right), capsuleTile(2, Form.Left), capsuleTile(3, Form.Right)]],
    ["panel", [64, 65, 66, 67, 68, Tile.PanelGarbage + 2, Tile.PanelGarbage + 3, Tile.PanelGarbage + 1]],
  ] as const;
  let y = 12;
  for (const size of [48, 30, 20, 14, 10, 8, 6, 5, 4, 3]) {
    let x = 12;
    for (const [game, tiles] of rows) {
      const { fill, frame } = drawnAssets.boards[game];
      const css = (color: readonly number[]) => `rgb(${color.slice(0, 3).map((part) => part * 255).join(" ")})`;
      c.fillStyle = css(frame);
      c.fillRect(x - 2, y - 2, tiles.length * size + 4, size + 4);
      c.fillStyle = css(fill);
      c.fillRect(x, y, tiles.length * size, size);
      tiles.forEach((tile, i) => {
        c.save();
        c.translate(x + i * size, y);
        if (size >= 10) drawnAssets.drawTile(c, tile, size);
        else drawnAssets.drawSmallTile(c, tile, size);
        c.restore();
      });
      x += tiles.length * size + 14;
      if (size > 30 && game === "blob") {
        x = 12;
        y += size + 10;
      }
    }
    y += size + 12;
  }
}

const MATCHING = {
  tetra: [1, 2, 3, 4, 5, 6, 7, 8],
  blob: [9, 10, 11, 12, 13, 14],
  // In Fusion there are four, and Capsule has the first three.
  capsules: [0, 1, 2, 3].map((color) => capsuleTile(color, Form.Single)),
  viruses: [0, 1, 2, 3].map((color) => capsuleTile(color, Form.Virus)),
  panel: [64, 65, 66, 67, 68, Tile.PanelGarbage],
};

/** The smallest difference between the average colors of two tiles of a game, as they are painted at each size, for every kind of color vision. */
function smallestDifferences(): { game: string; size: number; by: number }[] {
  const average = (tile: number, size: number, fill: readonly number[]) => {
    const c = new OffscreenCanvas(size, size).getContext("2d")! as unknown as CanvasRenderingContext2D;
    c.fillStyle = `rgb(${fill.slice(0, 3).map((part) => part * 255).join(" ")})`;
    c.fillRect(0, 0, size, size);
    if (size >= 10) drawnAssets.drawTile(c, tile, size);
    else drawnAssets.drawSmallTile(c, tile, size);
    const { data } = c.getImageData(0, 0, size, size);
    return [0, 1, 2].map((part) => data.reduce((sum, value, i) => (i % 4 === part ? sum + value : sum), 0) / (size * size) / 255) as [number, number, number];
  };
  return Object.entries(MATCHING).flatMap(([game, tiles]) =>
    [3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 24, 32].map((size) => {
      const look = drawnAssets.boards[game === "capsules" || game === "viruses" ? "capsule" : (game as "tetra" | "blob" | "panel")];
      const colors = tiles.map((tile) => average(tile, size, look.fill));
      const all = EVERY_VISION.flatMap((vision) => colors.flatMap((one, i) => colors.slice(i + 1).map((other) => difference(one, other, vision))));
      return { game, size, by: Math.min(...all) };
    }),
  );
}
Object.assign(window, { drawSheet: sheet, smallestDifferences });
