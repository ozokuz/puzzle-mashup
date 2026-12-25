import { describe, expect, test } from "vitest";
import { boardModule, fusionBoards, type FusionBoardSetup } from "../../src/core/board";
import type { BoardView, PiecePreview } from "../../src/core/boardView";
import { Form, capsuleTile, formOf } from "../../src/core/capsule/capsuleCells";
import type { GameMode } from "../../src/core/gameModes";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { changeSetup, chooseBoard, cpuLevels, createLobby, matchSetupOf, readLobbySetup, setCpu } from "../../src/core/room/lobby";
import { Tile } from "../../src/core/tiles";
import { Button } from "../support/drive";
import { VersusDriver } from "../support/versus";

/** Tetra letters, then "rgby" blobs, "1234" panels and "#" garbage. */
const LETTERS: Record<number, string> = {
  [Tile.Empty]: ".", [Tile.TetraI]: "I", [Tile.TetraJ]: "J", [Tile.TetraL]: "L", [Tile.TetraO]: "O", [Tile.TetraS]: "S", [Tile.TetraT]: "T",
  [Tile.TetraZ]: "Z", [Tile.BlobRed]: "r", [Tile.BlobGreen]: "g", [Tile.BlobBlue]: "b", [Tile.BlobYellow]: "y", [Tile.BlobGarbage]: "#",
  [Tile.PanelRed]: "1", [Tile.PanelGreen]: "2", [Tile.PanelBlue]: "3", [Tile.PanelYellow]: "4",
};
/** Halves "uvwx" and viruses "RGBY" are red, green, blue and yellow too. Capsule's own order of colors is another. */
["uvwx", "RGBY"].forEach((letters, isVirus) => {
  [0, 3, 2, 1].forEach((color, i) => {
    for (const form of Object.values(Form)) if ((form === Form.Virus) === (isVirus === 1)) LETTERS[capsuleTile(color, form)] = letters[i]!;
  });
});

const fusion = (rows: string[] = [], pieces = "", games: GameMode[] = ["tetra", "blob"]): FusionBoardSetup => ({ gameMode: "fusion", games, start: { rows, pieces } });

function print(view: BoardView): string[] {
  const rows = Array.from({ length: view.height }, (_, y) => Array.from(view.cells.slice(y * view.width, (y + 1) * view.width), (t) => LETTERS[t] ?? "?").join(""));
  while (rows.at(-1) === "........") rows.pop();
  return rows.reverse();
}

/** Plays seat 0. The other seat does nothing. */
class FusionDriver extends VersusDriver {
  constructor(rows: string[] = [], pieces = "O O O O O O O", seed = 1, games?: GameMode[]) {
    super(fusion(rows, pieces, games), fusion(), {}, seed);
  }

  tap(button: number, times = 1): this {
    for (let i = 0; i < times; i++) this.frames(1, button).frames(1);
    return this;
  }

  /** Hard drops and waits for the next piece or the end. */
  drop(): this {
    this.frames(1, Button.HardDrop);
    this.until(() => this.view(0).falling.length > 0 || !this.view(0).alive);
    return this;
  }

  get rows(): string[] {
    return print(this.view(0));
  }

  get units(): number[] {
    return this.of("attack", 0).map(({ units }) => units);
  }
}

describe("board and pieces (GDD 4.3)", () => {
  test("the board is 8 × 16 and shows 5 next pieces and the hold", () => {
    const view = createMatch({ matchType: "fusion", seats: [{ board: { gameMode: "fusion", games: ["tetra", "blob"] } }] }, 1).view(0);
    expect([view.width, view.visibleHeight, view.next.length, view.rulePreset]).toEqual([8, 16, 5, null]);
    expect(view.hold).toEqual({ piece: null, available: true });
  });

  test("every bag has as many pieces of each game, all in the four shared colors", () => {
    const setup = fusionBoards()[0]!;
    const module = boardModule(setup);
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const state = module.create(setup, { pieces: seed, garbage: 0, other: 0 }) as { falling: { piece: { game: string; tiles: number[]; helper?: string } }; next: { game: string; tiles: number[]; helper?: string }[] };
      const bag = [state.falling.piece, ...state.next].filter(({ helper }) => !helper).slice(0, 14);
      expect(bag.filter(({ game }) => game === "tetra")).toHaveLength(7);
      expect(new Set(bag.filter(({ game }) => game === "tetra").map(({ tiles }) => tiles[0])).size).toBe(7);
      for (const { game, tiles } of bag) if (game === "blob") for (const tile of tiles) kinds.add(LETTERS[tile]!);
    }
    expect([...kinds].sort()).toEqual(["b", "g", "r", "y"]);
  });

  test("Tetra pieces and blob pairs can both be held, once per piece", () => {
    const tiles = (piece: PiecePreview | null | undefined) => piece?.cells.map(({ tile }) => LETTERS[tile]).join("");
    const d = new FusionDriver([], "T rg O O");
    d.tap(Button.Hold);
    expect(tiles(d.view(0).hold?.piece)).toBe("TTTT");
    expect(d.view(0).falling.map(({ tile }) => LETTERS[tile])).toEqual(["r", "g"]);
    d.tap(Button.Hold);
    expect(tiles(d.view(0).hold?.piece), "used for this piece").toBe("TTTT");
    d.drop().tap(Button.Hold);
    expect(tiles(d.view(0).hold?.piece)).toBe("OOOO");
    d.drop().tap(Button.Hold);
    d.drop();
    expect(d.of("pieceHeld", 0)).toHaveLength(3);
  });

  test("a blob pair can be held", () => {
    const d = new FusionDriver([], "rg O O O").tap(Button.Hold);
    expect(d.view(0).hold?.piece?.cells.map(({ tile }) => LETTERS[tile])).toEqual(["r", "g"]);
  });

  test("gravity is 30 frames and soft drop 2, and a grounded piece locks after 30", () => {
    const d = new FusionDriver();
    const low = () => Math.min(...d.view(0).falling.map(({ y }) => y));
    expect(low()).toBe(16);
    expect(d.frames(29) && low()).toBe(16);
    expect(d.frames(1) && low()).toBe(15);
    d.frames(30, Button.SoftDrop);
    expect(low()).toBe(0);
    d.frames(29);
    expect(d.of("pieceLocked", 0)).toHaveLength(0);
    d.frames(2);
    expect(d.of("pieceLocked", 0)).toHaveLength(1);
  });

  test.each([3, 4])("a piece at rest in the middle of the top row loses, column %i", (x) => {
    const column = Array.from({ length: 15 }, (_, i) => ".".repeat(x) + "rg"[i % 2] + ".".repeat(7 - x));
    const d = new FusionDriver(column, "by O O");
    if (x === 4) d.tap(Button.Right);
    d.drop();
    expect(d.of("toppedOut", 0)).toHaveLength(1);
    expect(d.match.winners).toEqual([1]);
  });

  test("a full column at the side doesn't lose", () => {
    const d = new FusionDriver(Array.from({ length: 16 }, (_, i) => `${"rg"[i % 2]}.......`)).drop();
    expect(d.view(0).alive).toBe(true);
  });
});

