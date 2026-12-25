import { describe, expect, test } from "vitest";
import { Button } from "../../src/core/buttons";
import type { BoardView } from "../../src/core/boardView";
import type { GameMode } from "../../src/core/gameModes";
import { createMatch, MATCH_TYPES, restoreMatch } from "../../src/core/match";
import { CALM, printPanels } from "../support/panel";
import { boardsFor, game, SwapDriver, swapSetup } from "../support/swap";

const count = (view: BoardView) => view.cells.filter((tile) => tile !== 0).length;

/** Games with a falling piece, on a board that is empty but for one tile, with the size of a piece. */
const PIECES: [GameMode, { rows: string[]; pieces: string; size: number }][] = [
  ["tetra", { rows: ["#........."], pieces: "OOOOOO", size: 4 }],
  ["blob", { rows: ["#....."], pieces: "RGBYRGBYRGBY", size: 2 }],
  ["capsule", { rows: ["R......."], pieces: "RYBYRYBYRYBY", size: 2 }],
];
const pieceBoard = (gameMode: GameMode) => {
  const { rows, pieces } = PIECES.find(([mode]) => mode === gameMode)![1];
  return game(gameMode, rows, pieces);
};
/** Something harmless to be on meanwhile. */
const other = (gameMode: GameMode) => (gameMode === "tetra" ? game("blob", [], "RGBYRGBYRGBY") : game("tetra", [], "OOOOOO"));

describe("the swap clock (GDD 4.2)", () => {
  test("Swap is a match type", () => expect(MATCH_TYPES).toContain("swap"));

  test("everyone swaps at the same moment, in the order each has chosen", () => {
    const d = new SwapDriver([boardsFor(["tetra", "blob"], 0), boardsFor(["blob", "capsule", "panel"], 0)], 50);
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      d.frames(1);
      seen.push([0, 1].map((seat) => d.view(seat).gameMode).join(" "));
      d.frames(49);
    }
    expect(seen).toEqual(["tetra blob", "blob capsule", "tetra panel", "blob blob", "tetra capsule", "blob panel", "tetra blob", "blob capsule"]);
    expect(new Set(d.of("swapped").map((e) => e.board))).toEqual(new Set([0, 1]));
    expect(d.of("swapped")).toHaveLength(7);
  });

  test("the view counts down to the swap, and lists the other boards with the next one first", () => {
    const d = new SwapDriver([boardsFor(["tetra", "blob", "capsule", "panel"], 0)], 100);
    const swap = () => d.view().swap!;
    expect(swap()).toMatchObject({ active: 0, framesLeft: 100, interval: 100 });
    expect(swap().others.map((view) => view.gameMode)).toEqual(["blob", "capsule", "panel"]);
    d.frames(99);
    expect(swap()).toMatchObject({ active: 0, framesLeft: 1 });
    d.frames(1);
    expect(swap()).toMatchObject({ active: 0, framesLeft: 0 });
    d.frames(1);
    expect(swap()).toMatchObject({ active: 1, framesLeft: 99 });
    expect(swap().others.map((view) => view.gameMode)).toEqual(["capsule", "panel", "tetra"]);
  });

  test("a board that hasn't had its turn stands still", () => {
    const d = new SwapDriver([boardsFor(["tetra", "blob", "capsule", "panel"], 0)], 100);
    const before = d.view().swap!.others;
    d.frames(90);
    expect(d.view().swap!.others).toEqual(before);
  });

  test("boards and intervals that Swap can't have are refused", () => {
    const [tetra, blob] = [game("tetra"), game("blob")];
    const start = (boards: typeof tetra[], swapFrames = 600) => () => createMatch(swapSetup([boards], swapFrames), 1);
    expect(start([tetra, blob])).not.toThrow();
    expect(start([tetra])).toThrow(/2 to 4/);
    expect(start([tetra, game("tetra", undefined, "", "classic")])).toThrow(/Not games/);
    expect(start([tetra, blob], 0)).toThrow(/interval/);
    expect(() => createMatch({ matchType: "versus", seats: [{ board: tetra, otherBoards: [blob] }] }, 1)).toThrow(/Only Swap/);
  });
});

