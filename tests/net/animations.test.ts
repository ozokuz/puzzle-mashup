// The animations of #106 on both computers of an online round: opponents' boards come late and unevenly, and a board may be repaired.
import { expect, test, vi } from "vitest";
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { EffectTimeline } from "../../src/app/render/boardEffects";
import { BoardRenderer } from "../../src/app/render/boardRenderer";
import { builtBoards } from "../../src/core/board";
import type { MatchSetup } from "../../src/core/match";
import { isPanelGarbage } from "../../src/core/panel/panelCells";
import { ALL_GAMES, FULL } from "../support/animated";
import { drawnBy } from "../support/drawnBoards";
import { OnlinePair } from "../support/online";

vi.mock("../../src/app/render/spriteBatch", async () => (await import("../support/drawnBoards")).batchThatRecords());

const renderer = new BoardRenderer({} as HTMLCanvasElement, drawnAssets);
const swapBoards = ALL_GAMES.map((gameMode) => ({ gameMode, rulePreset: "modern" as const }));
const both = <T>(seat: T): T[] => [seat, structuredClone(seat)];
const SETUPS: [string, MatchSetup][] = [
  ...builtBoards().filter(({ rulePreset }) => rulePreset === "modern").map((board): [string, MatchSetup] => [board.gameMode, { matchType: "versus", seats: both({ board }) }]),
  ["fusion", { matchType: "fusion", seats: both({ board: { gameMode: "fusion", games: ALL_GAMES } }) }],
  ["swap", { matchType: "swap", swapFrames: 300, seats: both({ board: swapBoards[0]!, otherBoards: swapBoards.slice(1) }) }],
];

/** Plays with animations on both computers, and gives `check` each board after each tick. */
function play(online: OnlinePair, ticks: number, check: (computer: number, seat: number, timeline: EffectTimeline) => void): void {
  const timelines = online.rounds.map(() => new EffectTimeline());
  const cpus = online.cpus(3, 3);
  for (let i = 0; i < ticks && !online.rounds.every(({ winners }) => winners); i++) {
    const known = online.events.map(({ length }) => length);
    online.tick(cpus);
    online.rounds.forEach((round, computer) => {
      timelines[computer]!.add(online.events[computer]!.slice(known[computer]), round.frame);
      for (const seat of [0, 1]) check(computer, seat, timelines[computer]!);
    });
  }
}

/** Once every animation is over, the board is as its view has it. */
function expectView(online: OnlinePair, computer: number, seat: number, timeline: EffectTimeline): void {
  const round = online.rounds[computer]!;
  const view = round.view(seat);
  const effects = timeline.at(round.frame + 400, seat, view.swap?.active ?? 0, view, FULL);
  expect(drawnBy(renderer, view, effects), `computer ${computer}, seat ${seat}, frame ${round.frame}`).toEqual(drawnBy(renderer, view));
}

test.each(SETUPS)("%s: everything that clears shows it on both computers, over an uneven link", (_, setup) => {
  const online = new OnlinePair(setup, 1, { delay: 5, jitter: 6 });
  let seen = 0;
  play(online, 2500, (computer, seat, timeline) => {
    const round = online.rounds[computer]!;
    if (round.winners) return;
    const view = round.view(seat);
    if (!view.alive) return;
    const { looks } = timeline.at(round.frame, seat, view.swap?.active ?? 0, view, FULL);
    for (const { x, y, tile } of view.clearing) {
      if (view.gameMode === "panel" && isPanelGarbage(tile)) continue;
      expect(looks.get(y * view.width + x)?.clears, `computer ${computer}, seat ${seat}, frame ${round.frame}`).toBe(true);
      seen++;
    }
    if (round.frame % 11 === 0) expectView(online, computer, seat, timeline);
  });
  expect(seen).toBeGreaterThan(100);
});

test.each(SETUPS)("%s: a repaired board looks like its view", (_, setup) => {
  const online = new OnlinePair(setup, 5, { delay: 5, jitter: 6 });
  let ticks = 0;
  play(online, 1000, (computer, seat, timeline) => {
    if (computer === 0 && seat === 0 && ++ticks === 400) online.corrupt(1, 0);
    if (ticks > 390 && ticks % 5 === 0) expectView(online, computer, seat, timeline);
  });
  expect(online.repaired()).toContain(0);
});