describe("sinking (GDD 4.3)", () => {
  test("a Tetra piece sinks to the floor, and what it crushed rains back in the same order", () => {
    const d = new FusionDriver(["...gb...", "...rg..."]).drop();
    expect(d.rows).toEqual(["...gb...", "...rg...", "...OO...", "...OO..."]);
  });

  test("it stops on a Tetra block", () => {
    const d = new FusionDriver(["...gb...", "...rT..."]).drop();
    expect(d.rows).toEqual(["...gb...", "...OO...", "...OO...", "...rT..."]);
  });

  test("loose pieces on a sinking piece come down with it", () => {
    // The T lies on both stacks and crushes one piece in each.
    const d = new FusionDriver(["..r.g...", "..b.y..."], "T O O O").drop();
    expect(d.rows).toEqual(["..r.g...", "..bTy...", "..TTT..."]);
  });

  test("without a hard drop it sinks 2 frames per row, and the next piece waits", () => {
    const d = new FusionDriver(["...gb...", "...rg...", "...gb..."]);
    d.until(() => d.of("pieceLocked", 0).length > 0, 3000);
    expect(d.rows).toEqual(["...OO...", "...OO...", "...gb...", "...rg...", "...gb..."]);
    d.frames(2);
    expect(d.rows).toEqual(["...OO...", "...OO...", "...rg...", "...gb..."]);
    d.frames(4);
    expect(d.rows).toEqual(["...gb...", "...rg...", "...gb...", "...OO...", "...OO..."]);
    expect(d.view(0).falling).toEqual([]);
  });

  test("crushed garbage is gone for good", () => {
    const d = new FusionDriver(["...#r...", "..##b..."]).drop();
    expect(d.rows).toEqual(["....r...", "....b...", "...OO...", "..#OO..."]);
  });

  test("a player sees what a sinking piece has crushed, and in which columns it will come back", () => {
    const d = new FusionDriver(["...g#...", "...rg..."]);
    d.until(() => d.of("pieceLocked", 0).length > 0, 3000);
    expect(d.view(0).sinking).toMatchObject({ crushed: [] });
    expect(d.view(0).sinking!.piece.map(({ x, y }) => [x, y]).sort()).toEqual([[3, 2], [3, 3], [4, 2], [4, 3]]);
    d.frames(2);
    // Garbage won't come back.
    expect(d.view(0).sinking!.crushed).toEqual([{ x: 3, y: 0, tile: Tile.BlobGreen }]);
    d.frames(2);
    expect(d.of("piecesCrushed", 0).map(({ cells }) => cells)).toEqual([
      [{ x: 3, y: 1, tile: Tile.BlobGreen }, { x: 4, y: 1, tile: Tile.BlobGarbage }],
      [{ x: 3, y: 0, tile: Tile.BlobRed }, { x: 4, y: 0, tile: Tile.BlobGreen }],
    ]);
    expect(d.view(0).sinking).toBeUndefined();
    expect(d.rows).toEqual(["...g....", "...rg...", "...OO...", "...OO..."]);
    const [returned, ...others] = d.of("piecesReturned", 0);
    expect(returned!.cells.map(({ x, y, tile }) => [x, y, LETTERS[tile]]).sort()).toEqual([[3, 2, "r"], [3, 3, "g"], [4, 2, "g"]]);
    expect(others).toEqual([]);
  });

  test("a hard drop reports the same, and a piece that crushes nothing reports nothing", () => {
    const d = new FusionDriver(["...g....", "...r...."]).drop();
    expect(d.of("piecesCrushed", 0).flatMap(({ cells }) => cells.map(({ tile }) => LETTERS[tile]))).toEqual(["g", "r"]);
    expect(d.of("piecesReturned", 0)).toMatchObject([{ cells: [{ x: 3, y: 2 }, { x: 3, y: 3 }] }]);
    const empty = new FusionDriver().drop();
    expect([...empty.of("piecesCrushed", 0), ...empty.of("piecesReturned", 0)]).toEqual([]);
  });

  test("blobs don't sink, and halves of a pair fall apart", () => {
    const d = new FusionDriver(["...g...."], "rb O O O").tap(Button.RotateCw).drop();
    expect(d.rows).toEqual(["...r....", "...gb..."]);
  });
});

describe("clears (GDD 4.3)", () => {
  test("a full row of Tetra blocks clears, and the rows above come down", () => {
    const d = new FusionDriver(["T.......", "III..III"]).drop();
    expect(d.rows).toEqual(["T..OO..."]);
    expect(d.of("fusionCleared", 0)).toMatchObject([{ chain: 1, games: ["tetra"], lines: 1, tiles: 8 }]);
  });

  test("a full row with a loose piece or garbage in it doesn't", () => {
    for (const tile of ["r", "#"]) {
      const d = new FusionDriver([`II${tile}..III`]).drop();
      expect(d.of("fusionCleared", 0)).toEqual([]);
    }
  });

  test("four connected blobs clear, three don't", () => {
    expect(new FusionDriver(["rr......"], "rb O O").tap(Button.RotateCw).tap(Button.Left).drop().rows).toEqual(["rrrb...."]);
    const four = new FusionDriver(["rr......"], "rr O O").tap(Button.RotateCw).tap(Button.Left).drop();
    expect(four.rows).toEqual([]);
    expect(four.of("fusionCleared", 0)).toMatchObject([{ chain: 1, games: ["blob"], lines: 0, tiles: 4 }]);
  });

  test("garbage beside a clear disappears, beside a line too", () => {
    expect(new FusionDriver(["#.......", "rrr....#"], "rr O O").drop().rows).toEqual([".......#"]);
    const line = new FusionDriver(["#.......", "III..III"]).drop();
    expect(line.of("fusionCleared", 0)).toMatchObject([{ garbage: 1 }]);
    expect(line.rows).toEqual(["...OO..."]);
  });
});

describe("the shared chain and attacks (GDD 4.3)", () => {
  /** The line clears, and the red blob on top of it falls to its three friends. */
  const LINE_THEN_POP = ["r.......", "III..III", "r..OO...", "rr.OO..."];

  test("lines send 0, 6, 12 and 24 units", () => {
    const rows = (n: number) => Array<string>(n).fill("III.IIII");
    for (const [n, units] of [[1, []], [2, [6]], [3, [12]], [4, [24]]] as const) {
      const d = new FusionDriver(rows(n), "I O O").tap(Button.RotateCw);
      const x = d.view(0).falling[0]!.x;
      d.tap(x > 3 ? Button.Left : Button.Right, Math.abs(x - 3)).drop();
      expect(d.units, `${n} lines`).toEqual(units);
    }
  });

  test("a line and a pop build one chain, and the pop uses the chain's power", () => {
    const d = new FusionDriver(LINE_THEN_POP).drop();
    expect(d.of("fusionCleared", 0).map(({ chain, games }) => [chain, games])).toEqual([[1, ["tetra"]], [2, ["blob"]]]);
    // 10 × 4 blobs × power 8 = 320 points, at 70 a unit.
    expect(d.units).toEqual([4]);
    expect(d.view(0).streaks).toEqual([{ kind: "chain", length: 2 }]);
  });

  test("a line as a later link gains 6 units, also with the next piece if it is quick", () => {
    const d = new FusionDriver(["III..III", "III..III", "III..III"], "O O O O").drop();
    expect(d.units).toEqual([6]);
    d.drop();
    expect(d.of("fusionCleared", 0).map(({ chain }) => chain)).toEqual([1, 2]);
    expect(d.units, "1 line sends nothing by itself").toEqual([6, 6]);
  });

  test("pieces that clear nothing don't keep the chain alive", () => {
    const d = new FusionDriver(LINE_THEN_POP).drop();
    const settled = d.match.roundFrame;
    for (let i = 0; i < 4 && d.view(0).streaks.length > 0; i++) d.drop();
    expect(d.view(0).streaks).toEqual([]);
    // Half a second, and at most the piece that was settling when it ran out.
    expect(d.match.roundFrame - settled).toBeLessThan(60);
    expect(d.of("fusionCleared", 0)).toHaveLength(2);
  });

  test("a piece that locks within the half second extends the chain, even if it clears later", () => {
    for (const [wait, chain] of [[0, 2], [10, 1]] as const) {
      const d = new FusionDriver(Array<string>(4).fill("III..III")).drop();
      // This one lands at the side and clears nothing. The next one clears two lines.
      d.tap(Button.Left, 3).drop().frames(wait).drop();
      expect(d.of("fusionCleared", 0).map((clear) => clear.chain), `${wait} frames`).toEqual([1, chain]);
    }
  });

  test("a player sees the chain's length and the time left from the first link on", () => {
    const d = new FusionDriver(["III..III"], "O O O");
    expect(d.view(0).sharedChain).toBeUndefined();
    d.frames(1, Button.HardDrop);
    d.until(() => d.of("fusionCleared", 0).length > 0);
    expect(d.view(0).sharedChain).toEqual({ length: 1, left: 30, full: 30 });
    d.until(() => d.view(0).falling.length > 0);
    const { left } = d.view(0).sharedChain!;
    d.frames(10);
    expect(d.view(0).sharedChain).toEqual({ length: 1, left: left - 10, full: 30 });
    d.frames(left - 10);
    expect(d.view(0).sharedChain).toBeUndefined();
  });

  test("the chain ends after half a second without a clear", () => {
    for (const [wait, chain] of [[28, 2], [30, 1]] as const) {
      const d = new FusionDriver(["III..III", "III..III", "III..III"]).drop().frames(wait).drop();
      expect(d.of("fusionCleared", 0).at(-1)!.chain, `${wait} frames`).toBe(chain);
    }
  });

  test("attacks between Fusion players start at 100%", () => {
    const d = new FusionDriver(Array<string>(2).fill("III..III")).drop();
    expect(d.of("garbageSent", 0)).toMatchObject([{ to: 1, units: 6 }]);
  });
});