describe("the piece on the board that was left (GDD 4.2)", () => {
  const start = (gameMode: GameMode) => new SwapDriver([[pieceBoard(gameMode), other(gameMode)]]);

  describe.each(PIECES)("%s", (gameMode, { size }) => {
    test("one that nobody touched falls on and is gone when it lands. The next one appears when the player is back", () => {
      const d = start(gameMode).frames(3);
      const row = () => Math.min(...d.board(0).falling.map((cell) => cell.y));
      const [before, next] = [row(), d.view().next];
      d.swapNow(1).frames(60);
      expect(row()).toBeLessThan(before);
      d.settle();
      expect(d.of("pieceLocked", 0)).toEqual([]);
      expect(count(d.board(0))).toBe(1);
      expect(d.board(0)).toMatchObject({ falling: [], ghost: [], next });
      d.swapNow(2).frames(1);
      expect(d.view().falling.map((cell) => cell.tile)).toEqual(next[0]!.cells.map((cell) => cell.tile));
      expect(d.of("pieceLocked", 0)).toEqual([]);
    });

    test.each([
      ["moved", Button.Left],
      ["turned", Button.RotateCw],
      ["soft-dropped", Button.SoftDrop],
    ])("one that was %s falls on, locks and stays", (_, button) => {
      const d = start(gameMode).frames(1, button).frames(1).swapNow(1).frames(1);
      expect(d.of("pieceLocked", 0)).toEqual([]);
      d.settle();
      expect(d.of("pieceLocked", 0)).toHaveLength(1);
      expect(count(d.board(0))).toBe(1 + size);
      expect(d.board(0).falling).toEqual([]);
    });

    test("a hard drop on the last frame before the swap counts, and no other piece appears", () => {
      const d = start(gameMode).frames(5).frames(1, Button.HardDrop).swapNow(1).settle();
      expect(d.of("pieceLocked", 0)).toHaveLength(1);
      expect(count(d.board(0))).toBe(1 + size);
      expect(d.board(0).falling).toEqual([]);
    });

    test("one that comes back while it still falls is as touched as before", () => {
      for (const [button, locks] of [[Button.Left, 1], [0, 0]] as const) {
        const d = start(gameMode).frames(1, button).frames(1).swapNow(1).frames(5).swapNow(2).frames(5);
        expect(d.view().falling).not.toEqual([]);
        expect(d.swapNow(3).settle().of("pieceLocked", 0)).toHaveLength(locks);
      }
    });

    test("a frozen board doesn't change until its player is back", () => {
      const d = start(gameMode).frames(1, Button.Left).frames(1).swapNow(1).settle();
      const before = d.board(0);
      expect(d.frames(200).board(0)).toEqual(before);
    });
  });

  test("hold alone doesn't count, whatever was done to the piece that is held now", () => {
    for (const before of [0, Button.Left]) {
      const d = start("tetra").frames(1, before).frames(1).frames(1, Button.Hold).swapNow(1).settle();
      expect(d.of("pieceHeld", 0)).toHaveLength(1);
      expect(d.of("pieceLocked", 0)).toEqual([]);
      expect(d.board(0).hold).toMatchObject({ available: true });
    }
  });

  test("a move that had no room doesn't count", () => {
    const well = game("tetra", Array<string>(19).fill("####..####"), "OOOO");
    const d = new SwapDriver([[well, other("tetra")]]);
    while (Math.min(...d.view().falling.map((cell) => cell.y)) > 15) d.frames(1);
    d.frames(1, Button.Left).swapNow(1).settle();
    expect(d.of("pieceMoved", 0)).toEqual([]);
    expect(d.of("pieceLocked", 0)).toEqual([]);
  });

  test("a piece that is already on the ground and untouched goes at once", () => {
    const d = start("tetra");
    while (Math.min(...d.view().falling.map((cell) => cell.y)) > 0) d.frames(1);
    d.swapNow(1).frames(1);
    expect(d.board(0).falling).toEqual([]);
    expect(d.of("pieceLocked", 0)).toEqual([]);
  });
});

