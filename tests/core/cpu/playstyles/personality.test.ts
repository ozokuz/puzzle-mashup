// #90: a CPU has one playstyle per board and one personality for a whole match, from the match's seed and its seat in the lobby.
import { describe, expect, test } from "vitest";
import { builtBoards, describeBoard, fusionBoards } from "../../../../src/core/board";
import { createSeatCpu, skillOf } from "../../../../src/core/cpu/cpuPlayer";
import { createCpus } from "../../../../src/core/cpu/cpuThreads";
import { CPU_LEVELS, CPU_SKILLS } from "../../../../src/core/cpu/levels";
import { playstylesFor, rollPersonality, type CpuBoard, type CpuPersonality } from "../../../../src/core/cpu/playstyles";
import { createMatch, type MatchSetup } from "../../../../src/core/match";
import { from, playMinutes } from "../../../support/playstyles";

const MATCHES = Array.from({ length: 300 }, (_, i) => i + 1);
const modern = (gameMode: "tetra" | "blob" | "capsule" | "panel") => ({ gameMode, rulePreset: "modern" }) as const;

describe("playstyles", () => {
  test.each([
    [modern("tetra"), "quadBuilder", "backToBacker", "allClearer dtCannon fourWide"],
    [{ gameMode: "tetra", rulePreset: "classic" }, "quadBuilder", "", "fourWide"],
    [modern("blob"), "bigThree", "fiveChains", "sixChains"],
    [{ gameMode: "blob", rulePreset: "classic" }, "bigThree", "fiveChains", "sixChains"],
    [modern("capsule"), "virusClearer", "overThreeCombo", ""],
    [modern("panel"), "smallChains", "largeChains", ""],
    [{ gameMode: "fusion", games: ["tetra", "blob"] }, "fastClearer", "sharedChainBuilder", ""],
  ] satisfies [CpuBoard, string, string, string][])("every tier adds to those below it: %o", (board, basic, intermediate, advanced) => {
    const pool = (...tiers: string[]) => tiers.flatMap((tier) => tier.split(" ")).filter((own) => own !== "");
    expect(playstylesFor(board, "none")).toEqual([]);
    expect(playstylesFor(board, "basic")).toEqual(pool(basic));
    expect(playstylesFor(board, "intermediate")).toEqual(pool(basic, intermediate));
    expect(playstylesFor(board, "advanced")).toEqual(pool(basic, intermediate, advanced));
  });

  test.each([...builtBoards(), ...fusionBoards()].map((board) => ({ board, name: describeBoard(board) })))("$name: every level gets all of its own, and nothing else", ({ board }) => {
    const known = { 0: "none", 1: "none", 2: "basic", 3: "intermediate", 4: "intermediate", 5: "advanced", 6: "advanced" } as const;
    for (const level of CPU_LEVELS) {
      const rolled = new Set(MATCHES.map((matchSeed) => skillOf(level, { matchSeed, seat: 1 }, board).playstyle));
      const pool = playstylesFor(board, known[level]);
      expect(rolled, `level ${level}`).toEqual(new Set(pool.length > 0 ? pool : [null]));
    }
  });
});

const traitsOf = ({ aggression, speed, variation }: CpuPersonality) => ({ aggression, speed, variation });