describe("garbage (GDD 3.3)", () => {
  const garbage = (d: FusionDriver) => d.rows.join("").split("#").length - 1;

  test("lands after a placement that clears nothing, at most 16, in full rows first", () => {
    const d = new FusionDriver().give(0, 20);
    expect(garbage(d)).toBe(0);
    d.drop();
    expect(garbage(d)).toBe(16);
    expect(d.rows.at(-1)).toBe("###OO###");
    expect(d.view(0).waitingGarbage).toBe(4);
    d.drop();
    expect(d.view(0).waitingGarbage).toBe(0);
  });

  test("an attack cancels at full strength for 3 minutes, and then grows like what it sends", () => {
    const cancelled = (frame: number) => {
      const d = new FusionDriver(["III..III", "III..III"]);
      d.skipTo(frame);
      // On its way, so that it can be cancelled but doesn't land.
      d.match.step([], [{ seat: 0, units: 100, frame, readyFrame: frame + 1000 }]);
      d.drop();
      return [d.units, d.of("garbageCancelled", 0).map((e) => e.units), d.of("garbageSent", 0)];
    };
    // Opener protection doubles both.
    expect(cancelled(0)).toEqual([[6], [12], []]);
    expect(cancelled(4 * 3600)).toEqual([[6], [16], []]); // 6 × 1.48 = 8.88
  });

  test("waits after a clear, and while the chain is active", () => {
    const d = new FusionDriver(["III..III", "III..III"]).give(0, 30);
    d.drop();
    expect(d.of("garbageLanded", 0)).toEqual([]);
    d.drop();
    expect(d.of("garbageLanded", 0), "no clear, but the chain is still on").toEqual([]);
    d.drop();
    expect(d.of("garbageLanded", 0)).toMatchObject([{ units: 16 }]);
  });
});

const ALL: GameMode[] = ["tetra", "blob", "capsule", "panel"];
const all = (rows: string[] = [], pieces = "O O O O O O O") => new FusionDriver(rows, pieces, 1, ALL);
const games = (list: GameMode[], rows: string[] = [], pieces = "O O O O O O O") => new FusionDriver(rows, pieces, 1, list);
const viruses = (d: FusionDriver) => d.rows.join("").replace(/[^RGBY]/g, "").length;

describe("choosing games (GDD 4.3)", () => {
  test("any 2 to 4 of the four games", () => {
    expect(fusionBoards().map((board) => board.games.join("+")).sort()).toEqual([
      "blob+capsule", "blob+capsule+panel", "blob+panel", "capsule+panel", "tetra+blob", "tetra+blob+capsule", "tetra+blob+capsule+panel",
      "tetra+blob+panel", "tetra+capsule", "tetra+capsule+panel", "tetra+panel",
    ]);
  });

  test.each(fusionBoards())("equal shares of every bag, in four shared colors: $games", (setup) => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const state = boardModule(setup).create(setup, { pieces: seed, garbage: 0, other: 0 }) as { falling: { piece: { game: string; tiles: number[]; helper?: string } }; next: { game: string; tiles: number[]; helper?: string }[] };
      const size = 7 * setup.games.length;
      // The board only deals what it shows, so whole bags are what there is, besides fillers.
      const bag = [state.falling.piece, ...state.next].filter(({ helper }) => !helper);
      expect(bag).toHaveLength(size);
      for (const game of setup.games) expect(bag.filter((piece) => piece.game === game), game).toHaveLength(7);
      for (const piece of bag) if (piece.game !== "tetra") for (const tile of piece.tiles) seen.add("rgbyuvwx1234".indexOf(LETTERS[tile]!) % 4);
      for (const { tiles } of bag.filter(({ game }) => game === "panel")) expect(tiles).toHaveLength(3);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });

  test("capsules and panels can be held too", () => {
    const d = all([], "uv 123 O O").tap(Button.Hold);
    expect(d.view(0).hold?.piece).toMatchObject({ width: 2, height: 1 });
    d.drop().tap(Button.Hold);
    d.drop().tap(Button.Hold);
    expect(d.of("pieceHeld", 0)).toHaveLength(3);
  });
});

describe("capsules and panels as pieces", () => {
  test("a capsule turns as in Capsule: clockwise, left goes to the top", () => {
    const d = all([], "uv O O").tap(Button.RotateCw).drop();
    expect(d.rows).toEqual(["...u....", "...v...."]);
    const back = all([], "uv O O").tap(Button.RotateCcw).drop();
    expect(back.rows).toEqual(["...v....", "...u...."]);
    expect(all([], "uv O O").tap(Button.RotateCw, 2).drop().rows).toEqual(["...vu..."]);
  });

  test("its halves stay together on an edge, and the panels of a row fall one by one", () => {
    const d = all(["...g...."], "uv O O").drop();
    expect(d.rows).toEqual(["...uv...", "...g...."]);
    expect(all(["...g...."], "123 O O").drop().rows).toEqual(["...2....", "..1g3..."]);
  });

  test("turning moves the panels along the row", () => {
    expect(all([], "123 O O").tap(Button.RotateCw).drop().rows).toEqual(["..312..."]);
    expect(all([], "123 O O").tap(Button.RotateCcw).drop().rows).toEqual(["..231..."]);
    expect(all([], "123 O O").tap(Button.RotateCw, 3).drop().rows).toEqual(["..123..."]);
  });

  test("a half that lost its partner falls alone", () => {
    // Red clears with the three blobs, and green was held up by its partner.
    const d = games(["capsule", "panel"], ["rrr....."], "uv 123 123").drop();
    expect(d.rows).toEqual(["....v..."]);
    expect(formOf(d.view(0).cells[4]!)).toBe(Form.Single);
  });

  test("crushed halves and panels rain back in, a crushed capsule as two single halves", () => {
    const d = all([], "uv O O O").drop().drop();
    expect(d.rows).toEqual(["...uv...", "...OO...", "...OO..."]);
    expect([3, 4].map((x) => formOf(d.view(0).cells[2 * 8 + x]!))).toEqual([Form.Single, Form.Single]);
    expect(all(["..123..."]).drop().rows).toEqual(["...23...", "...OO...", "..1OO..."]);
  });

  test("a capsule that is half crushed leaves a single half behind", () => {
    // The capsule lies in columns 3 and 4, and the O comes down in 4 and 5.
    const d = all([], "uv O O O").tap(Button.Left).drop().drop();
    expect(d.rows).toEqual(["...v....", "...OO...", "..uOO..."]);
    expect(formOf(d.view(0).cells[2]!)).toBe(Form.Single);
  });
});

