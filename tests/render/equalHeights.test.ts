// GDD 7: in each group, the visible part of every board is equally high whatever its game, floors are level, and nothing around a board covers anything.
import { describe, expect, test } from "vitest";
import { placeBoards, type BoardPlace, type BoardSize, type Box, type SeatBoards } from "../../src/app/render/boardLayout";

const TETRA = { width: 10, height: 22, visibleHeight: 20 };
const BLOB = { width: 6, height: 13, visibleHeight: 12 };
const CAPSULE = { width: 8, height: 18, visibleHeight: 16 };
const PANEL = { width: 6, height: 13, visibleHeight: 12 };
const FUSION = { width: 8, height: 18, visibleHeight: 16 };
const GAMES = [TETRA, BLOB, CAPSULE, PANEL];
const WINDOWS = [[960, 600], [1280, 800], [1920, 1080]] as const;
const PLAYERS = [[1, 1], [2, 0], [2, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7], [8, 0], [8, 1], [8, 2], [8, 3], [8, 8], [16, 8], [99, 0], [99, 1], [99, 8]] as const;
/** Every choice of one or more games. */
const MIXES = Array.from({ length: 15 }, (_, i) => GAMES.filter((_, game) => ((i + 1) >> game) & 1));

const first = (count: number) => Array.from({ length: count }, (_, i) => i);
const mixed = (count: number, games: readonly BoardSize[]) => first(count).map((i): SeatBoards => games[i % games.length]!);
/** Each seat with all of these games, starting with another one, on a turn. */
const swapped = (count: number, games: readonly BoardSize[], turn: number) =>
  first(count).map((seat): SeatBoards => {
    const order = games.map((_, i) => games[(seat + turn + i) % games.length]!);
    return { ...order[0]!, others: order.slice(1) };
  });
const scaleOf = (width: number, height: number) => Math.min(width / 1280, height / 800);
const visible = ({ x, y, cell }: Pick<BoardPlace, "x" | "y" | "cell">, board: BoardSize): Box =>
  ({ x, y: y + (board.height - board.visibleHeight) * cell, width: board.width * cell, height: board.visibleHeight * cell });
const floorOf = (place: BoardPlace, board: BoardSize) => place.y + board.height * place.cell;

/** Less than a row of the smallest cells. Whole cells of some games can't come closer than 8 pixels while boards are under 7 pixels per cell. */
function expectEqual(places: readonly BoardPlace[], boards: readonly BoardSize[], seats: readonly number[], what: string): void {
  if (seats.length === 0) return;
  const heights = seats.map((seat) => visible(places[seat]!, boards[seat]!).height);
  const smallest = Math.min(...seats.map((seat) => places[seat]!.cell));
  const difference = Math.max(...heights) - Math.min(...heights);
  expect(difference, `${what}: ${[...new Set(heights)]}`).toBeLessThan(smallest >= 7 ? smallest : 9);
  for (const seat of seats) expect(Number.isInteger(places[seat]!.cell), what).toBe(true);
  // Everyone in a row stands on the same floor.
  const floors = new Map<number, Set<number>>();
  for (const seat of seats) {
    const top = Math.round(places[seat]!.slot.y);
    floors.set(top, (floors.get(top) ?? new Set()).add(floorOf(places[seat]!, boards[seat]!)));
  }
  for (const row of floors.values()) expect([...row], what).toHaveLength(1);
}

const overlap = (a: Box, b: Box) => a.x < b.x + b.width - 0.01 && b.x < a.x + a.width - 0.01 && a.y < b.y + b.height - 0.01 && b.y < a.y + a.height - 0.01;
const isWithin = (inner: Box, outer: Box) =>
  inner.x >= outer.x - 0.01 && inner.y >= outer.y - 0.01 && inner.x + inner.width <= outer.x + outer.width + 0.01 && inner.y + inner.height <= outer.y + outer.height + 0.01;

/** Everything that is drawn of a seat, by name. */
function partsOf(place: BoardPlace, board: SeatBoards): [string, Box][] {
  const all: [string, Box | null | undefined][] = [
    ["board", { x: place.x, y: place.y, width: board.width * place.cell, height: board.height * place.cell }],
    ["caption", place.caption], ["bar", place.bar?.box], ["rows left over", place.bar?.more], ["next", place.sides?.right],
    ["hold", place.sides && { ...place.sides.left, height: place.sides.left.height - (place.stats && place.stats.isBeside ? place.stats.box.height : 0) }],
    ["numbers", place.stats?.box], ["clock", place.swap?.clock], ["combo", place.swap?.combo],
    ...(place.swap?.others ?? []).flatMap((other, i): [string, Box][] => [[`name ${i}`, other.name], [`other ${i}`, { x: other.x, y: other.y, width: board.others![i]!.width * other.cell, height: board.others![i]!.height * other.cell }]]),
  ];
  return all.filter((part): part is [string, Box] => Boolean(part[1]));
}

