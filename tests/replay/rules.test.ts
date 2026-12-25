// #91: a replay holds inputs, so it is only right under the rules it was played by. This notices when they change.
import { expect, test } from "vitest";
import { builtBoards } from "../../src/core/board";
import { DEFAULT_HANDLING } from "../../src/core/handling";
import type { MatchSetup } from "../../src/core/match";
import { mixSeed } from "../../src/core/random";
import { RULES_VERSION } from "../../src/core/replay/replay";
import { modern, setupOf } from "../support/severalGuests";
import { RECORDED_TUNING } from "../support/oldDefaults";
import { playRandomly } from "../support/randomPlay";

const swap: MatchSetup = {
  matchType: "swap", swapFrames: 300,
  seats: [["tetra", "blob"], ["panel", "capsule"]].map(([board, other]) => ({ board: modern(board as "tetra"), otherBoards: [modern(other as "blob")] })),
};
const SETUPS: [string, MatchSetup][] = [
  ...builtBoards().map((board): [string, MatchSetup] => [`${board.gameMode} ${board.rulePreset}`, setupOf(board, board)]),
  ["alone", setupOf(modern("tetra"))],
  ["crowd", setupOf(modern("tetra"), modern("blob"), modern("capsule"), modern("panel"), modern("tetra"))],
  ["swap", swap],
  ["own handling", { matchType: "swap", swapFrames: 300, seats: swap.seats.map((seat) => ({ ...seat, handling: { ...DEFAULT_HANDLING, das: 20, arr: 0, dcd: 40 } })) }],
  ["fusion", { matchType: "fusion", seats: [{ board: { gameMode: "fusion", games: ["tetra", "blob"] } }, { board: { gameMode: "fusion", games: ["capsule", "panel"] } }] }],
];

/** What everyone saw, and not how the simulation keeps it. */
function played(setup: MatchSetup): number {
  let sum = 0;
  for (const seed of [1, 2]) {
    playRandomly({ tuning: RECORDED_TUNING, ...setup }, seed, 3000, (match) => {
      if (match.roundFrame % 25 !== 0 && match.phase === "playing") return;
      for (const { cells, falling } of match.views()) sum = [...cells, ...falling.flatMap(({ x, y, tile }) => [x, y, tile])].reduce((hash, value) => (Math.imul(hash, 31) + value) | 0, sum);
      sum = mixSeed(sum, match.roundFrame);
    });
  }
  return sum;
}

test("rounds go as they did when RULES_VERSION was last raised", () => {
  // If this fails, the rules have changed: old replays would show another match. Raise RULES_VERSION in
  // core/replay/replay.ts, and PROTOCOL_VERSION too, and then put the new numbers here.
  expect({ RULES_VERSION, ...Object.fromEntries(SETUPS.map(([name, setup]) => [name, played(setup)])) }).toMatchInlineSnapshot(`
    {
      "RULES_VERSION": 3,
      "alone": 1177084598,
      "blob classic": 1581472463,
      "blob modern": 3151777265,
      "capsule classic": 1386371857,
      "capsule modern": 2697590087,
      "crowd": 3158537322,
      "fusion": 3551042116,
      "own handling": 3349326401,
      "panel classic": 4281146707,
      "panel modern": 1846368034,
      "swap": 1611973160,
      "tetra classic": 2498195507,
      "tetra modern": 2197365727,
    }
  `);
});
