// GDD 4.2 and 7: in Swap a player also sees their other boards and the time to the next swap, and nothing moves when everyone swaps.
import { describe, expect, test } from "vitest";
import { placeBoards, type BoardPlace, type BoardSize, type Box, type SeatBoards } from "../../src/app/render/boardLayout";

const TETRA = { width: 10, height: 22, visibleHeight: 20 };
const BLOB = { width: 6, height: 13, visibleHeight: 12 };
const CAPSULE = { width: 8, height: 18, visibleHeight: 16 };
const PANEL = { width: 6, height: 13, visibleHeight: 12 };
const GAMES = [TETRA, BLOB, CAPSULE, PANEL];
const WINDOWS = [[960, 600], [1280, 800], [960, 1200], [1920, 1080], [3440, 1440]] as const;

/** Seats with this many boards, each starting with another game, on a turn. */
const seats = (count: number, boards: number, turn = 0): SeatBoards[] =>
  Array.from({ length: count }, (_, seat) => {
    const order = Array.from({ length: boards }, (_, i) => GAMES[(seat + ((turn + i) % boards)) % GAMES.length]!);
    return { ...order[0]!, others: order.slice(1) };
  });
const first = (count: number) => Array.from({ length: count }, (_, i) => i);
const overlap = (a: Box, b: Box) => a.x < b.x + b.width - 0.01 && b.x < a.x + a.width - 0.01 && a.y < b.y + b.height - 0.01 && b.y < a.y + a.height - 0.01;
const isWithin = (inner: Box, outer: Box) =>
  inner.x >= outer.x - 0.01 && inner.y >= outer.y - 0.01 && inner.x + inner.width <= outer.x + outer.width + 0.01 && inner.y + inner.height <= outer.y + outer.height + 0.01;
const box = ({ x, y, cell }: { x: number; y: number; cell: number }, { width, height }: BoardSize): Box => ({ x, y, width: width * cell, height: height * cell });
const withSides = (place: BoardPlace, board: BoardSize): Box => {
  const own = box(place, board);
  if (!place.sides) return own;
  const { left, right } = place.sides;
  return { ...own, x: left.x, width: right.x + right.width - left.x };
};

describe.each(WINDOWS)("in a window of %i × %i", (width, height) => {
  test.each([[2, 1], [2, 2], [2, 0], [3, 1], [4, 4], [8, 1], [8, 4], [8, 8], [8, 0], [99, 1], [99, 8], [99, 0]])(
    "%i players, %i of them here: all parts are in their slot and none covers another, with 2, 3 and 4 games", (players, here) => {
      for (const boards of [2, 3, 4]) {
        const own = seats(players, boards);
        const places = placeBoards({ width, height, boards: own, local: first(here), captions: true });
        places.forEach((place, i) => {
          const what = `${boards} boards, seat ${i}`;
          const board = withSides(place, own[i]!);
          expect(isWithin(board, place.slot) || place.cell === 1, what).toBe(true);
          if (!place.swap?.combo) return;
          const others = place.swap.others.map((other, turn) => box(other, own[i]!.others![turn]!));
          const parts = [board, place.swap.clock, place.swap.combo, ...others, ...place.swap.others.map(({ name }) => name), ...(place.caption ? [place.caption] : [])];
          expect(others, what).toHaveLength(boards - 1);
          parts.forEach((part, a) => {
            expect(isWithin(part, place.slot), `${what}, part ${a}`).toBe(true);
            for (let b = 0; b < a; b++) expect(overlap(part, parts[b]!), `${what}, parts ${b} and ${a}`).toBe(false);
          });
        });
        for (const place of places.slice(0, here)) expect(place.swap?.others).toHaveLength(boards - 1);
        expect(places.some(({ swap }) => swap), "somebody's clock is on the screen").toBe(true);
      }
    },
  );

  test.each([[2, 1], [8, 1], [8, 0], [99, 1], [99, 0]])("%i players, %i of them here: a swap moves only what is inside the slots", (players, here) => {
    const at = (turn: number) =>
      placeBoards({ width, height, boards: seats(players, 4, turn), local: first(here), captions: true }).map(({ slot, caption, sides, swap }) => ({
        slot, caption, hasSides: sides !== null, clock: swap?.clock, combo: swap?.combo, names: swap?.others.map(({ name }) => name),
      }));
    for (const turn of [1, 2, 3]) expect(at(turn)).toEqual(at(0));
  });
});

test("in the smallest window two players' boards stay large, and the shapes of the others can be told apart", () => {
  for (const turn of [0, 1, 2, 3]) {
    const places = placeBoards({ width: 960, height: 600, boards: seats(2, 4, turn), local: [0], captions: true });
    for (const place of places) {
      expect(place.cell).toBeGreaterThanOrEqual(17);
      for (const other of place.swap!.others) expect(other.cell).toBeGreaterThanOrEqual(3);
    }
  }
});

test("with 8 CPUs' or other people's boards around one player, theirs is the largest", () => {
  for (const [width, height] of WINDOWS) {
    const [own, ...others] = placeBoards({ width, height, boards: Array(8).fill({ ...TETRA, others: [BLOB, PANEL] }), local: [0], captions: true });
    for (const other of others) expect(other.cell).toBeLessThan(own!.cell);
  }
});

test("outside Swap no place has such a part", () => {
  for (const { swap } of placeBoards({ width: 1280, height: 800, boards: [TETRA, BLOB], local: [0], captions: true })) expect(swap).toBeNull();
});
