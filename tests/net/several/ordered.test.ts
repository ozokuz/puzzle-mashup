// GDD 5.4 and 9.2: an ordered elimination comes on the same frame on every computer.
import { describe, expect, test } from "vitest";
import type { LinkQuality } from "../../../src/net/simulatedLink";
import { OnlineTable } from "../../support/online";
import { endingFrom, GOOD, MIXED, OWNERS, POOR } from "../../support/severalGuests";

const LINKS: [string, LinkQuality][] = [["good", GOOD], ["poor", POOR]];
/** Guest 1 has seats 1 and 2, guest 2 seat 3 and guest 3 seat 4. */
const fallen = (table: OnlineTable, seat: number) => table.rounds.map((round) => round["seats"][seat]!.toppedOutFrame);

/** Plays until `lost` is gone, whose copy is left out of everything from then on. */
function lose(quality: LinkQuality, lost: number, seed = 4) {
  const table = new OnlineTable(MIXED, seed, quality, OWNERS);
  const buttons = endingFrom(1200, table.cpus(4, 4, 4, 4, 4));
  const here = [0, 1, 2, 3].filter((computer) => computer !== lost);
  for (let i = 0; i < 700; i++) table.tick(buttons);
  table.rounds[0]!.setAway(lost);
  const round = table.rounds[lost]!;
  round.receive = () => true;
  table["links"][lost - 1]!.ends[0].onMessage = () => {};
  const go = (ticks: number) => {
    for (let i = 0; i < ticks; i++) table.tick(buttons, here);
  };
  const finish = () => {
    for (let i = 0; !here.every((computer) => table.rounds[computer]!.winners); i++) {
      if (i > 20_000) throw new Error("It never ended");
      go(1);
    }
    go(200);
  };
  const expectSame = () => {
    const [host, ...others] = here.map((computer) => ({ result: table.rounds[computer]!.result, boards: table.boards()[computer], targets: table.rounds[computer]!.targeting }));
    for (const other of others) expect(other).toEqual(host);
    expect(table.rounds.flatMap((own) => own.desyncs)).toEqual([]);
  };
  return { table, host: table.rounds[0]!, go, finish, expectSame, here };
}

describe.each(LINKS)("over %s links", (_name, quality) => {
  test("players lost together fall together, on the frame after their last, and the round goes on", () => {
    const { table, host, go, finish, expectSame, here } = lose(quality, 1);
    const last = host.framesPlayed(1);
    go(100);
    host.eliminate([1, 2]);
    go(60);
    for (const seat of [1, 2]) for (const computer of here) expect(fallen(table, seat)[computer]).toBe(last);
    expect(host.winners).toBeNull();
    expect(host.frame).toBeGreaterThan(last + 100);
    finish();
    expectSame();
    expect(host.result.at(-1)).toEqual([1, 2]);
  });

  test("one at a time, each has a position of its own", () => {
    const { table, host, go, finish, expectSame, here } = lose(quality, 1);
    go(20);
    host.eliminate([2], true);
    go(20);
    host.eliminate([1], true);
    go(60);
    for (const computer of here) expect(fallen(table, 1)[computer]).toBe(fallen(table, 2)[computer]! + 1);
    finish();
    expectSame();
    expect(host.result.slice(-2)).toEqual([[1], [2]]);
  });
});
