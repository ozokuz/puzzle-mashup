// How much each guest's connection has to carry. `BANDWIDTH_SECONDS=60` measures for longer, and `--silent=false` prints the numbers.
import { describe, expect, test } from "vitest";
import { OnlineTable } from "../../support/online";
import { GOOD, modern, setupOf } from "../../support/severalGuests";

const SECONDS = Number(process.env.BANDWIDTH_SECONDS ?? 8);
const GAMES = ["tetra", "blob", "capsule", "panel"] as const;
/** What WebSocket, TCP and IPv4 add to a message that has a packet of its own. */
const HEADERS = 44;

/** Guest 1 has one player, and so has guest 2. The others share the rest, up to eight to a computer, which changes nothing for guest 1. */
function ownersOf(players: number): number[] {
  return Array.from({ length: players }, (_, seat) => (seat < 3 ? seat : players <= 8 ? seat : 3 + Math.floor((seat - 3) / 8)));
}

/** Seconds of the round in one test, because 99 players take long on a busy machine. */
const STRETCH = 2;

describe.each([[8, 12, 9], [99, 60, 9]])("%i players", (players, mostDown, mostUp) => {
  const online = new OnlineTable(setupOf(...Array.from({ length: players }, (_, seat) => modern(GAMES[seat % 4]!))), 3, GOOD, ownersOf(players));
  // The strongest CPUs press more than people do, and they attack from the start.
  const buttons = online.cpus(...Array<5>(players).fill(5));
  const guest = online.traffic[1]!;
  const downs: number[] = [];
  let before = { ...guest };

  // The tests are one round, in this order.
  test.each(Array.from({ length: Math.ceil(SECONDS / STRETCH) }, (_, i) => i * STRETCH))("play on from second %i", (from) => {
    expect(downs).toHaveLength(from);
    for (let second = from; second < Math.min(SECONDS, from + STRETCH); second++) {
      for (let i = 0; i < 60; i++) online.tick(buttons);
      downs.push(guest.down - before.down + (guest.messages - before.messages) * HEADERS);
      before = { ...guest };
    }
  });

  test(`a guest gets at most ${mostDown} kB per second, and sends at most ${mostUp}`, () => {
    expect(downs).toHaveLength(SECONDS);
    const sends = online.sent[1]!.length;
    const kB = (bytes: number) => Math.round(bytes / 100) / 10;
    const down = (guest.down + guest.messages * HEADERS) / SECONDS;
    const up = (guest.up + sends * HEADERS) / SECONDS;
    const alive = online.rounds[0]!.views().filter((view) => view.alive).length;
    console.log(`${players} players for ${SECONDS} s (${alive} left): a guest gets ${kB(down)} kB/s in ${Math.round(guest.messages / SECONDS)} messages/s, ` +
      `${kB(Math.max(...downs))} in the worst second, ${kB(guest.down / SECONDS)} without headers. It sends ${kB(up)} kB/s in ${Math.round(sends / SECONDS)} messages/s. ` +
      `A host of ${players - 1} such guests sends ${kB(down * (players - 1))} kB/s.`);
    expect(kB(down)).toBeLessThanOrEqual(mostDown);
    expect(kB(up)).toBeLessThanOrEqual(mostUp);
  });
});
