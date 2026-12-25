// Issue #88: how a player's own handling moves and drops pieces, frame by frame.
import { describe, expect, test } from "vitest";
import type { BoardSetup } from "../../src/core/board";
import { DEFAULT_HANDLING, isHandling, type Handling } from "../../src/core/handling";
import { createMatch, type Match } from "../../src/core/match";
import { testDeterminism } from "../support/determinism";
import { Button, SoloDriver } from "../support/drive";
import { game, swapSetup } from "../support/swap";

const { Left, Right, SoftDrop, HardDrop, RotateCw } = Button;

/** One seat with this handling. What isn't given is the default. */
class Handled extends SoloDriver {
  override readonly match: Match;

  constructor(board: BoardSetup, handling: Partial<Handling> = {}) {
    super();
    this.match = createMatch({ matchType: "versus", seats: [{ board, handling: { ...DEFAULT_HANDLING, ...handling } }] }, 1);
  }

  /** The piece's leftmost column after each of the next frames. */
  columns(count: number, buttons: number): number[] {
    return Array.from({ length: count }, () => this.frames(1, buttons).fallingColumns[0]!);
  }

  /** The piece's lowest row after each of the next frames. */
  rows(count: number, buttons: number): number[] {
    return Array.from({ length: count }, () => this.frames(1, buttons).lowestFallingRow);
  }
}

const tetra = (rows: string[] = [], pieces = "OOOO"): BoardSetup => ({ gameMode: "tetra", rulePreset: "modern", start: { rows, pieces } });

describe("holding a direction", () => {
  // An O appears in column 4 and has four columns to its right.
  test("DAS and ARR count in tenths of a frame", () => {
    // The press moves at once. Then moves are due at 2.5, 4.0 and 5.5 frames.
    expect(new Handled(tetra(), { das: 25, arr: 15 }).columns(7, Right)).toEqual([5, 5, 5, 6, 7, 7, 8]);
  });

  test("an ARR below one frame moves several cells per frame", () => {
    // Moves are due at 3.0, 3.5 and 4.0 frames.
    expect(new Handled(tetra(), { das: 30, arr: 5 }).columns(5, Right)).toEqual([5, 5, 5, 6, 8]);
  });

  test("an ARR of 0 goes to the wall, or up to what is in the way, once the DAS is over", () => {
    expect(new Handled(tetra(), { das: 40, arr: 0 }).columns(6, Right)).toEqual([5, 5, 5, 5, 8, 8]);
    expect(new Handled(tetra(), { das: 40, arr: 0 }).columns(6, Left)).toEqual([3, 3, 3, 3, 0, 0]);
    const walled = Array<string>(22).fill(".#........");
    expect(new Handled(tetra(walled), { das: 10, arr: 0 }).columns(2, Left)).toEqual([3, 2]);
  });

  test("the defaults move a piece as Modern's own times do", () => {
    const own = new SoloDriver({ rows: [], pieces: "OOOO" }, 1, "modern");
    const handled = new Handled(tetra());
    for (let i = 0; i < 30; i++) expect(handled.columns(1, Left)[0]).toBe(own.frames(1, Left).fallingColumns[0]);
    expect(DEFAULT_HANDLING).toEqual({ arr: 20, das: 100, dcd: 0, sdf: 20, guardHardDrop: true, cancelDas: false, preferSoftDrop: true });
  });
});

describe("changing direction", () => {
  const change = (cancelDas: boolean, arr = 10) => {
    const d = new Handled(tetra(), { das: 50, arr, cancelDas });
    d.frames(8, Left);
    expect(d.fallingColumns[0]).toBe(0);
    return d;
  };

  test("keeps the DAS, unless it is cancelled", () => {
    expect(change(false).columns(4, Left | Right)).toEqual([1, 2, 3, 4]);
    expect(change(true).columns(7, Left | Right)).toEqual([1, 1, 1, 1, 1, 2, 3]);
    expect(change(false, 0).columns(1, Right), "with an ARR of 0 it goes straight to the other wall").toEqual([8]);
    expect(change(true, 0).columns(2, Right)).toEqual([1, 1]);
  });

  test("a DAS that isn't over goes on from where it was", () => {
    const d = new Handled(tetra(), { das: 50, arr: 10 });
    d.frames(3, Left);
    expect(d.columns(4, Right)).toEqual([4, 4, 5, 6]);
  });

  test("letting go of both ends the DAS in any case", () => {
    expect(change(false).frames(1).columns(6, Right)).toEqual([1, 1, 1, 1, 1, 2]);
  });
});

