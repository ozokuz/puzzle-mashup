import { expect, test } from "vitest";
import { PLANS } from "../../tools/playtest/plans";
import { checkFrame } from "../../tools/playtest/invariants";
import { playRoom, TROUBLES } from "../../tools/playtest/playRoom";
import { ROUND_LIMIT_FRAMES } from "../../tools/playtest/playRound";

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

// Its first round ended while one guest's connection was lost. The guest never came back, and the second round waited for ever.
test("a guest who is lost at the end of a round comes back in the next one, which waits for them", () => {
  const plan = PLANS["step-8-matches"]!().find(({ name }) => name === "match, 3 players every 120 s, online, poor link, pauses for lost players")!;
  const result = playRoom(plan, plan.room!, 8_200_003, ROUND_LIMIT_FRAMES, checkFrame);
  expect(result.problem?.message).toBeUndefined();
  expect(result.outcome).toBe("finished");
}, 60_000);