interface Dealt { game: GameMode; tiles: number[]; helper?: string; shapes?: { game: GameMode; tiles: number[] }[] }

/** The first pieces of a round, from boards whose player holds nothing and never loses: only the queue is read. */
function dealt(setup: FusionBoardSetup, seed: number, count: number): Dealt[] {
  const module = boardModule(setup);
  const state = module.create({ ...setup, start: { rows: [] } }, { pieces: seed, garbage: 0, other: 0 }) as unknown as {
    cells: number[]; falling: { piece: Dealt }; next: Dealt[];
  };
  const context = { left: null, handling: null, speed: 10, emit() {}, takeGarbage: () => [], garbageWaiting: () => false };
  const pieces: Dealt[] = [];
  let last: Dealt | null = null;
  for (let frame = 0; pieces.length < count; frame++) {
    if (state.falling.piece !== last) pieces.push((last = state.falling.piece));
    module.step(state, frame % 2 ? Button.HardDrop : 0, context);
    state.cells.fill(Tile.Empty);
  }
  return pieces;
}

describe("turning by 180° (GDD 4.3)", () => {
  const HALF = Button.Rotate180;
  const at = (d: FusionDriver) => d.view(0).falling.map(({ x, y, tile }) => `${x},${y} ${LETTERS[tile]}`).sort();

  test("a Tetra piece turns over with one press, and kicks as in Modern Tetra", () => {
    const d = all([], "T O O").tap(HALF);
    expect(d.of("pieceRotated", 0)).toHaveLength(1);
    expect(d.drop().rows).toEqual(["..TTT...", "...T...."]);
    // Lying on the floor, the T has no room below its middle, so it kicks one row up.
    const low = all([], "T O O").frames(33, Button.SoftDrop);
    expect(at(low)).toEqual(["2,0 T", "3,0 T", "3,1 T", "4,0 T"]);
    expect(at(low.tap(HALF))).toEqual(["2,1 T", "3,0 T", "3,1 T", "4,1 T"]);
  });

  test("a blob pair stuck in a gap flips with one press, as in Modern Blob", () => {
    const d = all(Array.from({ length: 12 }, () => "TTT.TTTT"), "rg O O").frames(24, Button.SoftDrop);
    const [pivot, satellite] = d.view(0).falling;
    expect([pivot!.x, satellite!.x, satellite!.y - pivot!.y], "upright in the gap").toEqual([3, 3, 1]);
    expect(pivot!.y).toBeLessThan(12);
    expect(d.tap(HALF).of("pieceRotated", 0)).toHaveLength(1);
    expect(d.drop().rows.at(-1)).toBe("TTTgTTTT");
  });

  test("a capsule's halves trade places where it is, as in Modern Capsule", () => {
    const lying = all([], "uv O O");
    const before = at(lying);
    expect(before).toEqual(["3,16 u", "4,16 v"]);
    expect(at(lying.tap(HALF))).toEqual(["3,16 v", "4,16 u"]);
    expect(lying.drop().rows).toEqual(["...vu..."]);
    expect([3, 4].map((x) => formOf(lying.view(0).cells[x]!))).toEqual([Form.Left, Form.Right]);
    // Upright in a gap too, where a quarter turn has no room.
    const upright = all(Array.from({ length: 12 }, () => "TTT.TTTT"), "uv O O").tap(Button.RotateCw).frames(24, Button.SoftDrop);
    expect(upright.view(0).falling.every(({ x, y }) => x === 3 && y < 12)).toBe(true);
    expect(upright.tap(HALF).drop().rows.slice(-2)).toEqual(["TTTvTTTT", "TTTuTTTT"]);
  });

  test("a row of panels moves along by two turns, and a filler of two trades places", () => {
    const turned = (piece: string) => all([], `${piece} O O`).tap(HALF).drop().rows;
    expect(turned("123")).toEqual(["..231..."]);
    expect(turned("+12")).toEqual(["...21..."]);
    expect(turned("+uv")).toEqual(["...vu..."]);
    expect(turned("+rg")).toEqual(["...r....", "...g...."]);
    expect(turned("+1")).toEqual(["...1...."]);
  });

  test("turns on one frame that add up to a full circle are no turn, and win no time on the ground", () => {
    const { RotateCw, RotateCcw } = Button;
    const FULL: [string, number][] = [["123", RotateCw | HALF], ["+12", RotateCw | HALF], ["+12", RotateCcw | HALF], ["+1", RotateCw], ["+T", HALF]];
    for (const [piece, buttons] of FULL) {
      const lockedAfter = (pressed: number) => {
        const d = all([], `${piece} O O`).frames(33, Button.SoftDrop);
        for (let i = 0; i < 40 && d.of("pieceLocked", 0).length === 0; i++) d.frames(1, i % 10 === 5 ? pressed : 0);
        expect(d.of("pieceRotated", 0), piece).toEqual([]);
        expect(d.of("pieceLocked", 0), piece).toHaveLength(1);
        return d.match.roundFrame;
      };
      expect(lockedAfter(buttons), piece).toBe(lockedAfter(0));
    }
    // Less than a circle still counts: one step back for the row of three.
    expect(at(all([], "123 O O").tap(RotateCcw | HALF))).toEqual(at(all([], "123 O O").tap(RotateCw)));
    for (const piece of ["T", "rg", "uv"]) expect(at(all([], `${piece} O O`).tap(RotateCw | HALF)), piece).toEqual(at(all([], `${piece} O O`).tap(RotateCcw)));
  });

  test("the button does nothing while it is meant for the Panel cursor, also with an empty meter", () => {
    const FREEZE = Button.FreezePiece;
    const d = all([], "T O O").frames(1, FREEZE).frames(1, FREEZE | HALF);
    expect(at(d)).toEqual(["2,16 T", "3,16 T", "3,17 T", "4,16 T"]);
    // Still held when the piece comes back: that is no new press.
    d.frames(1, HALF);
    expect(d.of("pieceRotated", 0)).toEqual([]);
    d.frames(180, FREEZE);
    expect(d.view(0).swapMeter!.left).toBe(0);
    d.frames(1, FREEZE | HALF).frames(1);
    expect(d.of("pieceRotated", 0)).toEqual([]);
    expect(d.tap(HALF).of("pieceRotated", 0)).toHaveLength(1);
  });

  test("without Panel, the freeze button doesn't hold it back", () => {
    const d = games(["tetra", "blob"], [], "T O O").frames(1, Button.FreezePiece).frames(1, Button.FreezePiece | HALF);
    expect(d.of("pieceRotated", 0)).toHaveLength(1);
  });

  test("an I upright in a one-wide gap turns over by kicking back into it", () => {
    const d = all(Array.from({ length: 12 }, () => "TTT.TTTT"), "I O O").tap(Button.RotateCw).tap(Button.Left).frames(30, Button.SoftDrop);
    const before = at(d);
    expect(before.every((cell) => cell.startsWith("3,")), "in the gap").toBe(true);
    d.tap(HALF);
    expect(d.of("pieceRotated", 0)).toHaveLength(2);
    expect(at(d).every((cell) => cell.startsWith("3,"))).toBe(true);
  });
});

