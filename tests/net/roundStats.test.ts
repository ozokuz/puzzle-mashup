// #89: the HUD's numbers online. Every computer has the same for a board, and repairs and lost connections change none of them.
import { describe, expect, test } from "vitest";
import { createMatch } from "../../src/core/match";
import { Button } from "../support/drive";
import { OnlineTable, type Buttons } from "../support/online";
import { GOOD, MIXED, nothing, OWNERS, POOR, quadAt, setupOf } from "../support/severalGuests";
import { roundCpus, start, threeComputers } from "../support/severalRooms";
import { game, swapSetup } from "../support/swap";
import { EMPTY_TETRA, QUAD } from "../support/versus";

/** What the messages say about garbage, by sender. */
const sentBy = (online: OnlineTable, seat: number) =>
  online.garbage().filter(({ from }) => from === seat).reduce((sum, { units }) => sum + units, 0);

function halt(online: OnlineTable, buttons: Buttons[]): void {
  for (const round of online.rounds) round.paused = true;
  online.drain(buttons);
}

function expectSameStats(online: OnlineTable): void {
  for (const [seat] of online.owners.entries()) {
    const seen = online.rounds.map((round) => round.stats(seat));
    for (const stats of seen) expect(stats, `seat ${seat}`).toEqual(seen[0]);
    const { apm } = seen[0]!;
    expect((apm / 3600) * online.rounds[0]!.framesPlayed(seat) * 6, `sent by seat ${seat}`).toBeCloseTo(sentBy(online, seat));
  }
}

describe.each([["good", GOOD], ["poor", POOR]] as const)("over %s links", (_name, quality) => {
  test("all computers count alike, with every game on the table", () => {
    const online = new OnlineTable(MIXED, 3, quality, OWNERS, 1);
    const cpus = online.cpus(5, 5, 5, 5, 5);
    for (let i = 0; i < 1500; i++) online.tick(cpus);
    halt(online, cpus);
    expect(online.count(0, "garbageSent")).toBeGreaterThan(0);
    expectSameStats(online);
  });

  test("also in Swap", () => {
    const boards = [game("tetra"), game("panel")];
    const online = new OnlineTable(swapSetup([boards, [game("panel"), game("blob")]], 300), 3, quality, [0, 1]);
    const cpus = online.cpus(5, 5);
    for (let i = 0; i < 1500; i++) online.tick(cpus);
    halt(online, cpus);
    expectSameStats(online);
  });

  test("a repaired board counts what really happened, once", () => {
    for (const computer of [0, 1]) {
      const online = new OnlineTable(setupOf(QUAD, EMPTY_TETRA), 1, quality, [1, 0]);
      const drops: Buttons = (frame) => (frame < 60 ? quadAt(20)(frame) : frame % 100 === 0 && frame < 400 ? Button.HardDrop : 0);
      const buttons = [drops, nothing];
      for (let i = 0; i < 90; i++) online.tick(buttons);
      online.corrupt(computer, 0);
      for (let i = 0; i < 500; i++) online.tick(buttons);
      expect(online.repaired()).toContain(0);
      halt(online, buttons);
      expectSameStats(online);
      const alone = createMatch(setupOf(QUAD, EMPTY_TETRA), 1);
      while (alone.roundFrame < online.rounds[0]!.framesPlayed(0)) alone.step([drops(alone.roundFrame), 0]);
      expect(online.rounds[1]!.stats(0)).toEqual(alone.stats(0));
      expect(alone.stats(0).apm).toBeGreaterThan(0);
    }
  });

  test("a computer that lost its connection comes back to the same numbers", () => {
    const { table, first } = threeComputers({}, quality);
    start(table);
    const cpus = roundCpus(table, []);
    const play = (ticks: number) => {
      let i = 0;
      table.play(cpus, () => i++ >= ticks);
    };
    play(900);
    first.cut();
    play(60);
    first.back();
    play(900);
    const rounds = [table.host["play"]!, ...table.guests.map((guest) => guest["play"]!)];
    for (const round of rounds) round.paused = true;
    play(200);
    for (const seat of table.host.state.lobby.seats.keys()) {
      for (const round of rounds) expect(round.stats(seat), `seat ${seat}`).toEqual(rounds[0]!.stats(seat));
    }
    expect(rounds[0]!.stats(1).pace).toBeGreaterThan(0);
    // Only those who play here get a HUD.
    expect(first.guest.stats().map((stats) => stats !== null)).toEqual([false, true, true, false]);
  });
});