describe("personality", () => {
  test("is within the same bounds at every level, and thinking time follows its speed", () => {
    for (const level of CPU_LEVELS) {
      const skills = MATCHES.map((matchSeed) => skillOf(level, { matchSeed, seat: 0 }, modern("blob")));
      for (const { aggression, speed, variation, thinkFrames } of skills) {
        for (const trait of [aggression, variation]) {
          expect(trait).toBeGreaterThanOrEqual(0);
          expect(trait).toBeLessThanOrEqual(1);
        }
        expect(speed).toBeGreaterThanOrEqual(0.85);
        expect(speed).toBeLessThanOrEqual(1.15);
        expect(Math.abs(thinkFrames - CPU_SKILLS[level].thinkFrames * speed)).toBeLessThanOrEqual(0.5);
        expect(thinkFrames).toBeGreaterThanOrEqual(2);
      }
      // The same rolls whatever the level.
      expect(skills.map(traitsOf)).toEqual(MATCHES.map((matchSeed) => traitsOf(rollPersonality({ matchSeed, seat: 0 }, modern("blob"), "none"))));
    }
    const all = MATCHES.map((matchSeed) => rollPersonality({ matchSeed, seat: 0 }, modern("blob"), "none"));
    for (const trait of ["aggression", "variation", "speed"] as const) expect(new Set(all.map((own) => own[trait])).size).toBeGreaterThan(20);
  });

  test("a Swap player has one for all boards, but a playstyle for each", () => {
    const boards = [modern("tetra"), modern("blob"), modern("panel")];
    let ofEach = new Set<string>();
    for (const matchSeed of MATCHES) {
      const skills = boards.map((board, turn) => skillOf(6, { matchSeed, seat: 2 }, board, turn));
      expect(new Set(skills.map((own) => JSON.stringify(traitsOf(own)))).size).toBe(1);
      ofEach.add(skills.map(({ playstyle }) => playstyle).join());
    }
    expect(ofEach.size).toBe(5 * 3 * 2);
  });

  test("differs between seats", () => {
    const own = [0, 1, 2, 3].map((seat) => JSON.stringify(rollPersonality({ matchSeed: 5, seat }, modern("tetra"), "advanced")));
    expect(new Set(own).size).toBe(4);
  });

  test("a bold CPU saves up more than a careful one", () => {
    const viruses = (aggression: number) => playMinutes(modern("capsule"), 5, { playstyle: "overThreeCombo", aggression }, 8).moves[1]!;
    expect(viruses(1)).toBeLessThan(viruses(0) * 0.8);
  });

  test("a bold CPU waits for more than single clears in Fusion", () => {
    const singles = (aggression: number) => playMinutes({ gameMode: "fusion", games: ["tetra", "blob"] }, 6, { playstyle: "sharedChainBuilder", aggression }, 8).chains[1]!;
    expect(singles(1)).toBeLessThan(singles(0) * 0.8);
  });

  test("a CPU for large chains makes fewer of them the more it varies", () => {
    const large = (variation: number) => from(playMinutes(modern("panel"), 6, { playstyle: "largeChains", variation }, 8).chains, 6);
    expect(large(1)).toBeLessThan(large(0) * 0.8);
  });

  test("a CPU that varies leaves its playstyle more often", () => {
    const perfectClears = (variation: number) => playMinutes(modern("tetra"), 6, { playstyle: "backToBacker", variation }, 6).perfectClears;
    expect(perfectClears(1)).toBeGreaterThan(perfectClears(0));
  });
});

describe("in a match", () => {
  const setup: MatchSetup = { matchType: "versus", seats: [{ board: modern("tetra") }, { board: modern("blob") }] };
  /** What the CPUs press in a round's first 10 seconds. */
  const play = (roundSeed: number, cpus: ReturnType<typeof createCpus>) => {
    const match = createMatch(setup, roundSeed);
    return Array.from({ length: 600 }, () => {
      const buttons = cpus.map((cpu, seat) => cpu!.buttons(match.view(seat)));
      match.step(buttons);
      return buttons.join();
    });
  };

  test("a CPU keeps who it is in every round, also with another seat in a tiebreak", () => {
    const players = [5, 2];
    for (const roundSeed of [10, 11]) {
      const expected = setup.seats.map((own, seat) => createSeatCpu(own, 6, roundSeed, seat, { identity: { matchSeed: 9, seat: players[seat]! } }));
      expect(play(roundSeed, createCpus(setup, [6, 6], roundSeed, { match: { matchSeed: 9, players } }))).toEqual(play(roundSeed, expected));
    }
  });

  test("the round's seed still decides what it does in the round, and both seeds together everything", () => {
    const pressed = (roundSeed: number, matchSeed: number) => play(1, createCpus(setup, [6, 6], roundSeed, { match: { matchSeed, players: [0, 1] } }));
    expect(pressed(1, 9)).toEqual(pressed(1, 9));
    expect(pressed(1, 9)).not.toEqual(pressed(2, 9));
    expect(pressed(1, 9)).not.toEqual(pressed(1, 8));
  });
});