describe("fillers (GDD 4.3)", () => {
  test.each(fusionBoards())("1 in 10 pieces over a long run, evenly from the chosen games and in both sizes: $games", (setup) => {
    const pieces = dealt(setup, 1, 20_000);
    const fillers = pieces.filter(({ helper }) => helper === "filler");
    // Four standard deviations are 0.85%.
    expect(Math.abs(fillers.length / pieces.length - 0.1)).toBeLessThan(0.0085);
    for (const game of setup.games) {
      for (const size of [1, 2]) {
        const share = fillers.filter((piece) => piece.game === game && piece.tiles.length === size).length / fillers.length;
        expect(Math.abs(share * setup.games.length * 2 - 1), `${game}, ${size}`).toBeLessThan(0.3);
      }
    }
    // Without them, what is left is whole bags.
    const bags = pieces.filter(({ helper }) => !helper);
    const size = 7 * setup.games.length;
    for (let start = 0; start + size <= bags.length; start += size) {
      const bag = bags.slice(start, start + size);
      for (const game of setup.games) expect(bag.filter((piece) => piece.game === game)).toHaveLength(7);
    }
  });

  test("everyone with the same games is dealt the same ones", () => {
    const setup = fusionBoards().at(-1)!;
    const views = createMatch({ matchType: "fusion", seats: [{ board: setup }, { board: setup }] }, 5).views();
    expect(views[0]!.next).toEqual(views[1]!.next);
  });

  test("each game's blocks land where they are dropped", () => {
    const land = (piece: string) => all([], `${piece} O O`).drop().rows;
    expect(["+I", "+r", "+u", "+1"].map(land)).toEqual([["...I...."], ["...r...."], ["...u...."], ["...1...."]]);
    expect(["+II", "+uv", "+12"].map(land)).toEqual([["...II..."], ["...uv..."], ["...12..."]]);
    expect(land("+rg")).toEqual(["...g....", "...r...."]);
  });

  test("they move and turn", () => {
    const turned = (piece: string, button: number = Button.RotateCw) => all([], `${piece} O O`).tap(button).tap(Button.Left, 3).drop().rows;
    expect(turned("+II")).toEqual(["I.......", "I......."]);
    expect(turned("+uv")).toEqual(["u.......", "v......."]);
    expect(turned("+rg")).toEqual(["rg......"]);
    expect(turned("+12")).toEqual(["21......"]);
    expect(turned("+12", Button.RotateCcw)).toEqual(["21......"]);
    for (const [piece, row] of [["+I", "I"], ["+r", "r"], ["+u", "u"], ["+1", "1"]]) expect(turned(piece!), piece).toEqual([`${row}.......`]);
  });

  test("against the wall and in a gap they turn like the pieces of their game", () => {
    const upright = all(["......II"], "+II O O").tap(Button.RotateCw).tap(Button.Right, 4);
    expect(upright.tap(Button.RotateCw).drop().rows).toEqual(["......II", "......II"]);
  });

  test("they fall and lock like any other piece", () => {
    const d = all([], "+I O O");
    d.frames(30);
    expect(d.view(0).falling.map(({ y }) => y)).toEqual([15]);
    d.frames(30, Button.SoftDrop).frames(31);
    expect(d.of("pieceLocked", 0)).toHaveLength(1);
  });

  test("Tetra blocks sink, in ones and twos, and what they crush rains back in", () => {
    expect(all(["...r....", "...g...."], "+I O O").drop().rows).toEqual(["...r....", "...g....", "...I...."]);
    expect(all(["...rb...", "...gT..."], "+II O O").drop().rows).toEqual(["...rb...", "...II...", "...gT..."]);
    expect(all(["...r....", "...#...."], "+II O O").tap(Button.RotateCw).drop().rows).toEqual(["...r....", "...I....", "...I...."]);
  });

  test("other fillers stay on top, are crushed, and come back in", () => {
    expect(all(["...g...."], "+r O O").drop().rows).toEqual(["...r....", "...g...."]);
    for (const [filler, tile] of [["+r", "r"], ["+u", "u"], ["+1", "1"]]) {
      expect(all([], `${filler} O O O`).drop().drop().rows, filler).toEqual([`...${tile}....`, "...OO...", "...OO..."]);
    }
    expect(all([], "+uv O O O").drop().drop().rows).toEqual(["...uv...", "...OO...", "...OO..."]);
  });

  test("Tetra blocks fill a line", () => {
    expect(all(["III.IIII"], "+I O O").drop().rows).toEqual([]);
    expect(all(["III..III"], "+II O O").drop().of("fusionCleared", 0)).toMatchObject([{ games: ["tetra"], lines: 1, tiles: 8 }]);
    expect(all(["III.IIII"], "+r O O").drop().rows).toEqual(["IIIrIIII"]);
  });

  test("each color matches by its game's rule", () => {
    const cleared = (row: string, piece: string) => all([row], `${piece} O O`).drop().of("fusionCleared", 0).map(({ games }) => games);
    expect(cleared("uuu.....", "+r")).toEqual([["blob", "capsule"]]);
    expect(cleared("rrr.....", "+u")).toEqual([["blob", "capsule"]]);
    expect(cleared(".rr.....", "+1")).toEqual([["panel"]]);
    expect(cleared(".rr.....", "+u")).toEqual([]);
    expect(cleared(".rr.....", "+r")).toEqual([]);
  });

  test("they show as fillers in play, in the next pieces and in hold", () => {
    const d = all([], "+II T +r +12 O O");
    const helpers = () => [d.view(0).fallingHelper, ...d.view(0).next.slice(0, 3).map(({ helper }) => helper)];
    expect(helpers()).toEqual(["filler", undefined, "filler", "filler"]);
    expect(d.view(0).next[1]).toMatchObject({ width: 1, height: 1 });
    d.tap(Button.Hold);
    expect(d.view(0).hold?.piece).toMatchObject({ width: 2, height: 1, helper: "filler" });
    expect(helpers()).toEqual([undefined, "filler", "filler", undefined]);
    d.drop().tap(Button.Hold);
    expect(d.view(0).falling.map(({ tile }) => LETTERS[tile])).toEqual(["I", "I"]);
    expect(d.view(0).fallingHelper).toBe("filler");
  });
});