describe("DAS cut delay", () => {
  test("turning a piece holds its automatic moves back", () => {
    const d = new Handled(tetra([], "TTTT"), { das: 20, arr: 10, dcd: 25 });
    // 5 is reached after the press and two automatic moves.
    expect(d.columns(3, Right)).toEqual([4, 4, 5]);
    const before = d.fallingColumns.at(-1)!;
    d.frames(1, Right | RotateCw);
    const right = () => d.fallingColumns.at(-1)!;
    expect(right()).toBe(before);
    expect([0, 0, 0].map(() => (d.frames(1, Right), right()))).toEqual([before, before, before + 1]);
  });

  test("a new press moves on the frame of the turn, and a DAS that isn't over isn't cut", () => {
    const d = new Handled(tetra([], "OOOO"), { das: 20, arr: 10, dcd: 200 });
    d.frames(1, Right | RotateCw);
    expect(d.columns(3, Right)).toEqual([5, 6, 7]);
  });
});

const blob = (rows: string[] = []): BoardSetup => ({ gameMode: "blob", rulePreset: "modern", start: { rows, pieces: "RGBYRGBY" } });
/** A tower that an O falling from column 4 can't pass on its way left. */
const tower = Array<string>(5).fill("..#.......");

describe("soft drop", () => {
  test("is this many times faster than gravity", () => {
    // Gravity is 42 frames per row in Modern Tetra, and 30 in Modern Blob.
    expect(new Handled(tetra(), { sdf: 21 }).rows(6, SoftDrop)).toEqual([20, 19, 19, 18, 18, 17]);
    expect(new Handled(blob(), { sdf: 40 }).rows(6, SoftDrop), "4 rows in 3 frames").toEqual([10, 9, 7, 6, 5, 3]);
  });

  test("instant goes to the floor, where the piece can still move until its lock delay is over", () => {
    const d = new Handled(tetra(tower), { sdf: "instant" });
    expect(d.rows(1, SoftDrop)).toEqual([0]);
    expect(d.columns(3, SoftDrop | Left)).toEqual([3, 3, 3]);
    expect(d.of("pieceLocked")).toEqual([]);
    d.frames(40, SoftDrop);
    expect(d.of("pieceLocked")).toHaveLength(1);
  });

  test("in Classic, a piece never locks on the frame it lands on, but on the next step that fails", () => {
    for (const sdf of ["instant", 40] as const) {
      const d = new Handled({ gameMode: "tetra", rulePreset: "classic", start: { rows: [], pieces: "OO" } }, { sdf });
      while (d.lowestFallingRow > 0) d.frames(1, SoftDrop);
      expect(d.of("pieceLocked")).toEqual([]);
      d.frames(2, SoftDrop);
      expect(d.of("pieceLocked")).toHaveLength(1);
    }
  });
});

describe("falling and moving on the same frame", () => {
  const meet = (preferSoftDrop: boolean, handling: Partial<Handling> = {}) => {
    const d = new Handled(tetra(tower), { das: 10, arr: 0, sdf: "instant", preferSoftDrop, ...handling });
    d.frames(1, Left).frames(1, Left | SoftDrop);
    return [d.fallingColumns[0], d.lowestFallingRow];
  };

  test("a very fast soft drop comes first if it is preferred", () => {
    expect(meet(true)).toEqual([3, 0]);
    expect(meet(false)).toEqual([0, 0]);
  });

  test("a soft drop of up to a row per frame comes second in any case", () => {
    // The left column is filled to row 18. The piece gets over it only if it moves before it falls to that row.
    const rows = Array<string>(19).fill("...#......");
    for (const preferSoftDrop of [true, false]) {
      const d = new Handled(tetra(rows), { sdf: 21, preferSoftDrop });
      d.frames(3, SoftDrop).frames(1, SoftDrop | Left);
      expect([d.fallingColumns[0], d.lowestFallingRow]).toEqual([3, 19]);
    }
  });

  test("a piece on the ground can move off a ledge and fall on the same frame", () => {
    const d = new Handled(tetra(["....##...."]), { sdf: "instant" });
    d.frames(1, SoftDrop).frames(1, SoftDrop | Left);
    expect([d.fallingColumns[0], d.lowestFallingRow]).toEqual([3, 1]);
    d.frames(1, SoftDrop).frames(1, SoftDrop | Left);
    expect([d.fallingColumns[0], d.lowestFallingRow]).toEqual([2, 0]);
  });
});

