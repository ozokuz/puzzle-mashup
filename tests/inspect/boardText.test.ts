import { expect, test } from "vitest";
import { boardText } from "../../tools/inspect/boardText";
import { createMatch, type MatchSetup } from "../../src/core/match";
import type { BoardSetup } from "../../src/core/board";

function draw(board: BoardSetup, garbage = 0): string {
  const setup: MatchSetup = { matchType: board.gameMode === "fusion" ? "fusion" : "versus", seats: [{ board }] };
  const match = createMatch(setup, 1);
  match.step([0], garbage > 0 ? [{ seat: 0, units: garbage, frame: 0, readyFrame: 99 }] : []);
  return boardText(match.view(0));
}

test("Tetra: cells, falling piece, next pieces, hold and waiting garbage", () => {
  const text = draw({ gameMode: "tetra", rulePreset: "modern", start: { rows: ["I.........", "IJJJ##.SSO"], pieces: "TOSZ" } }, 13);
  expect(text).toContain(" 1 |I.........|\n 0 |IJJJ##.SSO|\n");
  expect(text).toMatch(/^falling T at 4,21 3,20 4,20 5,20$/m);
  expect(text).toMatch(/^next O S Z/m);
  expect(text).toMatch(/^hold empty, available$/m);
  expect(text).toMatch(/^waiting garbage 13 units: 12 on the way, 1 too little to land$/m);
});

test("Blob: colors, garbage, and pairs with the pivot first", () => {
  const text = draw({ gameMode: "blob", rulePreset: "modern", start: { rows: ["R#GBYP"], pieces: "RGBY" } });
  expect(text).toContain(" 0 |R#GBYP|");
  expect(text).toMatch(/^falling RG at 2,\d+ 2,\d+$/m);
  expect(text).toMatch(/^next BY/m);
  expect(text).toMatch(/^no hold$/m);
  expect(text).toMatch(/^no waiting garbage$/m);
});

test("Capsule: viruses, single halves and linked ones", () => {
  const rows = ["r.......", "4.......", "RYBryb1y"];
  expect(draw({ gameMode: "capsule", rulePreset: "modern", start: { rows } })).toContain(" 2 |r.......|\n 1 |4.......|\n 0 |RYBryb1y|");
});

test("Panel: garbage blocks show their edges, and the cursor and rising row are there", () => {
  const text = draw({ gameMode: "panel", rulePreset: "modern", start: { rows: ["######", "######", "RGBYPR"] } });
  expect(text).toContain(" 2 |[####]|\n 1 |[====]|\n 0 |RGBYPR|");
  expect(text).toMatch(/^cursor \d,\d and \d,\d$/m);
  expect(text).toMatch(/^no falling piece$/m);
});

test("Fusion: every game's own letters", () => {
  const text = draw({
    gameMode: "fusion", games: ["tetra", "blob", "capsule", "panel"], start: { rows: ["IrgbyuR1"], pieces: "uv T 123 +I +uv *123/uv/T" },
  });
  expect(text).toContain(" 0 |IrgbyuR1|");
  expect(text).toMatch(/^falling Uv at 3,16 4,16$/m);
  expect(text).toMatch(/^next T 123 \+I \+Uv \*123\/Uv\/T$/m);
  expect(text).toMatch(/^swap meter 180 of 180$/m);
});
