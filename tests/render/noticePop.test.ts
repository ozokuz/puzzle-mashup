// Clear notices pop in with a quick scale (#106).
import { expect, test } from "vitest";
import { Notices } from "../../src/app/ui/notices";
import type { MatchEvent } from "../../src/core/events";
import { createMatch } from "../../src/core/match";

const views = createMatch({ matchType: "versus", seats: [{ board: { gameMode: "blob", rulePreset: "modern" } }] }, 1).views();
const popped = { type: "blobsPopped", seat: 0, chain: 2, allClear: false } as MatchEvent;

test("a notice grows a little too large, and has its own size after 10 frames", () => {
  const notices = new Notices();
  notices.add([popped], 100, views);
  const scales = Array.from({ length: 12 }, (_, age) => notices.at(100 + age, 1)[0]!.scale!);
  expect(scales[0]).toBe(0.5);
  expect(scales[5]).toBeCloseTo(1.18);
  expect(Math.max(...scales)).toBe(scales[5]);
  expect(scales.slice(10)).toEqual([1, 1]);
});

test("a round that is over leaves its last notice at its own size", () => {
  const notices = new Notices();
  notices.add([popped, { type: "roundOver", winners: [], finish: [[0]] }], 100, views);
  expect(notices.at(100, 1)[0]!.scale).toBe(1);
});
