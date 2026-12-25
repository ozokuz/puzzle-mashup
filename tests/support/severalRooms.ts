import { expect } from "vitest";
import { createSeatCpu } from "../../src/core/cpu/cpuPlayer";
import type { CpuLevel } from "../../src/core/cpu/levels";
import { matchSetupOf } from "../../src/core/room/lobby";
import { currentRound } from "../../src/core/room/series";
import type { OnlineRoom } from "../../src/net/room";
import { Button } from "./drive";
import { RoomTable } from "./online";
import { GOOD } from "./severalGuests";

/** What everyone in the room must see alike. */
export function shared({ state }: Pick<OnlineRoom, "state">) {
  const { phase, lobby, series, round, pausedBy, interruption, absent, outOfMatch } = state!;
  return {
    phase, setup: lobby.setup, ready: lobby.seats.map((seat) => seat.ready), names: lobby.seats.map((seat) => seat.player.name), series, round,
    pausedBy, interruption, absent, outOfMatch,
  };
}
export function expectSameRoom(table: RoomTable): void {
  for (const [i, guest] of table.guests.entries()) expect(shared(guest), `guest ${i + 1}`).toEqual(shared(table.host));
}
export const kinds = ({ state }: Pick<OnlineRoom, "state">) => state!.lobby.seats.map((seat) => seat.player.kind);

/** The host, a guest with two players, and a guest with one. */
export function threeComputers(setup = {}, quality: ConstructorParameters<typeof RoomTable>[1] = GOOD) {
  const table = new RoomTable(setup, quality);
  const first = table.join();
  table.wait(40);
  first.guest.act({ type: "addSeat", level: null });
  table.wait(40);
  const second = table.join();
  table.wait(40);
  return { table, first, second };
}
export function start(table: RoomTable): void {
  table.ready();
  table.host.act({ type: "startMatch" });
}
/** Everyone at rest for a while. */
export function run(table: RoomTable, ticks: number): void {
  let i = 0;
  table.play(Array(99).fill(() => 0), () => i++ >= ticks);
}

/** A CPU for every seat of the round, on its owner's computer. Their boards are filled one after another in this order. Whoever isn't named plays on. */
export function roundCpus(table: RoomTable, order: readonly number[], level: CpuLevel = 4): (() => number)[] {
  const { lobby, series } = table.host.state;
  const { players, seed } = currentRound(series!);
  const setup = matchSetupOf(lobby, players);
  return players.map((seat, i) => {
    const { player } = lobby.setup.seats[seat]!;
    const room = player.kind === "person" && player.computer > 0 ? table.guests[player.computer - 1]! : table.host;
    const cpu = createSeatCpu(setup.seats[i]!, level, seed, i);
    const falls = order.indexOf(seat);
    return () => {
      const { frame } = room;
      if (falls >= 0 && frame >= 300 + 240 * falls) return frame % 2 === 0 ? Button.HardDrop | Button.Raise : 0;
      return cpu.buttons(room.views()[i]!);
    };
  });
}

/** Plays a round to its end with `roundCpus`. */
export function playRound(table: RoomTable, order: readonly number[]): void {
  table.play(roundCpus(table, order), () => [table.host, ...table.guests].every((room) => room.state!.phase !== "playing"));
}