describe("what a board that was left finishes", () => {
  const TWO_CHAIN = game("blob", ["B.....", "RR....", "BBB..Y"], "RRYGYGYG");
  const TETRA = game("tetra", [], "OOOOOOOO");

  test("a Blob chain goes on to its end, and attacks", () => {
    const d = new SwapDriver([[TWO_CHAIN, TETRA], [other("tetra"), TETRA]]).frames(1, Button.HardDrop).swapNow(1);
    expect(d.of("blobsPopped")).toEqual([]);
    d.settle();
    expect(d.of("blobsPopped", 0).map((pop) => pop.chain)).toEqual([1, 2]);
    expect(d.of("attack", 0)).not.toEqual([]);
    expect(d.of("garbageSent").map(({ to }) => to)).toEqual([1]);
  });

  test("Tetra lines clear and attack", () => {
    const quad = game("tetra", [...Array<string>(4).fill("#####.####"), "....##...."], "IOOO");
    const d = new SwapDriver([[quad, other("tetra")], [TETRA, other("tetra")]]).frames(1, Button.RotateCw).frames(1).swapNow(1).settle();
    expect(d.of("linesCleared", 0)).toMatchObject([{ lines: 4 }]);
    // 24 units by Tetra's percentage against Blob, which is what the opponent plays by now.
    expect(d.of("garbageSent")).toMatchObject([{ to: 1, units: 8 }]);
  });

  test("Tetra rows that were clearing go on time, and the next piece waits for the player", () => {
    const double = () => new SwapDriver([[game("tetra", ["####..####", "####..####", "....#....."], "OTI"), other("tetra")]]);
    const d = double().frames(1, Button.HardDrop).frames(7).swapNow(1);
    // The swap comes 8 frames after the lock.
    d.frames(12);
    expect(d.board(0).clearing).toHaveLength(20);
    expect(count(d.board(0))).toBe(21);
    d.frames(1);
    expect(d.board(0)).toMatchObject({ clearing: [], falling: [] });
    expect(count(d.board(0))).toBe(1);
    const before = d.board(0);
    expect(d.frames(100).board(0)).toEqual(before);
    d.swapNow(2).frames(1);
    expect(d.view().falling.map(({ tile }) => tile)).toEqual(before.next[0]!.cells.map(({ tile }) => tile));
    expect(d.of("linesCleared", 0)).toHaveLength(1);
  });

  test("Tetra rows still clearing when the player is back go on time, and bring the next piece", () => {
    const d = new SwapDriver([[game("tetra", ["####..####", "####..####", "....#....."], "OTI"), other("tetra")]]);
    d.frames(1, Button.HardDrop).frames(4).swapNow(1).frames(5).swapNow(2).frames(10);
    expect(d.view().clearing).toHaveLength(20);
    d.frames(1, Button.SoftDrop);
    expect(d.view().clearing).toEqual([]);
    expect(d.view().falling).toHaveLength(4);
    // Nobody has touched the new piece, so it is gone once it lands.
    d.swapNow(3).settle();
    expect(d.of("pieceLocked", 0)).toHaveLength(1);
  });

  test("Capsule lines clear, and nothing raises the stack", () => {
    const d = new SwapDriver([[game("capsule", ["RRr....."], "RBRYRYRY"), TETRA], [TETRA, other("tetra")]]);
    // Raise is asked for while the board settles, which would bring a row with the next capsule.
    d.frames(1, Button.Left).frames(1).tap(Button.Left).tap(Button.Left).frames(1, Button.HardDrop).frames(1, Button.Raise);
    d.swapNow(1).settle();
    expect(d.of("virusesRaised", 0)).toEqual([]);
    expect(d.of("pieceLocked", 0)).toHaveLength(1);
    d.swapNow(2).frames(1);
    expect(d.of("virusesRaised", 0)).toHaveLength(1);
  });

  describe("Panel", () => {
    const calm = (rows: string[]) => game("panel", rows, CALM);

    test("clears, falls and the chain go on, and count", () => {
      // The swap at the bottom clears three greens. The blues fall onto the others and chain.
      const rows = ["..B...", "..G...", "..G...", "BBRG.."];
      const d = new SwapDriver([[calm(rows), TETRA], [TETRA, other("tetra")]]);
      for (let i = 0; i < 4; i++) d.tap(Button.SoftDrop);
      d.frames(1, Button.Swap).swapNow(1).frames(1);
      expect(d.of("panelsCleared")).toEqual([]);
      d.settle();
      expect(d.of("panelsCleared", 0).map(({ chain }) => chain)).toEqual([1, 2]);
      expect(d.of("attack", 0)).toMatchObject([{ units: 6 }]);
      expect(printPanels(d.board(0))).toEqual(["...R.."]);
    });

    test("the stack doesn't rise", () => {
      const d = new SwapDriver([[calm(["RGBYRG"]), TETRA]]).frames(30).swapNow(1).frames(1);
      const before = d.board(0);
      d.frames(300);
      expect(d.board(0)).toEqual(before);
      d.swapNow(2).frames(300);
      expect(count(d.view())).toBe(12);
    });

    test("a raise that was asked for waits as well", () => {
      const d = new SwapDriver([[calm(["RGBYRG"]), TETRA]]).frames(3, Button.Raise).swapNow(1).frames(100);
      expect(count(d.board(0))).toBe(6);
    });

    test("time at the top doesn't count, and goes on when the player is back", () => {
      const tower = Array.from({ length: 12 }, (_, i) => (i % 2 ? "R....." : "G....."));
      const d = new SwapDriver([[calm(tower), TETRA]]).frames(100).swapNow(1).frames(400);
      expect(d.view().alive).toBe(true);
      d.swapNow(2).frames(19);
      expect(d.view().alive).toBe(true);
      d.frames(1);
      expect(d.view().alive).toBe(false);
    });

    test("garbage that was already coming in lands", () => {
      const d = new SwapDriver([[calm(["RGBYRG"]), TETRA]]).give(0, 6).swapNow(1);
      expect(d.of("garbageLanded")).toEqual([]);
      d.settle();
      expect(d.of("garbageLanded", 0)).toMatchObject([{ units: 6 }]);
      expect(count(d.board(0))).toBe(12);
    });
  });
});

