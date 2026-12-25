// GDD 4.2 and 7: in Swap a player also sees their other boards and the time to the next swap, and nothing moves when everyone swaps.
import { describe, expect, test } from "vitest";
import { placeBoards, swapClock, type BoardPlace, type BoardSize, type Box, type SeatBoards } from "../../src/app/render/boardLayout";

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
/** The board with what stands at its left. */
const withLeft = (place: BoardPlace, board: BoardSize): Box => {
  const own = box(place, board);
  return place.sides ? { ...own, x: place.sides.left.x, width: own.x + own.width - place.sides.left.x } : own;
};
const scaleOf = (width: number, height: number) => Math.min(width / 1280, height / 800);

describe.each(WINDOWS)("in a window of %i × %i", (width, height) => {
  test.each([[2, 1], [2, 2], [2, 0], [3, 1], [4, 4], [8, 1], [8, 4], [8, 8], [8, 0], [99, 1], [99, 8], [99, 0]])(
    "%i players, %i of them here: all parts are in their slot and none covers another, with 2, 3 and 4 games", (players, here) => {
      for (const boards of [2, 3, 4]) {
        const own = seats(players, boards);
        const request = { width, height, boards: own, local: first(here), captions: true };
        const places = placeBoards(request);
        const clock = swapClock(request)!;
        expect(clock.x + clock.width / 2, "one clock at the top center").toBe(width / 2);
        expect(clock.y).toBeGreaterThanOrEqual(0);
        places.forEach((place, i) => {
          const what = `${boards} boards, seat ${i}`;
          const board = withLeft(place, own[i]!);
          expect(isWithin(board, place.slot) || place.cell === 1, what).toBe(true);
          expect(overlap(place.slot, clock), `${what}, the clock`).toBe(false);
          expect(isWithin(place.slot, { x: 0, y: 0, width, height }), what).toBe(true);
          expect(place.others, what).toHaveLength(place.sides ? boards - 1 : 0);
          if (!place.sides) return;
          const { right } = place.sides;
          const others = place.others.map((other, turn) => box(other, own[i]!.others![turn]!));
          const names = place.others.map(({ name }) => name);
          for (const part of [...names, ...others]) {
            expect(part.y, `${what}, below the next pieces`).toBeGreaterThanOrEqual(right.y + right.height);
            expect(part.x, what).toBeGreaterThanOrEqual(right.x - 1);
          }
          for (const other of others) expect(Math.abs(other.y + other.height - board.y - board.height), `${what}, on the board's floor`).toBeLessThanOrEqual(1);
          const parts = [board, right, ...others, ...names, ...(place.caption ? [place.caption] : [])];
          parts.forEach((part, a) => {
            expect(isWithin(part, place.slot), `${what}, part ${a}`).toBe(true);
            for (let b = 0; b < a; b++) expect(overlap(part, parts[b]!), `${what}, parts ${b} and ${a}`).toBe(false);
          });
        });
        for (const place of places.slice(0, here)) expect(place.others).toHaveLength(boards - 1);
      }
    },
  );

  test.each([[2, 1], [8, 1], [8, 0], [99, 1], [99, 0]])("%i players, %i of them here: a swap moves only what is inside the slots", (players, here) => {
    const at = (turn: number) =>
      placeBoards({ width, height, boards: seats(players, 4, turn), local: first(here), captions: true }).map(({ slot, caption, sides, others }) => ({
        slot, caption, nextHeight: sides?.right.height, names: others.map(({ name }) => name),
      }));
    for (const turn of [1, 2, 3]) expect(at(turn)).toEqual(at(0));
  });
});

test("in the smallest window two players' boards stay large, and the shapes of the others can be told apart", () => {
  for (const turn of [0, 1, 2, 3]) {
    const places = placeBoards({ width: 960, height: 600, boards: seats(2, 4, turn), local: [0], captions: true });
    for (const place of places) {
      expect(place.cell).toBeGreaterThanOrEqual(17);
      for (const other of place.others) expect(other.cell).toBeGreaterThanOrEqual(3);
    }
  }
});

test("with 8 CPUs' or other people's boards around one player, theirs is the largest", () => {
  for (const [width, height] of WINDOWS) {
    const [own, ...others] = placeBoards({ width, height, boards: Array(8).fill({ ...TETRA, others: [BLOB, PANEL] }), local: [0], captions: true });
    for (const other of others) expect(other.cell).toBeLessThan(own!.cell);
  }
});

test("outside Swap there are no other boards and no clock, and nothing is left free for one", () => {
  const request = { width: 1280, height: 800, boards: [TETRA, BLOB], local: [0], captions: true };
  for (const { others, slot, sides, cell } of placeBoards(request)) {
    expect(others).toEqual([]);
    expect(slot.y).toBe(0);
    expect(sides!.right.height).toBe(sides!.left.height);
    expect(cell).toBeGreaterThan(0);
  }
  expect(swapClock(request)).toBeNull();
});

test("the clock is as large as the rest of the interface", () => {
  for (const [width, height] of WINDOWS) {
    const scale = scaleOf(width, height);
    expect(swapClock({ width, boards: seats(2, 2), scale })!.height).toBeCloseTo(34 * scale);
  }
});
