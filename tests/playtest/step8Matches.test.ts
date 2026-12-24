import { expect, test } from "vitest";
import { PLANS } from "../../tools/playtest/plans";
import { TROUBLES } from "../../tools/playtest/playRoom";

test("Swap matches cover 3 to 99 players and every interval in rooms with every trouble, and tiebreaks", () => {
  const plan = PLANS["step-8-matches"]!();
  const rooms = plan.filter(({ room }) => room);
  expect(new Set(plan.map(({ name }) => name)).size).toBe(plan.length);
  expect([...new Set(rooms.map(({ players }) => players.length))].sort((a, b) => a - b)).toEqual([3, 8, 99]);
  expect(new Set(rooms.map(({ match }) => match.swapFrames)).size).toBe(3);
  for (const { room, players } of rooms) {
    expect(room!.trouble).toEqual(TROUBLES);
    expect(room!.hostPeople + room!.guests.reduce((sum, { people }) => sum + people, 0)).toBeLessThanOrEqual(players.length);
  }
  expect(plan.every(({ scoring }) => scoring)).toBe(true);
  expect(plan.some(({ room }) => !room)).toBe(true);
});
