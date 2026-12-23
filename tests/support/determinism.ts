import { describe, expect, test } from "vitest";
import { restoreMatch, type MatchSetup } from "../../src/core/match";
import { playRandomly, replay } from "./randomPlay";

/** The randomized and determinism tests every setup must pass. */
export function testDeterminism(setups: [string, MatchSetup][]): void {
  describe.each(setups)("%s", (_, setup) => {
    test("random inputs never crash or corrupt a board, and a replay ends with the same checksum", () => {
      let topOuts = 0;
      for (let seed = 1; seed <= 25; seed++) {
        const { match, recording } = playRandomly(setup, seed, 12_000);
        if (match.phase === "finished") topOuts++;
        expect(replay(recording).checksum(), `seed ${seed}`).toBe(match.checksum());
      }
      expect(topOuts).toBeGreaterThan(0);
    });

    test("saving as JSON and restoring partway changes nothing", () => {
      for (let seed = 1; seed <= 5; seed++) {
        const checksums: number[] = [];
        const { recording } = playRandomly(setup, seed, 3000, (m) => checksums.push(m.checksum()));
        let frame = 0;
        replay(recording, (m) => {
          const next = frame % 97 === 50 ? restoreMatch(JSON.parse(JSON.stringify(m.save()))) : m;
          expect(next.checksum()).toBe(checksums[frame++]);
          return next;
        });
      }
    });
  });
}