describe("garbage lands on the active board only", () => {
  test.each(["blob", "capsule"] as const)("%s: a board that still settles brings none in, and it waits for the next board", (gameMode) => {
    const d = new SwapDriver([[pieceBoard(gameMode), other(gameMode)]]).give(0, 12).frames(1, Button.HardDrop).swapNow(1).settle();
    expect(d.of("garbageLanded", 0)).toEqual([]);
    expect(d.board(0).waitingGarbage).toBe(0);
    expect(d.view().waitingGarbage).toBe(12);
    d.frames(1, Button.HardDrop).frames(60);
    expect(d.of("garbageLanded", 1)).not.toEqual([]);
  });

  test("tetra: a touched piece that locks after the swap brings none in", () => {
    const d = new SwapDriver([[pieceBoard("tetra"), other("tetra")]]).frames(1, Button.Left).give(0, 12).swapNow(1).settle();
    expect(d.of("pieceLocked", 0)).toHaveLength(1);
    expect(d.of("garbageLanded", 0)).toEqual([]);
  });

  test("panel: none comes in after the swap", () => {
    const d = new SwapDriver([[game("panel", ["RGBYRG"], CALM), other("panel")]]).swapNow(1).give(0, 12).settle();
    expect(d.frames(100).of("garbageLanded", 0)).toEqual([]);
    d.swapNow(2).frames(60);
    expect(d.of("garbageLanded", 0)).not.toEqual([]);
  });
});

describe("a top-out around a swap (GDD 4.2)", () => {
  /** Boards that a hard drop blocks, so that the next piece has no room. */
  const FULL: [GameMode, ReturnType<typeof game>][] = [
    ["tetra", game("tetra", Array.from({ length: 20 }, () => "....ZZ...."), "OOOO")],
    ["blob", game("blob", Array.from({ length: 10 }, (_, i) => (i % 2 ? "..R..." : "..G...")), "BYBYBYBY")],
    ["capsule", game("capsule", Array.from({ length: 15 }, (_, i) => (i % 2 ? "...R...." : "...Y....")), "RYRYRYRY")],
  ];

  test.each(FULL)("%s: a board that ends up blocked loses when it swaps back in, and not before", (gameMode, full) => {
    const d = new SwapDriver([[full, other(gameMode)]]).frames(1, Button.SoftDrop).swapNow(1).settle();
    expect(d.of("pieceLocked", 0)).toHaveLength(1);
    expect(d.frames(50).view().alive).toBe(true);
    d.swapNow(2);
    expect(d.view().alive).toBe(true);
    d.frames(1);
    expect(d.view().alive).toBe(false);
    expect(d.of("toppedOut")).toMatchObject([{ board: 0 }]);
    expect(d.match.phase).toBe("finished");
  });

  test("a loss on the last frame before a swap is decided first", () => {
    const [, full] = FULL[0]!;
    const calm = [other("tetra"), other("blob")];
    const d = new SwapDriver([[full, other("tetra")], calm], 20).frames(19);
    expect(d.match.phase).toBe("playing");
    d.frames(1, Button.HardDrop);
    expect(d.match.phase).toBe("finished");
    expect(d.match.winners).toEqual([1]);
    expect(d.of("swapped")).toEqual([]);
    // One frame later the piece would have been on a board that is left.
    const later = new SwapDriver([[full, other("tetra")], calm], 20).frames(20).frames(1, Button.HardDrop);
    expect(later.match.phase).toBe("playing");
  });

  test("a player who loses to an opponent on the last frame before their blocked board returns has won", () => {
    const [, full] = FULL[0]!;
    // Seat 0 blocks its first board, and seat 1 falls on the last frame before that board is back.
    const d = new SwapDriver([[full, other("tetra")], [other("tetra"), full]]).frames(1, Button.SoftDrop).swapNow(1).settle();
    d.retime(50, 1, 49).frames(1, 0, Button.HardDrop);
    expect(d.match.winners).toEqual([0]);
  });
});