describe("accidental hard drops", () => {
  /** Hard drops this many frames after a piece has locked by itself. */
  const dropAfter = (frames: number, guardHardDrop: boolean) => {
    const d = new Handled(tetra(), { sdf: "instant", guardHardDrop });
    while (d.of("pieceLocked").length === 0) d.frames(1, SoftDrop);
    return d.frames(frames - 1).frames(1, HardDrop).of("hardDropped").length;
  };

  test("do nothing for 6 frames after a piece has locked by itself", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((frames) => dropAfter(frames, true))).toEqual([0, 0, 0, 0, 0, 0, 1]);
    expect(dropAfter(1, false)).toBe(1);
  });

  test("aren't held back after a hard drop", () => {
    expect(new Handled(tetra()).frames(1, HardDrop).frames(1).frames(1, HardDrop).of("hardDropped")).toHaveLength(2);
  });
});

describe("every game with falling pieces", () => {
  const fusion = (pieces = "O O O"): BoardSetup => ({ gameMode: "fusion", games: ["tetra", "panel"], start: { rows: [], pieces } });
  const boards: [string, BoardSetup][] = [
    ...(["tetra", "blob", "capsule"] as const).flatMap((gameMode) => (["classic", "modern"] as const).map((rulePreset): [string, BoardSetup] => [`${gameMode} ${rulePreset}`, { gameMode, rulePreset, start: { rows: [] } }])),
    ["fusion", fusion()],
  ];

  test.each(boards)("%s follows the player's handling", (_, board) => {
    const d = new Handled(board, { das: 30, arr: 0, sdf: "instant" });
    const start = d.fallingColumns[0]!;
    expect(d.columns(4, Left)).toEqual([start - 1, start - 1, start - 1, 0]);
    expect(d.rows(1, SoftDrop)).toEqual([0]);
    expect(d.of("pieceLocked")).toEqual([]);
    // No hard drop where the rules have none.
    d.frames(1, HardDrop);
    const isClassic = "rulePreset" in board && board.rulePreset === "classic";
    expect(d.of("hardDropped")).toHaveLength(isClassic ? 0 : 1);
  });

  /** Holds left at the wall and drops the piece. The next piece's leftmost column on each of its first frames. */
  const afterDrop = (board: BoardSetup, dcd: number, count: number) => {
    const d = new Handled(board, { das: 30, arr: 0, sdf: "instant", dcd });
    d.frames(5, Left);
    while (d.of("pieceLocked").length === 0) d.frames(1, Left | SoftDrop);
    // Whatever settles in between has no falling piece on show.
    for (let i = 0; i < 100 && d.view.falling.length === 0; i++) d.frames(1, Left);
    return { start: d.fallingColumns[0]!, columns: d.columns(count, Left) };
  };

  test.each(boards)("%s: the DAS cut delay after a drop holds the next piece from its first frame on", (_, board) => {
    for (const [dcd, held] of [[0, 0], [1, 1], [10, 1], [25, 3], [30, 3], [200, 20]] as const) {
      const { start, columns } = afterDrop(board, dcd, held + 2);
      expect(start).toBeGreaterThan(0);
      expect(columns, `DCD ${dcd / 10}`).toEqual([...Array<number>(held).fill(start), 0, 0]);
    }
  });

  test("a hard drop does the same, also with a DAS that ends while the board settles", () => {
    for (const [name, board] of boards.filter(([name]) => !name.endsWith("classic"))) {
      const d = new Handled(board, { das: 30, arr: 0, dcd: 30 });
      d.frames(1, HardDrop);
      for (let i = 0; i < 100 && d.view.falling.length === 0; i++) d.frames(1, Left);
      const start = d.fallingColumns[0]!;
      // In Tetra the next piece is there at once, so it gets the press and the whole DAS.
      expect(d.columns(4, Left), name).toEqual(name.startsWith("tetra") ? [start - 1, start - 1, start - 1, 0] : [start, start, start, 0]);
    }
  });

  // #105: Tetra's clear delay counts as Blob's settling does.
  describe.each(["classic", "modern"] as const)("tetra %s, while a row clears", (rulePreset) => {
    const clears = (row: string): BoardSetup => ({ gameMode: "tetra", rulePreset, start: { rows: [row], pieces: "OOOO" } });

    test("the DAS cut delay holds the next piece from its first frame on", () => {
      // The O goes to the wall, and fills the row there.
      for (const [dcd, held] of [[0, 0], [1, 1], [10, 1], [25, 3], [30, 3], [200, 20]] as const) {
        expect(afterDrop(clears("..########"), dcd, held + 2), `DCD ${dcd / 10}`).toEqual({ start: 4, columns: [...Array<number>(held).fill(4), 0, 0] });
      }
    });

    test("a DAS that begins or ends meanwhile has the next piece move by itself", () => {
      // Pressed this many frames after the lock, the DAS of 5 frames is over on the 5th frame after the press.
      for (const [pressed, columns] of [[1, [3, 2, 1]], [15, [3, 2, 1]], [16, [3, 2, 1]], [17, [4, 3, 2]], [20, [4, 4, 4]]] as const) {
        const d = new Handled(clears("####..####"), { das: 50, arr: 10, sdf: "instant" });
        while (d.of("pieceLocked").length === 0) d.frames(1, SoftDrop);
        d.frames(pressed - 1).frames(21 - pressed, Left);
        expect(d.fallingColumns, `pressed ${pressed} frames after the lock`).toEqual([4, 5]);
        expect(d.columns(3, Left), `pressed ${pressed} frames after the lock`).toEqual(columns);
      }
    });
  });

  test("Tetra: a hard drop does nothing in the 20 frames of a clear, and the 6 frames that block it are over by then", () => {
    for (const guardHardDrop of [true, false]) {
      const dropAfter = (frames: number) => {
        const d = new Handled(tetra(["####..####"]), { sdf: "instant", guardHardDrop });
        while (d.of("pieceLocked").length === 0) d.frames(1, SoftDrop);
        expect(d.of("linesCleared")).toHaveLength(1);
        return d.frames(frames - 1).frames(1, HardDrop).of("hardDropped").length;
      };
      expect([1, 6, 7, 19, 20, 21].map(dropAfter)).toEqual([0, 0, 0, 0, 0, 1]);
    }
  });

  test("Fusion: a direction held while the piece was frozen starts anew afterwards", () => {
    for (const [button, columns] of [[Left, [2, 2, 2, 1]], [Right, [4, 4, 4, 5]]] as const) {
      const d = new Handled(fusion(), { das: 30, arr: 10 });
      d.frames(10, Button.FreezePiece | button);
      expect(d.fallingColumns[0]).toBe(3);
      expect(d.columns(4, button)).toEqual(columns);
    }
  });
});