function expectApart(places: readonly BoardPlace[], boards: readonly SeatBoards[], what: string): void {
  const wrong = places.flatMap((place, seat) => {
    const parts = partsOf(place, boards[seat]!);
    // The clock for those who only watch is alone above all boards.
    const inside = place.swap && !place.swap.combo ? parts.filter(([name]) => name !== "clock") : parts;
    return inside.flatMap(([name, box], i) => [
      ...(isWithin(box, place.slot) ? [] : [`${seat}: ${name} leaves its slot`]),
      ...inside.slice(0, i).flatMap(([other, second]) => (overlap(box, second) ? [`${seat}: ${name} covers ${other}`] : [])),
    ]);
  });
  expect(wrong, what).toEqual([]);
}

describe.each(WINDOWS)("in a window of %i × %i", (width, height) => {
  const at = (boards: readonly SeatBoards[], here: number, enlarged: readonly number[] = []) =>
    placeBoards({ width, height, boards, local: first(here), captions: true, stats: true, scale: scaleOf(width, height), enlarged: new Set(enlarged) });
  const groups = (players: number, here: number) => (players <= 2 ? [first(players)] : [first(here), first(players).slice(here)]);

  test.each(PLAYERS)("%i players, %i of them here: boards of every mix of games are equally high on level floors, and nothing covers anything", (players, here) => {
    for (const games of [...MIXES, [FUSION]]) {
      const boards = mixed(players, games);
      const what = `${games.map(({ width, visibleHeight }) => `${width}×${visibleHeight}`)}`;
      const places = at(boards, here);
      for (const group of groups(players, here)) expectEqual(places, boards, group, what);
      expectApart(places, boards, what);
    }
  });

  test.each(PLAYERS)("%i players, %i of them here: the same in Swap, and every swap keeps the height and the floor", (players, here) => {
    for (const games of MIXES.filter(({ length }) => length > 1)) {
      const turns = games.map((_, turn) => {
        const boards = swapped(players, games, turn);
        const places = at(boards, here);
        for (const group of groups(players, here)) expectEqual(places, boards, group, `Swap with ${games.length} games`);
        expectApart(places, boards, `Swap with ${games.length} games`);
        return places.map((place, seat) => floorOf(place, boards[seat]!));
      });
      for (const floors of turns) expect(floors).toEqual(turns[0]);
    }
  });

  test.each([[3, 1], [5, 1], [8, 1], [8, 4], [24, 1], [99, 1]])("%i players, %i here: targets and attackers stand out of a grid that is otherwise equal", (players, here) => {
    const boards = mixed(players, GAMES);
    for (const enlarged of [[here], [here, players - 1], [players - 1]]) {
      const places = at(boards, here, enlarged);
      const others = first(players).slice(here).filter((seat) => !enlarged.includes(seat));
      const highest = Math.max(0, ...others.map((seat) => visible(places[seat]!, boards[seat]!).height));
      expectEqual(places, boards, others, `with ${enlarged}`);
      expectApart(places, boards, `with ${enlarged}`);
      if (others.length > 0) for (const seat of enlarged) expect(visible(places[seat]!, boards[seat]!).height).toBeGreaterThan(highest);
    }
  });

  test("a bar stands at the left edge of everyone's board here, and of opponents' boards from 10 pixels per cell on", () => {
    for (const [players, here] of PLAYERS) {
      for (const games of [...MIXES, [FUSION]]) {
        const boards = mixed(players, games);
        at(boards, here).forEach((place, seat) => {
          if (seat >= here && !place.sides && place.cell < 10) return expect(place.bar).toBeNull();
          const board = visible(place, boards[seat]!);
          const { box, more } = place.bar!;
          expect([box.y, box.height]).toEqual([board.y, board.height]);
          expect(board.x - box.x - box.width).toBeGreaterThanOrEqual(3);
          expect(board.x - box.x - box.width).toBeLessThanOrEqual(10);
          expect(box.width).toBeGreaterThanOrEqual(4);
          // Two digits of the smallest text.
          expect(more.height).toBeGreaterThanOrEqual(13);
          expect(more.width, `${players} players, ${here} here`).toBeGreaterThanOrEqual(14);
        });
      }
    }
  });

  test("the numbers are at the lower left beside the bar, wherever they can be read there", () => {
    for (const [players, here] of [[1, 1], [2, 1], [2, 2], [4, 4], [8, 1], [8, 8]] as const) {
      const boards = mixed(players, GAMES);
      const places = at(boards, here);
      for (const seat of first(here)) {
        const { stats, bar } = places[seat]!;
        expect(stats!.isBeside, `${players} players, ${here} here`).toBe(true);
        expect(stats!.box.x + stats!.box.width).toBeLessThanOrEqual(bar!.box.x);
        expect(stats!.box.y + stats!.box.height).toBe(floorOf(places[seat]!, boards[seat]!));
        expect(stats!.box.width).toBeGreaterThanOrEqual(38);
      }
      for (const place of places.slice(here)) expect(place.stats).toBeNull();
    }
  });
});

test("Hold and Next are level with the top of the board", () => {
  const boards = [TETRA, BLOB];
  placeBoards({ width: 1920, height: 1080, boards, local: [0], captions: true, stats: true, scale: 1.35 }).forEach((place, seat) => {
    const top = visible(place, boards[seat]!).y;
    expect([place.sides!.left.y, place.sides!.right.y]).toEqual([top, top]);
  });
});
