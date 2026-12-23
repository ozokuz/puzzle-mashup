import { describe, expect, test } from "vitest";
import { boardModule, fusionBoards, type FusionBoardSetup } from "../../src/core/board";
import type { BoardView, PiecePreview } from "../../src/core/boardView";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { changeSetup, chooseBoard, createLobby, matchSetupOf, readLobbySetup, setCpu } from "../../src/core/room/lobby";
import { Tile } from "../../src/core/tiles";
import { testDeterminism } from "../support/determinism";
import { Button } from "../support/drive";
import { VersusDriver } from "../support/versus";

/** Tetra letters, then "rgby" blobs and "#" garbage. */
const LETTERS: Record<number, string> = {
  [Tile.Empty]: ".", [Tile.TetraI]: "I", [Tile.TetraJ]: "J", [Tile.TetraL]: "L", [Tile.TetraO]: "O", [Tile.TetraS]: "S", [Tile.TetraT]: "T",
  [Tile.TetraZ]: "Z", [Tile.BlobRed]: "r", [Tile.BlobGreen]: "g", [Tile.BlobBlue]: "b", [Tile.BlobYellow]: "y", [Tile.BlobGarbage]: "#",
};

const fusion = (rows: string[] = [], pieces = ""): FusionBoardSetup => ({ gameMode: "fusion", games: ["tetra", "blob"], start: { rows, pieces } });

function print(view: BoardView): string[] {
  const rows = Array.from({ length: view.height }, (_, y) => Array.from(view.cells.slice(y * view.width, (y + 1) * view.width), (t) => LETTERS[t] ?? "?").join(""));
  while (rows.at(-1) === "........") rows.pop();
  return rows.reverse();
}

/** Plays seat 0. The other seat does nothing. */
class FusionDriver extends VersusDriver {
  constructor(rows: string[] = [], pieces = "O O O O O O O", seed = 1) {
    super(fusion(rows, pieces), fusion(), {}, seed);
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
      const state = module.create(setup, { pieces: seed, garbage: 0, other: 0 }) as { falling: { piece: { game: string; tiles: number[] } }; next: { game: string; tiles: number[] }[] };
      const bag = [state.falling.piece, ...state.next].slice(0, 14);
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

  test("the chain ends after half a second in play without a clear", () => {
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

  test("waits after a clear, and while the chain is active", () => {
    const d = new FusionDriver(["III..III", "III..III"]).give(0, 30);
    d.drop();
    expect(d.of("garbageLanded", 0)).toEqual([]);
    d.drop();
    expect(d.of("garbageLanded", 0), "no clear, but the chain is still on").toEqual([]);
    d.frames(31).drop();
    expect(d.of("garbageLanded", 0)).toMatchObject([{ units: 16 }]);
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
    expect(readLobbySetup({ matchType: "fusion", fusionBoards: [{ games: ["tetra"] }, null] }).fusionBoards).toEqual(fusionBoards().slice(0, 1).concat(fusionBoards().slice(0, 1)));
  });

  test("until Fusion has CPUs, a person takes over a CPU's seat", () => {
    const changed = changeSetup(setCpu(createLobby(), 1, 3), { matchType: "fusion" });
    expect(changed.setup.cpus).toEqual([null, null]);
    expect(changed.seats[1]).toMatchObject({ player: { kind: "local" }, ready: false });
  });

  test("a combination that isn't built is refused", () => {
    for (const games of [["tetra"], ["blob", "tetra"], ["tetra", "tetra"]] as const) {
      expect(() => createMatch({ matchType: "fusion", seats: [{ board: { gameMode: "fusion", games: [...games] } }] }, 1)).toThrow(/Not built/);
    }
  });
});

testDeterminism(
  fusionBoards().map((board): [string, MatchSetup] => [board.games.join(" + "), { matchType: "fusion", seats: [{ board }, { board }] }]),
);
