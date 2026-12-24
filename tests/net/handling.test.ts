// Issue #88: every seat plays with its own player's handling, on every computer in the room.
import { expect, test } from "vitest";
import { DEFAULT_HANDLING, type Handling } from "../../src/core/handling";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import { Button } from "../support/drive";
import { RoomTable } from "../support/online";

const FAST: Handling = { arr: 0, das: 10, dcd: 5, sdf: "instant", guardHardDrop: false, cancelDas: true, preferSoftDrop: false };
const SLOW: Handling = { ...DEFAULT_HANDLING, arr: 50, das: 200 };
const ODD: Handling = { ...DEFAULT_HANDLING, arr: 13, das: 77 };

const HOLD = [() => Button.Right, () => Button.Right, () => Button.Right, () => 0];

/** The host, a guest with two players, and a CPU. */
function room() {
  const table = new RoomTable({ scoring: { ...DEFAULT_SCORING, mode: "firstTo", wins: 2 } }, { delay: 2, jitter: 1 });
  const joined = table.join();
  table.wait(20);
  joined.guest.act({ type: "addSeat", level: null });
  table.wait(20);
  table.host.act({ type: "addSeat", level: 1 });
  table.wait(20);
  table.host.setHandling([SLOW]);
  joined.guest.setHandling([FAST, ODD]);
  table.wait(20);
  return { table, ...joined };
}

function start(table: RoomTable): void {
  table.ready();
  table.host.act({ type: "startMatch" });
  table.wait(20);
  expect(table.host.state.phase).toBe("playing");
}

/** Everyone but the CPU drops one piece on another until they are out. */
function playOut(table: RoomTable): void {
  let asked = 0;
  table.play(HOLD.map(() => () => (asked++ % 14 < 7 ? Button.HardDrop : 0)), () => table.host.state.phase !== "playing");
  table.wait(20);
}

const everyone = (table: RoomTable) => [table.host, ...table.guests].map(({ state }) => state!.handling);

test("each player's own reaches every computer with the match, and a CPU has none", () => {
  const { table } = room();
  start(table);
  expect(everyone(table)).toEqual(Array(2).fill([SLOW, FAST, ODD, null]));
  // On its second frame, only the guest's first player is at the wall already.
  const column = (seat: number) => Math.max(...table.host.views()[seat]!.falling.map(({ x }) => x));
  table.play(HOLD, () => column(1) === 9);
  expect(Math.max(column(0), column(2))).toBeLessThan(9);
  table.play(HOLD.map(() => () => 0), () => table.host.frame >= 200);
  table.wait(40);
  expect(table.guests[0]!["play"]!.desyncs).toEqual([]);
  expect(table.host["play"]!.desyncs).toEqual([]);
});

test("the one at the start of the match counts until its end, and a change in between counts for the next match", () => {
  const { table, guest } = room();
  table.ready();
  guest.setHandling([ODD, ODD]);
  table.wait(20);
  expect(table.host.state.lobby.seats.every(({ ready }) => ready), "nobody has to get ready again").toBe(true);
  table.host.act({ type: "startMatch" });
  table.wait(20);
  expect(everyone(table)).toEqual(Array(2).fill([SLOW, ODD, ODD, null]));
  guest.setHandling([FAST, FAST]);
  table.host.setHandling([FAST]);
  playOut(table);
  table.host.act({ type: "nextRound" });
  table.wait(20);
  expect(table.host.state).toMatchObject({ phase: "playing", round: 2 });
  expect(everyone(table), "the next round").toEqual(Array(2).fill([SLOW, ODD, ODD, null]));
  playOut(table);
  expect(table.host.state.phase).toBe("matchOver");
  expect(everyone(table)).toEqual(Array(2).fill([SLOW, ODD, ODD, null]));
  table.host.act({ type: "startMatch" });
  table.wait(20);
  expect(everyone(table)).toEqual(Array(2).fill([FAST, FAST, FAST, null]));
});

test("whoever comes in late or comes back plays by the same handling", () => {
  const { table, guest, cut, back } = room();
  start(table);
  table.play(HOLD, () => table.host.frame >= 30);
  table.join({ watches: true });
  table.play(HOLD, () => table.guests[1]!.state !== null);
  expect(table.guests[1]!.state!.handling).toEqual([SLOW, FAST, ODD, null]);
  cut();
  guest.setHandling([SLOW, SLOW]);
  table.wait(10);
  back();
  table.play(HOLD, () => !guest.state!.cutOff && table.host.state.interruption === null);
  expect(guest.state!.handling).toEqual([SLOW, FAST, ODD, null]);
  playOut(table);
  table.host.act({ type: "nextRound" });
  table.wait(20);
  playOut(table);
  table.host.act({ type: "startMatch" });
  table.wait(20);
  expect(guest.state!.handling, "changed while the connection was gone").toEqual([SLOW, SLOW, SLOW, null]);
});

test("a player whose computer said nothing has the defaults", () => {
  const table = new RoomTable();
  table.join();
  table.wait(5);
  start(table);
  expect(everyone(table)).toEqual(Array(2).fill([DEFAULT_HANDLING, DEFAULT_HANDLING]));
});

test("a guest who sends a handling that no game has is put out", () => {
  const bad: unknown[] = [null, {}, [null], [{ ...FAST, arr: 0.5 }], [{ ...FAST, das: 0 }], [{ ...FAST, sdf: 1000 }], [{ ...FAST, more: 1 }], Array(9).fill(FAST)];
  for (const handling of bad) {
    const table = new RoomTable();
    table.join().raw.send(JSON.stringify({ type: "handling", handling }));
    table.wait(5);
    expect(table.host.state.notice, JSON.stringify(handling)).toMatchObject({ what: "broke" });
  }
});

test("a guest doesn't start a round with a handling that no game has, or for other seats", () => {
  for (const handling of [[FAST], [FAST, { ...FAST, arr: 1.5 }], undefined, [FAST, FAST, FAST]]) {
    const table = new RoomTable();
    const { ended } = table.join();
    table.wait(5);
    const [, link] = [...table.host["guests"].values()].map((member) => member.link!).entries().next().value!;
    link.send(JSON.stringify({ type: "round", round: 1, matchSeed: 1, number: 1, handling }));
    table.wait(5);
    expect(ended).toEqual(["hostBroke"]);
  }
});