describe("shifters (GDD 4.3)", () => {
  const letters = (cells: readonly { tile: number }[]) => cells.map(({ tile }) => LETTERS[tile]).join("");
  const falling = (d: FusionDriver) => letters(d.view(0).falling);
  const shift = (d: FusionDriver, times = 1) => d.tap(Button.ChangeShifter, times);

  test.each(fusionBoards())("1 in 10 pieces over a long run, with one shape of each chosen game in order: $games", (setup) => {
    const pieces = dealt(setup, 2, 20_000);
    const shifters = pieces.filter(({ helper }) => helper === "shifter");
    // Four standard deviations are 0.85%.
    expect(Math.abs(shifters.length / pieces.length - 0.1)).toBeLessThan(0.0085);
    const looks = new Map(setup.games.map((game) => [game, new Set<string>()]));
    for (const { game, tiles, shapes } of shifters) {
      expect(shapes!.map((shape) => shape.game)).toEqual(setup.games);
      expect(shapes!.find((shape) => shape.game === game)!.tiles).toEqual(tiles);
      for (const shape of shapes!) looks.get(shape.game)!.add(shape.tiles.join());
    }
    // 7 tetrominoes, and every pick of colors for the others.
    const all = { tetra: 7, blob: 16, capsule: 16, panel: 64 };
    for (const game of setup.games) {
      expect(looks.get(game)!.size, game).toBe(all[game]);
      // Someone who never changes one still gets equal shares.
      const share = shifters.filter((piece) => piece.game === game).length / shifters.length;
      expect(Math.abs(share * setup.games.length - 1), game).toBeLessThan(0.2);
    }
    // Without the helpers, what is left is whole bags.
    const bags = pieces.filter(({ helper }) => !helper);
    const size = 7 * setup.games.length;
    for (let start = 0; start + size <= bags.length; start += size) {
      const bag = bags.slice(start, start + size);
      for (const game of setup.games) expect(bag.filter((piece) => piece.game === game)).toHaveLength(7);
    }
  });

  test("the button goes through the shapes in order, each with its own colors, and starts over", () => {
    const d = all([], "*T/rg/uv/123 O O");
    const seen = [falling(d)];
    for (let i = 0; i < 8; i++) seen.push(falling(shift(d)));
    expect(seen).toEqual(["TTTT", "rg", "uv", "123", "TTTT", "rg", "uv", "123", "TTTT"]);
  });

  test("other pieces don't change", () => {
    for (const piece of ["T", "rg", "uv", "123", "+I", "+uv"]) {
      const d = all([], `${piece} O O`);
      const before = d.view(0).falling;
      expect(shift(d).view(0).falling, piece).toEqual(before);
    }
  });

  test("each shape comes in as dealt, at the height of the last one and as far to the side", () => {
    const d = all([], "*T/rg/uv/123 O O").tap(Button.RotateCw).tap(Button.Left).frames(20, Button.SoftDrop);
    const low = () => Math.min(...d.view(0).falling.map(({ y }) => y));
    const before = low();
    expect(shift(d).view(0).falling.map(({ x, y }) => [x, y])).toEqual([[2, before], [2, before + 1]]);
    expect(shift(d).view(0).falling.map(({ x, y }) => [x, y])).toEqual([[2, before], [3, before]]);
    expect(shift(d).view(0).falling.map(({ x, y }) => [x, y])).toEqual([[1, before], [2, before], [3, before]]);
  });

  test("a wider shape moves in from the wall", () => {
    const left = shift(all([], "*rg/123 O O").tap(Button.Left, 8));
    expect(left.view(0).falling.map(({ x }) => x)).toEqual([0, 1, 2]);
    const right = shift(all([], "*rg/I O O").tap(Button.Right, 8));
    expect(right.view(0).falling.map(({ x }) => x)).toEqual([4, 5, 6, 7]);
  });

  test("a change without room does nothing", () => {
    // A shaft of one column, with the blobs down in it.
    const d = all(Array.from({ length: 12 }, () => "TTT.TTTT"), "*rg/123/uv O O").frames(40, Button.SoftDrop);
    const before = d.view(0).falling;
    expect(before.map(({ x, y }) => [x, y < 11])).toEqual([[3, true], [3, true]]);
    shift(d, 3);
    expect(d.view(0).falling.map(({ x, tile }) => [x, tile])).toEqual(before.map(({ x, tile }) => [x, tile]));
    expect(d.of("pieceShifted", 0)).toEqual([]);
  });

  test("while swapping, the frozen piece doesn't change", () => {
    const d = all([], "*T/rg O O").frames(1, Button.FreezePiece).frames(1, Button.FreezePiece | Button.ChangeShifter);
    expect(falling(d)).toBe("TTTT");
  });

  test("once locked, it is an ordinary piece of the game it shows", () => {
    // Tetra sinks and crushes, the others stay on top.
    expect(all(["...rg..."], "*O/uv O O").drop().rows).toEqual(["...rg...", "...OO...", "...OO..."]);
    expect(shift(all(["...rg..."], "*O/uv O O")).drop().rows).toEqual(["...uv...", "...rg..."]);
    // Full lines, and each color rule, with the attack of an ordinary piece.
    for (const [row, shifter, presses, plain] of [
      ["III..III", "*uv/O", 1, "O"],
      ["rrr.....", "*O/rg", 1, "rg"],
      ["uuu.....", "*O/rg/uv", 2, "uv"],
      ["11......", "*O/rg/123/uv", 2, "123"],
    ] as const) {
      const d = shift(all([row], `${shifter} O O`), presses).drop();
      const same = all([row], `${plain} O O`).drop();
      expect(d.of("fusionCleared", 0), shifter).toHaveLength(1);
      expect(d.of("fusionCleared", 0), shifter).toEqual(same.of("fusionCleared", 0));
      expect(d.of("attack", 0), shifter).toEqual(same.of("attack", 0));
      expect(d.rows, shifter).toEqual(same.rows);
    }
  });

  test("changing on the ground buys time like a turn, but not forever", () => {
    const d = all([], "*O/rg O O").frames(36, Button.SoftDrop);
    for (let i = 0; i < 4; i++) d.frames(20).tap(Button.ChangeShifter);
    expect(d.of("pieceLocked", 0)).toEqual([]);
    for (let i = 0; i < 30; i++) d.frames(20).tap(Button.ChangeShifter);
    expect(d.of("pieceLocked", 0).length).toBeGreaterThan(0);
  });

  test("it shows as a shifter with what it can become next, in play, in the next pieces and in hold", () => {
    const d = all([], "*T/rg/uv O *123/rg O");
    const becomes = () => d.view(0).fallingBecomes?.map(({ cells }) => letters(cells));
    expect(d.view(0).fallingHelper).toBe("shifter");
    expect(becomes()).toEqual(["rg", "uv"]);
    shift(d);
    expect(becomes()).toEqual(["uv", "TTTT"]);
    expect(d.view(0).next[0]!.becomes).toBeUndefined();
    expect(d.view(0).next[1]).toMatchObject({ helper: "shifter", width: 3, becomes: [{ width: 1, height: 2 }] });
    d.tap(Button.Hold);
    expect(d.view(0).hold!.piece).toMatchObject({ helper: "shifter", width: 1, height: 2 });
    expect(d.view(0).hold!.piece!.becomes!.map(({ cells }) => letters(cells))).toEqual(["uv", "TTTT"]);
    expect(d.view(0).fallingHelper).toBeUndefined();
    expect(becomes()).toBeUndefined();
    d.drop().tap(Button.Hold);
    expect([falling(d), becomes()]).toEqual(["rg", ["uv", "TTTT"]]);
  });
});

