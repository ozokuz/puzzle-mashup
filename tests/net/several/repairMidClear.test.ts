// #105: a board that is repaired while something clears goes on clearing in step on both computers.
import { expect, test } from "vitest";
import type { BoardSetup } from "../../../src/core/board";
import { createMatch } from "../../../src/core/match";
import { Button } from "../../support/drive";
import { OnlineTable, type Buttons } from "../../support/online";
import { nothing, setupOf } from "../../support/severalGuests";
import { EMPTY_TETRA, start } from "../../support/versus";

/** Each clears on its first hard drop without an attack, so that an offline match tells what is right. */
const CLEARS: [string, BoardSetup][] = [
  ["tetra", start("tetra", ["#.........", "####..####"], "OTIO")],
  ["blob", start("blob", ["RR...."], "RRGYGYGY")],
  ["capsule", start("capsule", ["brr....."], "RRYBYBYB")],
];
/** Boards are compared every so often. Drops at all of these frames have some clear run just when the repair comes. */
const DROPS = Array.from({ length: 30 }, (_, i) => 130 + 4 * i);
const DAMAGED = 125;

test.each(CLEARS)("%s", (_, board) => {
  const setup = setupOf(board, EMPTY_TETRA);
  const midClear = [0, 0];
  for (const computer of [0, 1]) {
    for (const drop of DROPS) {
      const buttons: Buttons[] = [(frame) => (frame === drop ? Button.HardDrop : 0), nothing];
      const online = new OnlineTable(setup, 5, { delay: 2, jitter: 1 }, [0, 1]);
      const run = (ticks: number) => {
        for (let i = 0; i < ticks; i++) {
          const before = online.repaired().length;
          online.tick(buttons);
          if (online.repaired().length > before && online.rounds[0]!.view(0).clearing.length > 0) midClear[computer]!++;
        }
      };
      run(DAMAGED);
      online.corrupt(computer, 0);
      run(drop - DAMAGED + 120);
      for (const round of online.rounds) round.paused = true;
      run(60);
      expect(online.repaired(), `computer ${computer}, drop ${drop}`).toContain(0);
      expect(online.count(0, "garbageSent")).toBe(0);
      const alone = createMatch(setup, 5);
      while (alone.roundFrame < online.rounds[0]!.framesPlayed(0)) alone.step(buttons.map((held) => held(alone.roundFrame)));
      expect(alone.view(0).falling.length, "the clear is over").toBeGreaterThan(0);
      for (const [own] of online.boards()) expect(own, `computer ${computer}, drop ${drop}`).toBe(alone.checksum(0));
      for (const round of online.rounds) expect(round.view(0)).toEqual(alone.view(0));
    }
  }
  expect(Math.min(...midClear), "repairs in the middle of the clear, by the damaged computer").toBeGreaterThan(0);
});
