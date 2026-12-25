// GDD 7: local players get the large area, and every opponent stays visible, even at 99.
import { describe, expect, test } from "vitest";
import { placeBoards, type BoardPlace, type BoardSize, type Box } from "../../src/app/render/boardLayout";

const TETRA = { width: 10, height: 22, visibleHeight: 20 };
const BLOB = { width: 6, height: 13, visibleHeight: 12 };
const PANEL = { width: 6, height: 13, visibleHeight: 12 };
const MIXED = [TETRA, BLOB, PANEL];
/** The smallest window the app allows, the first one, and others up to a wide screen. */
const WINDOWS = [[960, 600], [1280, 800], [960, 1200], [1920, 1080], [3440, 1440]] as const;
const sizes = (count: number): BoardSize[] => Array.from({ length: count }, (_, i) => MIXED[i % MIXED.length]!);
const first = (count: number) => Array.from({ length: count }, (_, i) => i);
const overlap = (a: Box, b: Box) => a.x < b.x + b.width - 0.01 && b.x < a.x + a.width - 0.01 && a.y < b.y + b.height - 0.01 && b.y < a.y + a.height - 0.01;
const boxOf = (place: BoardPlace, board: BoardSize): Box => ({ x: place.x, y: place.y, width: board.width * place.cell, height: board.height * place.cell });

describe.each(WINDOWS)("in a window of %i × %i", (width, height) => {
  test.each([[1, 1], [2, 1], [2, 0], [3, 1], [4, 0], [4, 2], [8, 1], [8, 4], [8, 8], [16, 1], [16, 8], [99, 1], [99, 8], [99, 0]])(
    "%i players, %i of them here: every board is inside the window and none covers another", (players, here) => {
      const boards = sizes(players);
      const places = placeBoards({ width, height, boards, local: first(here), captions: true });
      expect(places).toHaveLength(players);
      const boxes = places.map((place, i) => boxOf(place, boards[i]!));
      boxes.forEach((box, i) => {
        expect(box.x, `board ${i}`).toBeGreaterThanOrEqual(0);
        expect(box.y, `board ${i}`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `board ${i}`).toBeLessThanOrEqual(width);
        expect(box.y + box.height, `board ${i}`).toBeLessThanOrEqual(height);
        const { caption } = places[i]!;
        if (caption) expect(caption.y + caption.height).toBeLessThanOrEqual(box.y);
        for (let j = 0; j < i; j++) expect(overlap(box, boxes[j]!), `boards ${j} and ${i}`).toBe(false);
      });
    },
  );

  test.each([[3, 1], [8, 1], [8, 2], [8, 4], [99, 1]])("with %i players, the %i here have the largest boards", (players, here) => {
    const places = placeBoards({ width, height, boards: Array(players).fill(TETRA), local: first(here), captions: true });
    const own = Math.min(...places.slice(0, here).map((place) => place.cell));
    const others = Math.max(...places.slice(here).map((place) => place.cell));
    expect(own).toBeGreaterThan(others);
  });
});

test("with 8 players in the smallest window, everyone's rows can be told apart and everyone has a name", () => {
  for (const here of first(9)) {
    const places = placeBoards({ width: 960, height: 600, boards: Array(8).fill(TETRA), local: first(here), captions: true });
    for (const place of places) {
      expect(place.cell, `${here} here`).toBeGreaterThanOrEqual(6);
      expect(place.caption).not.toBeNull();
    }
    for (const place of places.slice(0, here)) expect(place.sides).not.toBeNull();
  }
});

test("two players' boards are the same size, wherever they are, and stand in the order of their seats", () => {
  for (const local of [[0], [1], [0, 1], []]) {
    const [left, right] = placeBoards({ width: 1280, height: 800, boards: [TETRA, TETRA], local, captions: true });
    expect(left!.cell).toBe(right!.cell);
    expect(left!.x).toBeLessThan(right!.x);
    expect(left!.sides && right!.sides).toBeTruthy();
  }
});

describe("the numbers of the players here (#89)", () => {
  const OTHERS = { others: [BLOB, PANEL] };
  test.each(WINDOWS)("in a window of %i × %i they are beside or under the board, in its slot, and can be read", (width, height) => {
    for (const [players, here] of [[1, 1], [2, 1], [2, 2], [2, 0], [3, 3], [4, 4], [8, 1], [8, 8], [16, 8], [99, 1], [99, 8]] as const) {
      for (const boards of [sizes(players), sizes(players).map((board) => ({ ...board, ...OTHERS }))]) {
        const what = `${players} players, ${here} here${"others" in boards[0]! ? ", Swap" : ""}`;
        const places = placeBoards({ width, height, boards, local: first(here), captions: true, stats: true });
        places.forEach((place, seat) => {
          const { stats, slot } = place;
          if (seat >= here) return expect(stats, `${what}, seat ${seat}`).toBeNull();
          const board = boxOf(place, boards[seat]!);
          const { box, isBeside } = stats!;
          if (isBeside) {
            // Three numbers with their names, in the smallest text.
            expect(box.height, what).toBeGreaterThanOrEqual(84);
            expect(box.width, what).toBeGreaterThanOrEqual(38);
            expect(box.x + box.width, what).toBeLessThan(board.x);
          } else {
            expect(box.y, what).toBeGreaterThanOrEqual(board.y + board.height + 3);
            // Close to its own board, not to the name in the row below.
            expect(box.y, what).toBeLessThanOrEqual(board.y + board.height + Math.max(10, place.cell));
            expect(box.height, what).toBeGreaterThanOrEqual(13);
            expect(box.width, what).toBeGreaterThanOrEqual(120);
          }
          expect(box.y + box.height, what).toBeLessThanOrEqual(slot.y + slot.height);
          expect(box.x, what).toBeGreaterThanOrEqual(slot.x);
          expect(box.x + box.width, what).toBeLessThanOrEqual(slot.x + slot.width);
        });
      }
    }
  });

  test("two players' boards stay the same size, though only one has them", () => {
    const [own, other] = placeBoards({ width: 1280, height: 800, boards: [TETRA, TETRA], local: [0], captions: true, stats: true });
    expect([own!.cell, own!.y]).toEqual([other!.cell, other!.y]);
  });
});

test("in a larger window captions grow with the text, and in a smaller one they keep room for the smallest", () => {
  const heights = (width: number, height: number, scale: number, players: number) =>
    placeBoards({ width, height, boards: Array(players).fill(TETRA), local: [0], captions: true, scale }).map(({ caption }) => caption?.height);
  expect(heights(1280, 800, 1, 2)[0]).toBe(36);
  expect(heights(2560, 1600, 2, 2)[0]).toBe(72);
  expect(heights(960, 600, 0.75, 2)[0]).toBe(27);
  for (const caption of heights(960, 600, 0.75, 24)) if (caption !== undefined) expect(caption).toBeGreaterThanOrEqual(16);
  // The same picture twice as large.
  expect(heights(2560, 1600, 2, 24)).toEqual(heights(1280, 800, 1, 24).map((one) => one && one * 2));
});
