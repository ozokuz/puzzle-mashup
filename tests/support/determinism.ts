import { describe, expect, test } from "vitest";
import { builtBoards, fusionBoards } from "../../src/core/board";
import type { GameMode } from "../../src/core/gameModes";
import { restoreMatch, type MatchSetup } from "../../src/core/match";
import { playRandomly, replay } from "./randomPlay";

/** The randomized and determinism tests every setup must pass. The step-5 playtest plays more seeds of the pairings. */
export function testDeterminism(setups: [string, MatchSetup][], seeds = 10): void {
  describe.each(setups)("%s", (_, setup) => {
    test("random inputs never crash or corrupt a board, and a replay ends with the same checksum", () => {
      let topOuts = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const { match, recording } = playRandomly(setup, seed, 12_000);
        if (match.phase === "finished") topOuts++;
        expect(replay(recording).checksum(), `seed ${seed}`).toBe(match.checksum());
      }
      expect(topOuts).toBeGreaterThan(0);
    });

    test("saving as JSON and restoring partway changes nothing", () => {
      for (let seed = 1; seed <= Math.min(5, seeds); seed++) {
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

/** Two players send each other garbage, so every pairing counts, both ways around. One file per first game, which run side by side. */
export function testPairings(first: GameMode): void {
  testDeterminism(
    builtBoards()
      .filter((a) => a.gameMode === first)
      .flatMap((a) =>
        builtBoards().map((b): [string, MatchSetup] => [
          `${a.gameMode} ${a.rulePreset} vs ${b.gameMode} ${b.rulePreset}`,
          { matchType: "versus", seats: [{ board: a }, { board: b }] },
        ]),
      ),
  );
}

const FUSION_PARTS = 4;

/** Every Fusion combination against itself. Files in fusionCombinations/ take a part each, so that they run side by side. */
export function testFusionCombinations(part: number): void {
  testDeterminism(
    fusionBoards()
      .filter((_, i) => i % FUSION_PARTS === part)
      .map((board): [string, MatchSetup] => [board.games.join(" + "), { matchType: "fusion", seats: [{ board }, { board }] }]),
  );
}
