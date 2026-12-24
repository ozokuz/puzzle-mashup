import { expect, test } from "vitest";
import { createStream, nextInt } from "../../src/core/random";
import { expectAlike } from "./midMatch";
import type { RoomTable } from "./online";
import { GOOD, POOR } from "./severalGuests";
import { roundCpus, run } from "./severalRooms";
import { gameSets } from "./swap";
import { crossing, expectNoRepairs, expectSameCopies, roundOf, swapMidMatch } from "./swapRooms";

const PARTS = 2;
const LINKS = [["good", GOOD], ["poor", POOR]] as const;

export function endRound(table: RoomTable, order: number[]): void {
  table.play(roundCpus(table, order), () => [table.host, ...table.guests].every((room) => room["ended" as never] || room.state!.phase !== "playing"));
  run(table, 100);
}

/** Files in tests/net/swap take a part each, so that they run side by side. */
export function testAway(part: number): void {
  const sets = gameSets().map((games, i) => [games.join(" + "), i] as const).filter(([, i]) => i % PARTS === part);

  test.each(sets)("%s: a guest is back with garbage on its way across a swap, and others begin to watch", (_name, i) => {
    const { table, first, second, play } = swapMidMatch(i, {}, { quality: i % 4 < 2 ? POOR : GOOD });
    for (let ticks = 0; !crossing(table, [1, 2]); ticks++) {
      expect(ticks, "garbage never crossed a swap").toBeLessThan(3000);
      play(1);
    }
    first.cut();
    // What they come back to is what the host has sent, on top of boards of which most aren't active.
    expect(crossing(table, [1, 2])).toBe(true);
    play(200);
    const watchers = [table.join({ watches: true })];
    // After 5 seconds play waits for the host, so everything on its way arrives before it goes on.
    play(120);
    first.back();
    play(150);
    expect(table.host.state).toMatchObject({ phase: "playing", absent: [], interruption: { needsHost: true, countdown: null } });
    expectAlike(table);
    expectSameCopies(table);
    table.host.act({ type: "resume" });
    play(400);
    expect(table.host.state.interruption).toBeNull();
    watchers.push(table.join({ watches: true }));
    play(100);
    endRound(table, [3, 1, 2]);
    expectAlike(table);
    expectSameCopies(table);
    expectNoRepairs(table);
    for (const { guest, ended } of [first, second, ...watchers]) {
      expect(ended).toEqual([]);
      expect(guest.views()).toEqual(table.host.views());
    }
  });

  test.each(LINKS)(`breaks at any time over %s links leave all computers alike to the end of the match, part ${part + 1}`, (_name, quality) => {
    const { table, first, second } = swapMidMatch(gameSets().length - 1 - part, {}, { quality });
    const random = createStream(part + 1);
    const guests = [first, second];
    const away = [0, 0];
    const isOver = () => [table.host, first.guest, second.guest].every(({ state }) => state!.phase === "matchOver" && !state!.cutOff) && table.host.state.absent.length === 0;
    while (!isOver()) {
      const { round } = table.host.state;
      let waited = 0;
      table.play(roundCpus(table, [3, 1, 2], 4), () => {
        guests.forEach((guest, i) => {
          if (away[i]! > 0) {
            if (--away[i]! === 0) guest.back();
          } else if (nextInt(random, 300) === 0) {
            if (nextInt(random, 3) === 0) guest.silence(true);
            else guest.cut();
            away[i] = 1 + nextInt(random, 300);
          }
        });
        const { interruption, phase } = table.host.state;
        if (interruption?.needsHost) table.host.act({ type: "resume" });
        if (phase === "roundOver" && ++waited > 100) table.host.act({ type: "nextRound" });
        return table.host.state.round !== round || isOver();
      });
    }
    guests.forEach((guest, i) => away[i]! > 0 && guest.back());
    run(table, 300);
    expect([...first.ended, ...second.ended]).toEqual([]);
    expect(first.cutOffs() + second.cutOffs()).toBeGreaterThan(5);
    expectAlike(table);
    expectSameCopies(table);
    expectNoRepairs(table);
    expect(roundOf(table).result).toEqual(roundOf(table, 0).result);
  });
}