describe("Swap", () => {
  const swap = (boards: Parameters<typeof swapSetup>[0][number], handling?: Handling, interval = 40) => {
    const setup = swapSetup([boards], interval);
    return createMatch({ ...setup, seats: setup.seats.map((seat) => ({ ...seat, ...(handling && { handling }) })) }, 1);
  };

  test("a direction held goes on from board to board, across Panel too", () => {
    const match = swap([game("tetra"), game("panel"), game("blob")], { ...DEFAULT_HANDLING, das: 200, arr: 0 }, 8);
    for (let frame = 0; frame < 20; frame++) match.step([Right]);
    expect(match.view(0)).toMatchObject({ gameMode: "blob", falling: [{ x: 2 }, { x: 2 }] });
    match.step([Right]);
    expect(match.view(0).falling.map(({ x }) => x)).toEqual([5, 5]);
  });

  test("Panel's cursor doesn't change with the handling", () => {
    const boards = [game("tetra"), game("panel")];
    const [plain, handled] = [swap(boards), swap(boards, { ...DEFAULT_HANDLING, das: 10, arr: 0, sdf: "instant" })];
    for (let frame = 0; frame < 80; frame++) {
      const buttons = frame < 60 ? Left : Right | SoftDrop;
      for (const match of [plain, handled]) match.step([buttons]);
      if (frame >= 40) expect(handled.view(0).cursor).toEqual(plain.view(0).cursor);
    }
  });

  test("a hard drop that came too late doesn't hit the next board's piece either", () => {
    const lockFrame = new Handled(tetra(), { sdf: "instant" });
    while (lockFrame.of("pieceLocked").length === 0) lockFrame.frames(1, SoftDrop);
    const interval = lockFrame.match.roundFrame;
    const drops = (guardHardDrop: boolean) => {
      const match = swap([game("tetra", [], "OOOO"), game("blob")], { ...DEFAULT_HANDLING, sdf: "instant", guardHardDrop }, interval);
      for (let frame = 0; frame < interval; frame++) match.step([SoftDrop]);
      return match.step([HardDrop]).filter(({ type }) => type === "hardDropped").length;
    };
    expect([drops(true), drops(false)]).toEqual([0, 1]);
  });
});

