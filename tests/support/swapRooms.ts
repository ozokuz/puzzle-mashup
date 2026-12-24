import { expect } from "vitest";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import { activeBoard, boardsOf } from "../../src/core/swap";
import type { HostRoom } from "../../src/net/hostRoom";
import type { OnlineRound } from "../../src/net/onlineRound";
import type { LinkQuality } from "../../src/net/simulatedLink";
import { midMatch } from "./midMatch";
import type { RoomTable } from "./online";
import { gameSets } from "./swap";
import { chooseGames } from "./swapLobby";

/** Like `midMatch`, in Swap. */
export function swapMidMatch(set: number, setup: Parameters<typeof midMatch>[0] = {}, options: { quality?: LinkQuality; ticks?: number } = {}) {
  chooseGames(gameSets()[set]!);
  const match = midMatch({ scoring: { ...DEFAULT_SCORING, rounds: 2, tie: "shared" }, ...setup }, options);
  expect(roundOf(match.table)["options"].setup.matchType).toBe("swap");
  return match;
}

export const roundOf = (table: RoomTable, guest?: number): OnlineRound => (guest === undefined ? table.host : (table.guests[guest] as unknown as HostRoom))["play"]!;

/** Garbage on its way to one of these seats that was sent for another board than it will reach, as the host has it. */
export function crossing(table: RoomTable, seats: readonly number[]): boolean {
  const round = roundOf(table);
  const { seats: setups, swapFrames } = round["options"].setup;
  return seats.some((seat) => round["pending"][seat]!.some(({ forBoard, readyFrame }) => activeBoard(swapFrames, boardsOf(setups[seat]!).length, readyFrame!) !== forBoard));
}

/** Nobody's copies ever differed. A repair would hide it. */
export function expectNoRepairs(table: RoomTable): void {
  for (const room of [table.host, ...table.guests] as unknown as HostRoom[]) if (room["play"]) expect(room["play"].desyncs).toEqual([]);
}

/** Every copy of every board, seen and unseen. The computers must be at the same frame. */
export function expectSameCopies(table: RoomTable): void {
  const copies = (round: OnlineRound) => round["seats"].map((_, seat) => round.checksum(seat));
  for (const [i, guest] of table.guests.entries()) {
    if (guest.state && !guest.state.cutOff && !guest["ended"]) expect(copies(roundOf(table, i)), `guest ${i + 1}`).toEqual(copies(roundOf(table)));
  }
}