describe("clear rules of Capsule and Panel (GDD 4.3)", () => {
  const clears = (d: FusionDriver) => d.of("fusionCleared", 0).map((event) => [event.games, event.tiles]);

  test("the GDD's example: one panel and two blobs in a row clear, three blobs don't", () => {
    expect(clears(games(["blob", "panel"], ["rr......"], "142 O O").drop())).toEqual([[["panel"], 3]]);
    expect(clears(games(["blob", "panel"], ["rrr....."], "gb 123 123").tap(Button.Right).drop())).toEqual([]);
  });

  test("three with a panel clear upright too, but not around a corner", () => {
    expect(clears(games(["blob", "panel"], ["..r.....", "..r....."], "142 O O").drop())).toEqual([[["panel"], 3]]);
    expect(clears(games(["blob", "panel"], ["..r.....", ".rg....."], "142 O O").drop())).toEqual([]);
  });

  test("four in a line need a piece of Capsule", () => {
    expect(clears(games(["capsule", "panel"], [], "uu 123 123").drop())).toEqual([]);
    expect(clears(games(["tetra", "capsule"], ["11......"], "uu O O").tap(Button.Left).drop())).toEqual([[["capsule"], 4]]);
    expect(clears(games(["tetra", "capsule"], ["rrr....."], "uv O O").drop())).toEqual([[["capsule"], 4]]);
  });

  test("a rule doesn't count when its game isn't chosen", () => {
    expect(clears(games(["tetra", "capsule"], ["11......"], "uv O O").tap(Button.Left).drop())).toEqual([]);
    expect(clears(games(["tetra", "blob"], ["11......"], "rg O O").tap(Button.RotateCw).tap(Button.Left).drop())).toEqual([]);
  });

  test("other games' pieces join a group of four with a blob", () => {
    expect(clears(games(["tetra", "blob"], ["1.......", "uR......"], "rg O O").tap(Button.RotateCw).tap(Button.Left, 2).drop())).toEqual([[["blob"], 4]]);
  });

  test("no loose piece or virus counts towards a full line", () => {
    for (const tile of "1uR") expect(clears(all([`II${tile}..III`]).drop()), tile).toEqual([]);
  });
});

describe("viruses and raising (GDD 4.3)", () => {
  const start = (list: GameMode[], seed = 1) => createMatch({ matchType: "fusion", seats: [{ board: { gameMode: "fusion", games: list } }] }, seed);

  test("4 on a starting board with Capsule, one of each color, and none without", () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(print(start(["tetra", "capsule"], seed).view(0)).join("").replaceAll(".", "").split("").sort().join("")).toBe("BGRY");
    }
    expect(print(start(["tetra", "blob", "panel"]).view(0))).toEqual([]);
  });

  test("they don't fall, and Tetra pieces land on them instead of sinking through", () => {
    expect(all(["...R....", "........", "........"]).drop().rows).toEqual(["...OO...", "...OO...", "...R....", "........", "........"]);
  });

  test("a Tetra piece sinks through loose pieces down to a virus", () => {
    expect(all(["...gb...", "...1R..."]).drop().rows).toEqual(["...gb...", "...OO...", "...OO...", "...1R..."]);
  });

  test("a line above or below leaves them where they are", () => {
    const d = all(["R.......", "III..III"]).drop();
    expect(d.of("fusionCleared", 0)).toMatchObject([{ lines: 1, viruses: 0 }]);
    expect(d.rows).toEqual(["R.......", "...OO..."]);
  });

  test("a color match of any game removes them", () => {
    for (const [list, rows, piece] of [
      [["blob", "capsule"], ["Rrr....."], "rg"],
      [["blob", "capsule"], ["Rrr....."], "uv"],
      [["capsule", "panel"], ["Rr......"], "142"],
    ] as const) {
      const d = games([...list], [...rows], `${piece} ${list[1] === "panel" ? "123 123" : "gb gb"}`);
      if (piece === "rg") d.tap(Button.RotateCw);
      d.drop();
      expect(d.of("fusionCleared", 0), piece).toMatchObject([{ viruses: 1 }]);
      expect(viruses(d), piece).toBe(0);
    }
  });

  test("the raise button lifts everything over a row of 3 or 4 viruses, once a second", () => {
    const d = all(["T.......", "Tg......"]);
    const low = () => Math.min(...d.view(0).falling.map(({ y }) => y));
    d.frames(65);
    const before = low();
    d.frames(1, Button.Raise).frames(1);
    expect(low()).toBe(before + 1);
    expect(d.rows.slice(0, 2)).toEqual(["T.......", "Tg......"]);
    expect([3, 4]).toContain(viruses(d));
    d.tap(Button.Raise);
    expect(d.of("virusesRaised", 0), "within a second").toHaveLength(1);
    d.frames(60);
    expect(d.of("virusesRaised", 0), "the press is remembered").toHaveLength(2);
  });

  test("a raise never brings a ready-made match", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const d = new FusionDriver(["11223344", "11223344"], "O O O O", seed, ALL).frames(1, Button.Raise).frames(1);
      expect(d.of("virusesRaised", 0)).toHaveLength(1);
      expect(d.view(0).clearing).toEqual([]);
      const cells = d.view(0).cells;
      const color = (x: number, y: number) => "rgbyuvwx1234RGBY".indexOf(LETTERS[cells[y * 8 + x]!] ?? "?") % 4;
      for (let x = 0; x < 8; x++) expect(cells[x] !== Tile.Empty && color(x, 0) === color(x, 1), `seed ${seed}`).toBe(false);
    }
  });

  test("without Capsule the button does nothing", () => {
    const d = games(["tetra", "blob", "panel"], ["T......."]).frames(120, Button.Raise);
    expect(d.rows).toEqual(["T......."]);
    expect(d.of("virusesRaised", 0)).toEqual([]);
  });

  test("raising past the top loses", () => {
    const d = all(Array.from({ length: 17 }, () => "T.......")).frames(1, Button.Raise).frames(70).frames(1, Button.Raise).frames(1);
    expect(d.of("toppedOut", 0)).toHaveLength(1);
  });

  test("the stack never rises by itself, also without viruses", () => {
    const d = all(["T......."]);
    for (let i = 0; i < 2; i++) d.frames(700);
    expect(d.of("virusesRaised", 0)).toEqual([]);
    expect(viruses(d)).toBe(0);
  });
});

