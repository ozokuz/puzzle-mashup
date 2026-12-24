// #66: which attack a strong Blob CPU goes for, on boards with one clearly best choice.
import { describe, expect, test } from "vitest";
import type { GameBoardSetup } from "../../../src/core/board";
import { createCpu } from "../../../src/core/cpu/cpuPlayer";
import type { CpuLevel } from "../../../src/core/cpu/levels";
import type { MatchEvent } from "../../../src/core/events";
import { RULE_PRESETS } from "../../../src/core/gameModes";
import { createMatch } from "../../../src/core/match";

import { BLOB_WIDTH } from "../../../src/core/blob/blobRules";
import { pop, poppingGroups } from "../../../src/core/blob/blobCells";
import { createStream, nextInt } from "../../../src/core/random";
import { Tile } from "../../../src/core/tiles";

type Event<T extends MatchEvent["type"]> = Extract<MatchEvent, { type: T }>;

/** Plays one Blob CPU alone. Garbage arrives before its first pair. Stops after this many pairs, or when it loses. */
function play(board: GameBoardSetup, level: CpuLevel, pairs: number, garbage = 0, seed = 1) {
  const match = createMatch({ matchType: "versus", seats: [{ board }] }, seed);
  const cpu = createCpu(board, level, seed, 0);
  const events: MatchEvent[] = [];
  const of = <T extends MatchEvent["type"]>(type: T) => events.filter((event): event is Event<T> => event.type === type);
  let settled = false;
  // It decides when a pair appears, so the garbage has to be there before it looks.
  if (garbage > 0) match.step([0], [{ seat: 0, units: garbage, frame: 0 }]);
  while (match.phase === "playing" && !settled) {
    events.push(...match.step([cpu.buttons(match.view(0))]));
    settled = of("pieceLocked").length === pairs && match.view(0).falling.length > 0;
  }
  const pops = of("blobsPopped");
  // A chain ends where the next one starts from 1 again.
  const chains = pops.flatMap(({ chain }, i) => (pops[i + 1] && pops[i + 1]!.chain > chain ? [] : [chain]));
  return { chains, blobs: pops.reduce((sum, { blobs }) => sum + blobs, 0), alive: match.view(0).alive };
}

const setups = RULE_PRESETS.flatMap((rulePreset) => ([4, 5] as const).map((level) => ({ rulePreset, level })));

/** A red one in the first column pops the reds, then the blues and then the greens, 12 blobs in all. */
const THREE_CHAIN = [
  ".BGB..",
  ".RBG..",
  ".RBG..",
  ".RBG..",
];
/** The same on a board that is more than half full. The colors below never connect. */
const THREE_CHAIN_HIGH = [
  ...THREE_CHAIN,
  "GYRYRY",
  "YGYRYR",
  "GYGYRY",
  "YGYGYR",
  "GYGYRY",
];
const PAIRS = "RYYBGYRB";
/** A little lower, with pairs that can make the chain larger before they set it off. */
const THREE_CHAIN_MIDDLE = [...THREE_CHAIN, "YGYRYR", "GYGYRY", "YGYGYR", "GYGYRY"];
const PAIRS_TO_GROW = "RYGGRRRB";

describe.each(setups)("a level $level CPU at Blob $rulePreset", ({ rulePreset, level }) => {
  const board = (rows: string[], pieces: string): GameBoardSetup => ({ gameMode: "blob", rulePreset, start: { rows, pieces } });

  test("with room and no danger, it keeps a 3-chain that is ready and builds on", () => {
    expect(play(board(THREE_CHAIN, PAIRS), level, 1).chains).toEqual([]);
  });

  test("when garbage would bury a 3-chain, it sets it off, small or not", () => {
    expect(play(board(THREE_CHAIN, PAIRS), level, 1, 24)).toMatchObject({ chains: [3], blobs: 12 });
  });

  test("when its board is filling up, it sets the 3-chain off", () => {
    expect(play(board(THREE_CHAIN_HIGH, PAIRS), level, 1)).toMatchObject({ chains: [3], blobs: 12 });
  });

  // The CPU before the review of #66 set it off with the first red one, 12 blobs in all.
  test("with a small and a large 3-chain within reach, it makes the large one", () => {
    expect(play(board(THREE_CHAIN_MIDDLE, PAIRS_TO_GROW), level, 3)).toMatchObject({ chains: [3], blobs: 16 });
  });

  test("it pops a single group to hold back garbage it has no room for, but not as an attack", () => {
    const three = "RRR...";
    const high = [three, ...["YBYBYB", "BYBYBY", "YBYBYB", "BYBYBY", "YBYBYB", "BYBYBY", "YBYBYB", "BYBYBY"]];
    expect(play(board([three], PAIRS), level, 1).chains).toEqual([]);
    expect(play(board(high, PAIRS), level, 1, 24)).toMatchObject({ chains: [1], alive: true });
  });
});

test("levels 3 to 5 don't lose to an opponent who never presses a button", () => {
  // Lost by level 5 before #66, and listed in #54.
  const opponent: GameBoardSetup = { gameMode: "tetra", rulePreset: "modern" };
  const blob: GameBoardSetup = { gameMode: "blob", rulePreset: "modern" };
  const lost = ([3, 4, 5] as const).flatMap((level) => [420084, 420091, 420123, 420047, 420145].filter((seed) => {
    const match = createMatch({ matchType: "versus", seats: [{ board: opponent }, { board: blob }] }, seed);
    const cpu = createCpu(blob, level, seed, 1);
    while (match.phase === "playing") match.step([0, cpu.buttons(match.view(1))]);
    return match.winners[0] !== 1;
  }).map((seed) => `level ${level}, seed ${seed}`));
  expect(lost).toEqual([]);
});

test("looking only where blobs have fallen finds the same chain as looking everywhere", () => {
  const random = createStream(66);
  let links = 0;
  for (let round = 0; round < 300; round++) {
    const cells = new Uint8Array(BLOB_WIDTH * 13);
    for (let at = 0; at < BLOB_WIDTH * 10; at++) cells[at] = nextInt(random, 6) === 0 ? Tile.BlobGarbage : Tile.BlobRed + nextInt(random, 4);
    let fallen: number[] | undefined;
    for (;;) {
      const everywhere = poppingGroups(cells);
      const sizes = (groups: typeof everywhere) => groups.map(({ tile, cells: group }) => `${tile}: ${[...group].sort((a, b) => a - b).join()}`).sort();
      expect(sizes(poppingGroups(cells, fallen))).toEqual(sizes(everywhere));
      if (everywhere.length === 0) break;
      ({ fallen } = pop(cells, everywhere));
      links++;
    }
  }
  expect(links).toBeGreaterThan(300);
});
