// Focus stays on the same player when others join or leave, though everyone is named after their place in the list.
import { expect, test } from "vitest";
import type { SeatPlayer } from "../../src/core/room/lobby";
import { SeatIds } from "../../src/app/ui/seatIds";

const person = (computer: number, localPlayer = 0): SeatPlayer => ({ kind: "person", computer, localPlayer });
const cpu: SeatPlayer = { kind: "cpu", level: 3 };

/** Follows the player at `seat` through these lists, and says where they are in the last one. */
function follow(seat: number, first: SeatPlayer[], ...later: SeatPlayer[][]): number | null {
  let seats = first.map((player) => ({ player }));
  const ids = new SeatIds(() => seats);
  const id = ids.all[seat]!;
  for (const players of later) {
    seats = players.map((player) => ({ player }));
    ids.all;
  }
  return ids.seatOf(id);
}

test("a person is followed when someone above leaves or someone else joins", () => {
  expect(follow(2, [person(0), person(1), person(2)], [person(0), person(2)])).toBe(1);
  expect(follow(1, [person(0), person(1)], [person(0), person(1), person(2)])).toBe(1);
});

test("a CPU is followed among other CPUs when people leave", () => {
  expect(follow(3, [person(0), person(1), cpu, cpu, cpu], [person(0), cpu, cpu, cpu])).toBe(2);
  expect(follow(4, [person(0), cpu, person(1), person(1, 1), cpu], [person(0), cpu, cpu])).toBe(2);
});

test("a seat stays the same one when a person makes way for a CPU, or the other way round", () => {
  expect(follow(1, [person(0), person(0, 1), cpu], [person(0), cpu, cpu])).toBe(1);
  expect(follow(2, [person(0), person(0, 1), cpu], [person(0), cpu, cpu])).toBe(2);
  expect(follow(2, [person(0), cpu, cpu], [person(0), person(0, 1), cpu])).toBe(2);
});

test("someone who is gone has no seat, and whoever moves up is somebody else", () => {
  expect(follow(1, [person(0), person(1), person(2)], [person(0), person(2)])).toBeNull();
  expect(follow(2, [person(0), cpu, cpu], [person(0), cpu])).toBeNull();
});

test("one person leaves as another joins", () => {
  expect(follow(2, [person(0), person(1), person(2)], [person(0), person(2), person(3)])).toBe(1);
  expect(follow(1, [person(0), person(1), person(2)], [person(0), person(2), person(3)])).toBeNull();
});
