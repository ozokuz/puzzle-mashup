import { expect, test } from "vitest";
import { Tile } from "../../src/core/tiles";
import { createMatch } from "../../src/core/match";
import { EffectTimeline } from "../../src/app/render/boardEffects";

const red = { x: 3, y: 2, tile: Tile.BlobRed };
const green = { x: 3, y: 3, tile: Tile.BlobGreen };
const view = createMatch({ matchType: "fusion", seats: [{ board: { gameMode: "fusion", games: ["tetra", "blob"] } }] }, 1).view(0);
/** What each seat shows. */
const at = (timeline: EffectTimeline, frame: number, seats: number) =>
  Array.from({ length: seats }, (_, seat) => timeline.at(frame, seat, 0, view, { isReduced: false, isSmall: false, isHere: true }));

test("crushed tiles show for a moment, only on their own board", () => {
  const timeline = new EffectTimeline();
  timeline.add([{ type: "piecesCrushed", seat: 1, cells: [red] }], 100);
  expect(at(timeline, 100, 2)).toMatchObject([{ crushed: [] }, { crushed: [{ ...red, progress: 0 }] }]);
  timeline.add([], 200);
  expect(at(timeline, 200, 2)[1]!.crushed).toEqual([]);
});

test("what comes back has landed before the board's 18 frames of pause are over, in order, and is marked for a while", () => {
  const timeline = new EffectTimeline();
  timeline.add([{ type: "piecesReturned", seat: 0, cells: [red, green] }], 100);
  expect(at(timeline, 100, 1)[0]!.returned).toMatchObject([{ ...red, order: 0, fallen: 0 }, { ...green, order: 1, fallen: 0 }]);
  for (const { fallen, mark } of at(timeline, 118, 1)[0]!.returned) {
    expect(fallen).toBe(1);
    expect(mark).toBeGreaterThan(0);
  }
  timeline.add([], 200);
  expect(at(timeline, 200, 1)[0]!.returned).toEqual([]);
});

test("halfway through its time it has done half of its way", () => {
  const timeline = new EffectTimeline();
  timeline.add([{ type: "piecesReturned", seat: 0, cells: [red] }], 100);
  expect(at(timeline, 107, 1)[0]!.returned[0]!.fallen).toBeCloseTo(0.5);
});
