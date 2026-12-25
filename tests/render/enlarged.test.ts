// GDD 7: the current target and attackers are shown larger, and every opponent stays visible, even at 99.
import { describe, expect, test } from "vitest";
import { placeBoards, seatAt, seatBeside, type BoardPlace, type BoardSize, type Direction } from "../../src/app/render/boardLayout";

const TETRA = { width: 10, height: 22, visibleHeight: 20 };
const MIXED = [TETRA, { width: 6, height: 13, visibleHeight: 12 }, { width: 6, height: 13, visibleHeight: 12 }, { width: 8, height: 18, visibleHeight: 16 }];
const WINDOWS = [[960, 600], [1280, 800], [960, 1200], [1920, 1080], [3440, 1440]] as const;
const sizes = (count: number): BoardSize[] => Array.from({ length: count }, (_, i) => MIXED[i % MIXED.length]!);
const first = (count: number) => Array.from({ length: count }, (_, i) => i);

/** Every board is whole and in the window, at 1 pixel per cell at least, and covers no other. */
function checkVisible(places: readonly BoardPlace[], boards: readonly BoardSize[], width: number, height: number): void {
  expect(places).toHaveLength(boards.length);
  const boxes = places.map(({ x, y, cell }, i) => ({ left: x, top: y, right: x + boards[i]!.width * cell, bottom: y + boards[i]!.height * cell }));
  // One check for all, because there are thousands of pairs.
  const wrong = boxes.flatMap((a, i) => [
    ...(places[i]!.cell >= 1 && a.left >= 0 && a.top >= 0 && a.right <= width && a.bottom <= height ? [] : [`${i} isn't whole`]),
    ...boxes.slice(0, i).flatMap((b, j) => (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom ? [`${i} covers ${j}`] : [])),
  ]);
  expect(wrong).toEqual([]);
}

describe.each(WINDOWS)("in a window of %i × %i", (width, height) => {
  const at = (boards: BoardSize[], here: number, enlarged: number[]) =>
    placeBoards({ width, height, boards, local: first(here), captions: true, enlarged: new Set(enlarged) });

  test.each([[3, 1], [4, 1], [5, 2], [8, 1], [8, 4], [16, 1], [30, 1], [50, 1], [99, 1], [99, 2], [99, 8]])("%i players, %i here: a target and an attacker are larger, and everyone stays visible", (players, here) => {
    const boards = Array<BoardSize>(players).fill(TETRA);
    for (const enlarged of players === 3 ? [[1], [2]] : [[here], [players - 1], [here, players - 1], [here, here + 1]]) {
      const places = at(boards, here, enlarged);
      checkVisible(places, boards, width, height);
      const others = first(players).filter((seat) => seat >= here && !enlarged.includes(seat));
      if (others.length === 0) continue;
      const largest = Math.max(...others.map((seat) => places[seat]!.cell));
      for (const seat of enlarged) expect(places[seat]!.cell, `seat ${seat} of ${enlarged}`).toBeGreaterThan(largest);
      const own = Math.min(...first(here).map((seat) => places[seat]!.cell));
      expect(own).toBeGreaterThanOrEqual(places[enlarged[0]!]!.cell);
    }
  });

  test("with any number of players and of attackers, nobody is hidden and nobody changes places", () => {
    for (const players of [3, 4, 7, 8, 13, 24, 48, 77, 99]) {
      const boards = sizes(players);
      const plain = at(boards, 1, []);
      for (const count of [1, 2, 5, Math.floor(players / 2), players - 1]) {
        const enlarged = first(players).filter((seat) => seat > 0 && (seat * 7) % players < count);
        const places = at(boards, 1, enlarged);
        checkVisible(places, boards, width, height);
        const order = (all: readonly BoardPlace[]) => first(players).slice(1).sort((a, b) => Math.round(all[a]!.slot.y - all[b]!.slot.y) || all[a]!.slot.x - all[b]!.slot.x);
        expect(order(places)).toEqual(order(plain));
        first(players).forEach((seat) => {
          const [before, after] = [plain[seat]!, places[seat]!];
          // Names stay, with room to be read.
          if (before.caption) expect(after.caption?.width).toBeGreaterThanOrEqual(Math.min(before.slot.width, 90));
        });
      }
    }
  });

  test("every opponent can be reached from every other, step by step, and found under the pointer", () => {
    for (const players of [3, 4, 8, 23, 99]) {
      const places = at(sizes(players), 1, [2]);
      // Some are out.
      const among = first(players).filter((seat) => seat > 0 && (players < 23 || seat % 5 > 0));
      for (const start of [among[0]!, among.at(-1)!]) {
        const reached = new Set([start]);
        for (const seat of reached) {
          for (const direction of ["up", "down", "left", "right"] as Direction[]) {
            const next = seatBeside(places, seat, direction, among);
            if (next >= 0) reached.add(next);
          }
        }
        expect([...reached].sort((a, b) => a - b)).toEqual(among);
      }
      for (const seat of first(players)) {
        const { x, y, cell } = places[seat]!;
        expect(seatAt(places, x + cell, y + cell)).toBe(seat);
      }
    }
    expect(seatAt(at(sizes(4), 1, []), -5, 10)).toBe(-1);
  });
});

test("two players stay equal, whoever is the target", () => {
  const [a, b] = placeBoards({ width: 1280, height: 800, boards: [TETRA, TETRA], local: [0], captions: true, enlarged: new Set([1]) });
  expect(a!.cell).toBe(b!.cell);
});
