import { expect, test } from "vitest";
import { leadersAndOwn } from "../../src/app/ui/standings";

/** Seat 0 is first, seat 1 second and so on. */
const ranked = (players: number) => Array.from({ length: players }, (_, seat) => ({ seat, place: seat + 1, last: 0, total: 0 }));
const seatsShown = (players: number, own: number[]) => leadersAndOwn(ranked(players), own).map(({ seat }) => seat);

test("after a round, everyone is in the panel while there is room", () => {
  expect(seatsShown(2, [0, 1])).toEqual([0, 1]);
  expect(seatsShown(10, [9])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("in a large match, the panel has the leaders and everyone here, best first", () => {
  expect(seatsShown(99, [40])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 40]);
  // Somebody here who leads takes no other leader's row.
  expect(seatsShown(99, [98, 3])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 98]);
  expect(seatsShown(99, [])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(seatsShown(99, [20, 30, 40, 50, 60, 70, 80, 90])).toEqual([0, 1, 20, 30, 40, 50, 60, 70, 80, 90]);
});