describe("buttons around a swap", () => {
  const tetraThenBlob = (button: number) => {
    const d = new SwapDriver([[game("tetra", [], "TTTT"), game("blob", [], "RGBYRGBY")]]).frames(5, button);
    return d.swapNow(1);
  };

  test.each([
    ["Hard drop", Button.HardDrop, "hardDropped"],
    ["Rotate", Button.RotateCw, "pieceRotated"],
  ] as const)("%s held through the swap does nothing until it is pressed again", (_, button, type) => {
    const d = tetraThenBlob(button).frames(30, button);
    expect(d.of(type, 1)).toEqual([]);
    d.frames(1).frames(1, button);
    expect(d.of(type, 1)).toHaveLength(1);
  });

  test("soft drop held through the swap doesn't drop, or touch the piece", () => {
    const [held, free] = [tetraThenBlob(Button.SoftDrop).frames(20, Button.SoftDrop), tetraThenBlob(0).frames(20)];
    expect(held.view().falling).toEqual(free.view().falling);
    held.swapNow(2).settle();
    expect(held.of("pieceLocked", 1)).toEqual([]);
  });

  test("another button counts at once, on the very frame of the swap", () => {
    const d = tetraThenBlob(Button.RotateCw).frames(1, Button.RotateCw | Button.HardDrop);
    expect(d.of("hardDropped", 1)).toHaveLength(1);
    expect(d.of("pieceRotated", 1)).toEqual([]);
  });

  test("left and right keep moving in the same rhythm", () => {
    const d = new SwapDriver([[game("tetra", [], "TTTT"), game("blob", [], "RGBYRGBY")]]);
    // Long enough for the repeat to have started.
    const moves: number[] = [];
    for (let i = 0; i < 20; i++) {
      if (i === 13) d.swapNow(1);
      const before = d.of("pieceMoved").length;
      d.frames(1, Button.Right);
      if (d.of("pieceMoved").length > before) moves.push(i);
    }
    expect(d.of("pieceMoved", 1).length).toBeGreaterThan(0);
    const gaps = moves.slice(2).map((frame, i) => frame - moves[i + 1]!);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(3);
  });

  test("a held button stays without effect over several swaps", () => {
    const d = tetraThenBlob(Button.RotateCw).frames(10, Button.RotateCw).swapNow(2).frames(10, Button.RotateCw);
    expect(d.of("pieceRotated")).toHaveLength(1);
  });
});

test("one seat with all its boards can be saved, restored and compared alone", () => {
  const boards = boardsFor(["tetra", "blob", "capsule", "panel"], 0);
  const d = new SwapDriver([boards, boards], 60);
  for (let i = 0; i < 400; i++) d.frames(1, i % 7 === 0 ? Button.HardDrop : i % 5 === 0 ? Button.Left : 0, i % 11);
  const broken = d.match.save();
  const left = broken.state.round.seats[0]!.swap!.left.find((each) => each !== null)!;
  left.touched = !left.touched;
  const copy = restoreMatch(broken);
  expect(copy.checksum(0)).not.toBe(d.match.checksum(0));
  expect(copy.checksum(1)).toBe(d.match.checksum(1));
  broken.state.round.seats[0] = d.match.save().state.round.seats[0]!;
  const repaired = restoreMatch(broken);
  for (let i = 0; i < 200; i++) {
    repaired.step([i % 13, 0]);
    d.frames(1, i % 13);
  }
  expect(repaired.checksum()).toBe(d.match.checksum());
});
