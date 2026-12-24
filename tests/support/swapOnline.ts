import { describe, expect, test } from "vitest";
import type { GameMode } from "../../src/core/gameModes";
import type { CpuLevel } from "../../src/core/cpu/levels";
import type { LinkQuality } from "../../src/net/simulatedLink";
import { OnlineTable } from "./online";
import { endingFrom, expectAgreement, GOOD, OWNERS, POOR } from "./severalGuests";
import { boardsFor, gameSets, swapSetup } from "./swap";

/** Short, so that every board comes back several times and garbage is often on its way during a swap. */
const INTERVAL = 200;
const PARTS = 6;

/** Five players with the same games, each in another order and with other presets. A fourth guest only watches. */
export const swapTable = (games: readonly GameMode[], seed: number, quality: LinkQuality | readonly LinkQuality[], interval = INTERVAL) =>
  new OnlineTable(swapSetup(OWNERS.map((_, seat) => boardsFor(games, seat)), interval), seed, quality, OWNERS, 1);

export const levels = (level: CpuLevel) => OWNERS.map(() => level);

/** The seats whose waiting garbage was sent for another board than the one active now, at one computer. */
export const crossedAt = (online: OnlineTable, computer: number): number[] =>
  online.rounds[computer]!["seats"].flatMap(({ waiting, swap }, seat) => (waiting.some(({ units, forBoard }) => units > 0 && forBoard !== swap!.active) ? [seat] : []));

/** Every set of games. Files in tests/net/swap take a part each, so that they run side by side. */
export function testOnlineSwap(part: number): void {
  const sets = gameSets().map((games, i) => [games.join(" + "), games, i] as const).filter(([, , i]) => i % PARTS === part);

  describe.each(sets)("%s", (_name, games, i) => {
    test.each([["good", GOOD], ["poor", POOR]] as const)("everyone agrees over %s links", (_links, quality) => {
      const online = swapTable(games, 60 + i, quality);
      const cpus = endingFrom(1000, online.cpus(...levels(4)));
      let crossed = 0;
      while (!online.rounds[0]!.winners) {
        online.tick(cpus);
        crossed += crossedAt(online, 0).length;
      }
      online.finish(cpus);
      expect(crossed, "garbage waited through a swap").toBeGreaterThan(0);
      expect(online.desyncs()).toEqual([]);
      expect(online.count(0, "garbageLanded")).toBeGreaterThan(0);
      expectAgreement(online);
    });

    test("damaged copies are repaired, of the active board and of one that was left", () => {
      const computer = i % 5;
      const online = swapTable(games, 80 + i, [POOR, GOOD]);
      const cpus = endingFrom(1000, online.cpus(...levels(4)));
      const run = (ticks: number) => {
        for (let tick = 0; tick < ticks; tick++) online.tick(cpus);
      };
      const [first, second] = [(computer * 2 + 1) % 5, (computer * 2 + 2) % 5];
      run(700);
      online.corrupt(computer, first);
      run(200);
      online.corrupt(computer, second, games.length - 1);
      online.finish(cpus);
      expect(new Set(online.repaired())).toEqual(new Set([first, second]));
      for (const boards of online.boards()) expect(boards).toEqual(online.boards()[0]);
      for (const round of online.rounds) expect(round.result).toEqual(online.rounds[0]!.result);
    });
  });
}
