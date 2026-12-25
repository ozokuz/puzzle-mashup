// #100: the match display of every kind of match at the three window sizes, from replays of rounds between CPUs. Look at the screenshots too.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { createCpu } from "../../src/core/cpu/cpuPlayer";
import type { CpuLevel } from "../../src/core/cpu/levels";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { finishingGroups } from "../../src/core/referee";
import { RoundRecorder, type RoundRecording } from "../../src/core/replay/recording";
import { createReplay, readReplay, writeReplay } from "../../src/core/replay/replay";
import { createSeries, currentRound, recordRound } from "../../src/core/room/series";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { modern } from "../support/severalGuests";

const GAMES = ["tetra", "blob", "capsule", "panel"] as const;
const WINDOWS = [[960, 600], [1280, 800], [1920, 1080]] as const;

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

/** One round that CPUs play for this many frames, after which all but the first go. */
function roundOf(setup: MatchSetup, seed: number, frames: number, level: CpuLevel): { recording: RoundRecording; finish: number[][] } {
  const match = createMatch(setup, seed);
  const recorder = new RoundRecorder(setup, seed);
  const cpus = setup.matchType === "swap" ? null : setup.seats.map(({ board }, seat) => createCpu(board, level, seed, seat));
  while (match.phase === "playing") {
    const frame = match.roundFrame;
    const views = match.views();
    const held = cpus ? cpus.map((cpu, seat) => (views[seat]!.alive ? cpu.buttons(views[seat]!) : 0)) : views.map(() => 0);
    const gone = frame < frames ? [] : views.flatMap(({ alive }, seat) => (seat > 0 && alive ? [{ seat, frame }] : []));
    held.forEach((mask, seat) => recorder.play(seat, mask));
    gone.forEach((order) => recorder.eliminate(order));
    match.step(held, [], [], gone);
  }
  return { recording: recorder.finish(match.roundFrame), finish: finishingGroups(match.winners, match.eliminations) };
}

/** A match whose first round is over at once, so that the second one begins with a win. `here` of its players count as people at this computer. */
function replayOf(setup: MatchSetup, here: number, frames: number, level: CpuLevel): string {
  let series = createSeries(setup.seats.length, { mode: "firstTo", wins: 2 }, 5);
  const rounds = [1, frames].map((length) => {
    const { recording, finish } = roundOf(setup, currentRound(series).seed, length, level);
    series = recordRound(series, finish);
    return recording;
  });
  const players = setup.seats.map((_, seat) => ({ name: seat < here ? `Player ${seat + 1}` : `CPU ${seat + 1} (level ${level})`, isOwn: seat < here }));
  const text = writeReplay(createReplay({ playedAt: 1_766_620_800_000, players, series, rounds }));
  expect(readReplay(text).problem).toBeNull();
  return text;
}

/** Captions and numbers that leave the window or their place, are too small, or cover each other. */
const badTexts = (app: DesktopApp) =>
  app.page.evaluate(() => {
    const shown = [...document.querySelectorAll<HTMLElement>('[data-screen="replay"] :is(.caption :is(.name, .pips, .target), .round-numbers :is(dd, dt))')].filter((one) => one.checkVisibility() && one.textContent !== "" && one.getBoundingClientRect().width > 0);
    const boxes = shown.map((one) => one.getBoundingClientRect());
    return shown.flatMap((one, i) => {
      const box = boxes[i]!;
      const place = one.closest(".caption, .round-numbers")!.getBoundingClientRect();
      const what = `${one.className || one.tagName} "${one.textContent}"`;
      return [
        ...(box.left < place.left - 1 || box.right > place.right + 1 || box.top < 0 || box.bottom > innerHeight ? [`${what} leaves its place`] : []),
        ...(parseFloat(getComputedStyle(one).fontSize) < 13 ? [`${what} is too small`] : []),
        // Lines of text are higher than their letters.
        ...boxes.slice(0, i).flatMap((other, j) => (box.left < other.right - 1 && other.left < box.right - 1 && box.top < other.bottom - 4 && other.top < box.bottom - 4 ? [`${what} covers "${shown[j]!.textContent}"`] : [])),
      ];
    });
  });

const versus = (count: number, games: readonly (typeof GAMES)[number][]): MatchSetup => ({ matchType: "versus", seats: Array.from({ length: count }, (_, i) => ({ board: modern(games[i % games.length]!) })) });
const SCENES: [name: string, setup: MatchSetup, here: number, frames: number, level: CpuLevel][] = [
  ["alone-with-7", versus(8, GAMES), 1, 1500, 3],
  ["two-tetra-blob", versus(2, ["tetra", "blob"]), 2, 1500, 3],
  ["two-panel-capsule", versus(2, ["panel", "capsule"]), 1, 1500, 3],
  ["eight-here", versus(8, GAMES), 8, 1200, 2],
  ["four-here-of-16", versus(16, GAMES), 4, 1200, 2],
  ["watching-8", versus(8, GAMES), 0, 1500, 3],
  ["alone-with-98", versus(99, GAMES), 1, 1000, 1],
  ["fusion", { matchType: "fusion", seats: Array.from({ length: 4 }, () => ({ board: { gameMode: "fusion", games: [...GAMES] } })) }, 1, 1800, 3],
  ["swap", { matchType: "swap", swapFrames: 300, seats: Array.from({ length: 4 }, () => ({ board: modern("tetra"), otherBoards: [modern("blob"), modern("capsule"), modern("panel")] })) }, 1, 700, 1],
  ["swap-two-here", { matchType: "swap", swapFrames: 300, seats: Array.from({ length: 2 }, () => ({ board: modern("blob"), otherBoards: [modern("tetra")] })) }, 2, 700, 1],
];

test.each(SCENES)("%s: names and numbers can be read and cover nothing at every size", { timeout: 90_000 }, async (name, setup, here, frames, level) => {
  const userData = temporaryUserData();
  mkdirSync(join(userData.folder, "replays"));
  writeFileSync(join(userData.folder, "replays/1766620800001-00000000.json"), replayOf(setup, here, frames, level));
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  await app.choose("Replays");
  await app.screen("replays");
  await app.press("Enter");
  await app.choose("Watch");
  await app.screen("replay");
  await app.press("PageDown", "ArrowUp", "ArrowUp");
  const frame = () => app.page.locator(".replay-bar").evaluate((bar: HTMLElement) => Number(bar.dataset.frame));
  await expect.poll(frame, { timeout: 30_000 }).toBeGreaterThan(frames - 200);
  await app.press("Space");
  for (const [width, height] of WINDOWS) {
    await app.page.setViewportSize({ width, height });
    await app.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await badTexts(app), `${width} × ${height}`).toEqual([]);
    await app.screenshot(`layout-${name}-${width}x${height}`);
  }
  expect(app.errors).toEqual([]);
});
