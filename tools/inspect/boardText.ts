import type { BoardView, PiecePreview, PlacedTile } from "../../src/core/boardView";
import { colorOf, Form, formOf, isCapsuleTile } from "../../src/core/capsule/capsuleCells";
import { fusionTile } from "../../src/core/fusion/fusionCells";
import type { BoardGame } from "../../src/core/gameModes";
import { isPanel, isPanelGarbage, JOINED } from "../../src/core/panel/panelCells";
import { TETRA_LETTERS } from "../../src/core/tetra/tetraPieces";
import { Tile } from "../../src/core/tiles";

/**
 * What the letters mean. As far as possible they are those of prepared boards in tests, except that a
 * capsule half linked to a partner to its right or above has its own, and Panel's blocks have edges.
 */
export const LEGEND: Record<BoardGame, string> = {
  tetra: "IJLOSTZ blocks, # garbage",
  blob: "RGBYP blobs, # garbage",
  capsule: "RYB viruses, ryb halves, 123 (456) the same colors linked to the half on the right (above)",
  panel: "RGBYP panels, [##] top row of a garbage block, [==] its other rows",
  fusion: "IJLOSTZ Tetra blocks, rgby blobs, RGBY viruses, 1234 panels, uvwx capsule halves, UVWX (5678) linked to the half on the right (above), # garbage; colors are red green blue yellow",
};

function halfLetter(form: number, color: number, [virus, half, left, bottom]: readonly [string, string, string, string]): string {
  return (form === Form.Virus ? virus : form === Form.Left ? left : form === Form.Bottom ? bottom : half)[color]!;
}

function letterOf(game: BoardGame, tile: number): string {
  if (tile === Tile.Empty) return ".";
  if (tile >= Tile.TetraI && tile <= Tile.TetraZ) return TETRA_LETTERS[tile - Tile.TetraI]!;
  if (tile === Tile.TetraGarbage || tile === Tile.BlobGarbage) return "#";
  if (isPanelGarbage(tile)) {
    const joined = tile - Tile.PanelGarbage;
    if (!(joined & JOINED.left)) return "[";
    if (!(joined & JOINED.right)) return "]";
    return joined & JOINED.above ? "=" : "#";
  }
  if (game === "fusion") {
    const { color } = fusionTile(tile)!;
    if (isCapsuleTile(tile)) return halfLetter(formOf(tile), color, ["RGBY", "uvwx", "UVWX", "5678"]);
    return (isPanel(tile) ? "1234" : "rgby")[color]!;
  }
  if (isCapsuleTile(tile)) return halfLetter(formOf(tile), colorOf(tile), ["RYB", "ryb", "123", "456"]);
  return "RGBYP"[tile - (isPanel(tile) ? Tile.PanelRed : Tile.BlobRed)]!;
}

const at = (cells: readonly { x: number; y: number }[]) => cells.map(({ x, y }) => `${x},${y}`).join(" ");

/** A Tetra piece is one letter, and others have one per cell. A filler has a "+" before all its cells, and a shifter a "*" before all its shapes, the one it shows first. */
function pieceName(game: BoardGame, cells: readonly PlacedTile[], { helper, becomes = [] }: Pick<PiecePreview, "helper" | "becomes"> = {}): string {
  if (helper === "shifter") return `*${[cells, ...becomes.map((other) => other.cells)].map((own) => pieceName(game, own)).join("/")}`;
  const name = cells.map(({ tile }) => letterOf(game, tile)).join("");
  if (helper === "filler") return `+${name}`;
  return cells[0]!.tile <= Tile.TetraZ ? name[0]! : name;
}

/** What a player sees, as a few lines of text. Positions are column,row from 0, and row 0 is the floor. */
export function boardText(view: BoardView): string {
  const { gameMode: game, width, cells } = view;
  const name = (own: readonly PlacedTile[], kind?: Pick<PiecePreview, "helper" | "becomes">) => pieceName(game, own, kind);
  const lines: string[] = [];
  const top = cells.findLastIndex((tile) => tile !== Tile.Empty);
  for (let y = Math.floor(top / width); y >= 0; y--) {
    const row = Array.from(cells.subarray(y * width, (y + 1) * width), (tile) => letterOf(game, tile)).join("");
    lines.push(`${String(y).padStart(2)} |${row}|${y >= view.visibleHeight ? " hidden" : ""}`);
  }
  lines.push(top < 0 ? "no locked tiles" : `rows above are empty, ${view.visibleHeight} are visible`);
  lines.push(view.falling.length > 0 ? `falling ${name(view.falling, { ...(view.fallingHelper && { helper: view.fallingHelper }), ...(view.fallingBecomes && { becomes: view.fallingBecomes }) })} at ${at(view.falling)}` : "no falling piece");
  if (view.clearing.length > 0) lines.push(`about to clear ${at(view.clearing)}`);
  if (view.next.length > 0) lines.push(`next ${view.next.map((piece) => name(piece.cells, piece)).join(" ")}`);
  const { hold, cursor, swapMeter, rising } = view;
  lines.push(hold ? `hold ${hold.piece ? name(hold.piece.cells, hold.piece) : "empty"}, ${hold.available ? "available" : "used for this piece"}` : "no hold");
  if (cursor) lines.push(`cursor ${Array.from({ length: cursor.width }, (_, i) => `${cursor.x + i},${cursor.y}`).join(" and ")}`);
  if (swapMeter) lines.push(`swap meter ${swapMeter.left} of ${swapMeter.full}`);
  if (rising) lines.push(`risen ${rising.sixteenths}/16 of a row${rising.row.length > 0 ? `, coming in ${rising.row.map((tile) => letterOf(game, tile)).join("")}` : ""}`);
  for (const { kind, length } of view.streaks) lines.push(`${kind} ${length}`);
  lines.push(garbageText(view));
  if (!view.alive) lines.push("topped out");
  return lines.join("\n");
}

function garbageText({ waitingGarbage, waitingFraction, incoming }: BoardView): string {
  if (waitingFraction) return "waiting garbage: less than a unit";
  if (waitingGarbage === 0) return "no waiting garbage";
  const sum = (onTheWay: boolean) => incoming.reduce((units, piece) => units + (piece.onTheWay === onTheWay ? piece.units : 0), 0);
  const [ready, onTheWay] = [sum(false), sum(true)];
  // Too little for any of the game's shapes waits for more.
  const parts = [[ready, "about to land"], [onTheWay, "on the way"], [waitingGarbage - ready - onTheWay, "too little to land"]] as const;
  return `waiting garbage ${waitingGarbage} units: ${parts.filter(([units]) => units > 0).map(([units, text]) => `${units} ${text}`).join(", ")}`;
}
