import { expect } from "vitest";
import type { LobbySetup } from "../../src/core/room/lobby";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import type { HostRoom } from "../../src/net/hostRoom";
import { isPaused } from "../../src/net/room";
import type { LinkQuality } from "../../src/net/simulatedLink";
import type { RoomTable } from "./online";
import { GOOD, modern } from "./severalGuests";
import { roundCpus, shared, start, threeComputers } from "./severalRooms";

/**
 * A match that has gone on for `ticks`. The host has seat 0, the first guest seats 1 and 2 and the second one seat 3,
 * all on different games.
 */
export function midMatch(setup: Partial<LobbySetup> = {}, { quality = GOOD, ticks = 300 }: { quality?: LinkQuality; ticks?: number } = {}) {
  const room = threeComputers({ scoring: { ...DEFAULT_SCORING, rounds: 2, tie: "shared" }, ...setup }, quality);
  const { table, first, second } = room;
  first.guest.act({ type: "choose", seat: 1, board: modern("blob") });
  first.guest.act({ type: "choose", seat: 2, board: modern("panel") });
  second.guest.act({ type: "choose", seat: 3, board: modern("capsule") });
  table.wait(60);
  start(table);
  const buttons = roundCpus(table, []);
  const play = (count: number) => {
    let i = 0;
    table.play(buttons, () => i++ >= count);
  };
  play(ticks);
  return { ...room, play };
}

/** Everyone who is connected sees the same room, and the same boards too unless they are being played right now. */
export function expectAlike(table: RoomTable): void {
  for (const [i, guest] of table.guests.entries()) {
    if (!guest.state || guest.state.cutOff || guest["ended"]) continue;
    expect(shared(guest), `guest ${i + 1}`).toEqual(shared(table.host));
    if (guest.state.phase === "lobby" || (guest.state.phase === "playing" && !isPaused(guest.state))) continue;
    expect(guest.views(), `guest ${i + 1}`).toEqual(table.host.views());
    expect(guest.targeting?.targets, `guest ${i + 1}`).toEqual(table.host.targeting?.targets);
  }
}

/** The finishing groups of the latest round, by seat of the lobby. */
export const lastFinish = (table: RoomTable) => table.host.state.series!.rounds.at(-1)!.finish;
/** On which frame a seat of the round fell, by computer. -1 if it hasn't. */
export const fellOn = (table: RoomTable, seat: number) =>
  [table.host, ...table.guests].filter((room) => room.state && !room.state.cutOff).map((room) => (room as HostRoom)["play"]!["seats"][seat]!.toppedOutFrame);