describe("swapping (GDD 4.3)", () => {
  const FREEZE = Button.FreezePiece;
  /** Moves the cursor to a cell with the piece frozen all the time. */
  const aim = (d: FusionDriver, x: number, y: number) => {
    d.frames(1, FREEZE);
    for (let i = 0; i < 40; i++) {
      const { cursor } = d.view(0);
      if (cursor!.x === x && cursor!.y === y) return d;
      d.frames(1, FREEZE | (cursor!.x < x ? Button.Right : cursor!.x > x ? Button.Left : cursor!.y < y ? Button.Up : Button.SoftDrop)).frames(1, FREEZE);
    }
    throw new Error("The cursor never got there");
  };
  const swap = (d: FusionDriver) => d.frames(1, FREEZE | Button.Swap | Button.RotateCw).frames(1, FREEZE);

  test("holding the button freezes the piece and shows a cursor", () => {
    const d = all(["rg......"], "T O O");
    const falling = JSON.stringify(d.view(0).falling);
    expect(d.view(0).cursor).toBeUndefined();
    d.frames(100, FREEZE);
    expect(JSON.stringify(d.view(0).falling)).toBe(falling);
    expect(d.view(0).cursor).toMatchObject({ width: 2 });
    d.frames(1, FREEZE | Button.HardDrop).frames(1, FREEZE | Button.RotateCw).frames(1, FREEZE | Button.Left);
    expect(JSON.stringify(d.view(0).falling), "its buttons are the cursor's now").toBe(falling);
    d.frames(31);
    expect(d.view(0).cursor).toBeUndefined();
    expect(JSON.stringify(d.view(0).falling)).not.toBe(falling);
  });

  test("swaps any loose pieces, also with an empty cell", () => {
    const d = all(["12......", "rguT...."]);
    swap(aim(d, 0, 0));
    expect(d.rows).toEqual(["12......", "gruT...."]);
    swap(aim(d, 1, 1));
    expect(d.rows, "stays up on the half").toEqual(["1.2.....", "gruT...."]);
    swap(aim(d, 1, 0));
    expect(d.rows).toEqual(["1.2.....", "gurT...."]);
    expect(d.of("panelsSwapped", 0)).toHaveLength(3);
  });

  test("a piece swapped over an edge falls", () => {
    expect(swap(aim(all(["r.......", "g......."]), 0, 1)).rows).toEqual(["gr......"]);
  });

  test("Tetra blocks, viruses and garbage can't be swapped", () => {
    for (const tile of "TR#") {
      const d = swap(aim(all([`r${tile}......`]), 0, 0));
      expect(d.rows).toEqual([`r${tile}......`]);
      expect(d.of("panelsSwapped", 0)).toEqual([]);
    }
  });

  test("swapping one half of a capsule splits it, and both halves trade colors", () => {
    const d = all([], "uv O O").drop();
    swap(aim(d, 3, 0));
    expect(d.rows).toEqual(["...vu..."]);
    expect([3, 4].map((x) => formOf(d.view(0).cells[x]!))).toEqual([Form.Left, Form.Right]);
    swap(aim(d, 4, 0));
    expect(d.rows).toEqual(["...v.u.."]);
    expect([3, 5].map((x) => formOf(d.view(0).cells[x]!))).toEqual([Form.Single, Form.Single]);
  });

  test("a match made by swapping clears, sends its attack, and then the same piece goes on", () => {
    // The panel goes over the edge and lands beside three red blobs: a combo of 4.
    const d = all([".1......", "gb.rrr.."], "T O O");
    const falling = JSON.stringify(d.view(0).falling);
    swap(aim(d, 1, 1));
    expect(d.view(0).clearing).toHaveLength(4);
    d.frames(60);
    expect(d.rows).toEqual(["gb......"]);
    // The blobs with the panel are a group of four as well, which is 40 points and no unit yet.
    expect(d.of("fusionCleared", 0)).toMatchObject([{ chain: 1, games: ["blob", "panel"], tiles: 4 }]);
    expect(d.units).toEqual([3]);
    expect(d.of("pieceLocked", 0)).toEqual([]);
    expect(d.view(0).falling[0]!.tile).toBe(JSON.parse(falling)[0].tile);
  });

  test("the meter lasts 3 seconds, then the piece falls again", () => {
    const d = all().frames(179, FREEZE);
    expect(d.view(0).swapMeter).toEqual({ left: 1, full: 180 });
    expect(d.view(0).cursor).toBeDefined();
    d.frames(1, FREEZE).frames(1, FREEZE);
    expect(d.view(0).swapMeter!.left).toBe(0);
    expect(d.view(0).cursor).toBeUndefined();
    const low = () => Math.min(...d.view(0).falling.map(({ y }) => y));
    const from = low();
    d.frames(30, FREEZE);
    expect(low()).toBe(from - 1);
  });

  test("every clear gives some of the meter back, and it never overfills", () => {
    const d = all(["III..III", "III..III"]).frames(100, FREEZE);
    expect(d.view(0).swapMeter!.left).toBe(80);
    d.frames(1).drop();
    expect(d.view(0).swapMeter!.left).toBe(125);
    const full = all(["III..III", "III..III"]).drop();
    expect(full.view(0).swapMeter!.left).toBe(180);
  });

  test("without Panel there is no meter and nothing freezes", () => {
    const d = games(["tetra", "blob", "capsule"]).frames(31, FREEZE);
    expect(d.view(0).swapMeter).toBeUndefined();
    expect(d.view(0).cursor).toBeUndefined();
    expect(Math.min(...d.view(0).falling.map(({ y }) => y))).toBe(15);
  });
});

describe("attacks of Capsule and Panel (GDD 2.3, 2.4 and 4.3)", () => {
  test("each virus sends 2 units, and the last one 12 more", () => {
    expect(all(["Rrr.....", "TTTT...Y"], "uv O O").drop().units).toEqual([2]);
    expect(all(["Rrr....."], "uv O O").drop().units).toEqual([14]);
  });

  test("two lines at once send 4 units", () => {
    expect(games(["tetra", "capsule"], ["rrr..bbb"], "uw O O").drop().units).toEqual([4]);
    expect(games(["tetra", "capsule"], ["rrr....."], "uw O O").drop().units, "one sends nothing").toEqual([]);
  });

  test("a combo of 4 panels sends 3 units and three none", () => {
    expect(games(["tetra", "panel"], ["11......"], "142 O O").drop().units).toEqual([]);
    expect(games(["tetra", "panel"], ["11.1...."], "142 O O").drop().units).toEqual([3]);
  });

  test("a later link of the shared chain adds 6 units for both", () => {
    // The line lets the upper pieces down onto their friends.
    const panel = games(["tetra", "panel"], ["1.......", "III..III", ".11OO..."]).drop();
    expect(panel.of("fusionCleared", 0).map(({ chain, games: rules }) => [chain, rules])).toEqual([[1, ["tetra"]], [2, ["panel"]]]);
    expect(panel.units).toEqual([6]);
    const capsule = games(["tetra", "capsule"], ["u.......", "III..III", ".rrRO..."]).drop();
    expect(capsule.of("fusionCleared", 0).map(({ chain, games: rules }) => [chain, rules])).toEqual([[1, ["tetra"]], [2, ["capsule"]]]);
    expect(capsule.units, "virus 2, emptied 12, link 6").toEqual([20]);
  });
});

describe("match setup", () => {
  const lobby = changeSetup(createLobby(), { matchType: "fusion" });

  test("Fusion is a match type of its own, with either selection and no rule preset", () => {
    expect(matchSetupOf(lobby)).toMatchObject({ matchType: "fusion", seats: Array(2).fill({ board: { gameMode: "fusion", games: ["tetra", "blob"] } }) });
    expect(JSON.stringify(matchSetupOf(lobby).seats)).not.toContain("rulePreset");
    const shared = changeSetup(lobby, { selection: "shared" });
    expect(() => chooseBoard(shared, 1, fusionBoards()[0]!)).toThrow();
    expect(chooseBoard(lobby, 1, fusionBoards()[0]!).setup).toEqual(lobby.setup);
    expect(() => chooseBoard(lobby, 0, { gameMode: "blob", rulePreset: "modern" })).toThrow();
  });

  test("the choices for Versus are kept, and a saved setup comes back", () => {
    const versus = chooseBoard(createLobby(), 1, { gameMode: "blob", rulePreset: "classic" });
    const there = changeSetup(versus, { matchType: "fusion" });
    expect(changeSetup(there, { matchType: "versus" }).setup).toEqual(versus.setup);
    expect(readLobbySetup(JSON.parse(JSON.stringify(there.setup)))).toEqual(there.setup);
    expect(readLobbySetup({ matchType: "fusion", fusionBoards: [{ games: ["tetra"] }, null] }).seats.map((seat) => seat.choices.fusion)).toEqual(fusionBoards().slice(0, 1).concat(fusionBoards().slice(0, 1)));
  });

  test("a CPU keeps its seat and level when the match type changes (GDD 5.6)", () => {
    const changed = changeSetup(setCpu(createLobby(), 1, 4), { matchType: "fusion" });
    expect(cpuLevels(changed.setup)).toEqual([null, 4]);
    expect(changed.seats[1]).toMatchObject({ player: { kind: "cpu", level: 4 }, ready: true });
    expect(readLobbySetup(JSON.parse(JSON.stringify(changed.setup)))).toEqual(changed.setup);
  });

  test("a combination that isn't built is refused", () => {
    for (const games of [["tetra"], ["blob", "tetra"], ["tetra", "tetra"]] as const) {
      expect(() => createMatch({ matchType: "fusion", seats: [{ board: { gameMode: "fusion", games: [...games] } }] }, 1)).toThrow(/Not built/);
    }
  });
});