describe("the setup", () => {
  const odd: Handling = { arr: 3, das: 47, dcd: 13, sdf: 33, guardHardDrop: true, cancelDas: true, preferSoftDrop: true };
  const instant: Handling = { arr: 0, das: 10, dcd: 200, sdf: "instant", guardHardDrop: false, cancelDas: false, preferSoftDrop: false };
  const seats = (["tetra", "blob", "capsule", "panel"] as const).map((gameMode, i) => ({ board: game(gameMode), handling: i % 2 ? odd : instant }));
  const swapSeats = swapSetup([[game("tetra"), game("panel")], [game("blob"), game("capsule")]], 70);

  testDeterminism([
    ["players with their own handling", { matchType: "versus", seats }],
    ["the same in Fusion", { matchType: "fusion", seats: [odd, instant].map((handling) => ({ board: { gameMode: "fusion", games: ["tetra", "blob", "capsule", "panel"] }, handling })) }],
    ["the same in Swap", { ...swapSeats, seats: swapSeats.seats.map((seat, i) => ({ ...seat, handling: i ? odd : instant })) }],
  ], 3);

  test("one player's handling doesn't touch a player without", () => {
    const plain = createMatch({ matchType: "versus", seats: [{ board: tetra() }, { board: tetra() }] }, 1);
    const mixed = createMatch({ matchType: "versus", seats: [{ board: tetra(), handling: instant }, { board: tetra() }] }, 1);
    for (let frame = 0; frame < 200; frame++) for (const match of [plain, mixed]) match.step([Left | SoftDrop, frame % 40 < 30 ? Right | SoftDrop : HardDrop]);
    expect(mixed.checksum(1)).toBe(plain.checksum(1));
    expect(mixed.checksum(0)).not.toBe(plain.checksum(0));
  });

  test("anything but whole tenths within the limits is refused", () => {
    const bad = [{ arr: 51 }, { arr: -1 }, { arr: 2.5 }, { das: 9 }, { das: 201 }, { dcd: 201 }, { dcd: "0" }, { sdf: 4 }, { sdf: 41 }, { sdf: Infinity }, { sdf: null }, { cancelDas: 1 }, { extra: 1 }];
    for (const change of bad) {
      const handling = { ...DEFAULT_HANDLING, ...change } as Handling;
      expect(() => createMatch({ matchType: "versus", seats: [{ board: tetra(), handling }] }, 1), JSON.stringify(change)).toThrow(/handling/);
    }
    for (const handling of [odd, instant, DEFAULT_HANDLING]) expect(isHandling(JSON.parse(JSON.stringify(handling)))).toBe(true);
    for (const raw of [null, undefined, [], "x", {}]) expect(isHandling(raw)).toBe(false);
  });
});
