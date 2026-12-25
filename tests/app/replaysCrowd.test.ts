// #91: the largest match there is, and one of Swap, in the replay player.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { ALL_BUTTONS } from "../../src/core/buttons";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";
import { finishingGroups } from "../../src/core/referee";
import { RoundRecorder } from "../../src/core/replay/recording";
import { createReplay, writeReplay } from "../../src/core/replay/replay";
import { createSeries, currentRound, recordRound } from "../../src/core/room/series";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { modern } from "../support/severalGuests";

/** One round of somebody's random presses, with a hard drop now and then. Most are out after some time. */
function matchOf(setup: MatchSetup, frames: number): string {
  const seats = setup.seats.length;
  const series = createSeries(seats, { mode: "placement", schedule: "curve15", end: "rounds", count: 1, tie: "shared" }, 5);
  const { seed } = currentRound(series);
  const match = createMatch(setup, seed);
  const recorder = new RoundRecorder(setup, seed);
  const random = createStream(9);
  const held = setup.seats.map(() => 0);
  while (match.phase === "playing") {
    held.forEach((_, seat) => nextInt(random, 10) === 0 && (held[seat] = nextInt(random, ALL_BUTTONS + 1) & nextInt(random, ALL_BUTTONS + 1)));
    // All but the first go at last.
    const frame = match.roundFrame;
    const gone = frame < frames ? [] : setup.seats.flatMap((_, seat) => (seat > 0 && match.views(() => false)[seat]!.alive ? [{ seat, frame }] : []));
    held.forEach((mask, seat) => recorder.play(seat, mask));
    gone.forEach((order) => recorder.eliminate(order));
    match.step(held, [], [], gone);
  }
  const players = setup.seats.map((_, seat) => ({ name: seat === 0 ? "Player 1" : `CPU ${seat + 1} (level 3)`, isOwn: seat === 0 }));
  const after = recordRound(series, finishingGroups(match.winners, match.eliminations));
  return writeReplay(createReplay({ playedAt: 1_766_620_800_000, players, series: after, rounds: [recorder.finish(match.roundFrame)] }));
}

const GAMES = ["tetra", "blob", "capsule", "panel"] as const;

test("99 players and a Swap crowd play, and going to another place takes a moment", async () => {
  const userData = temporaryUserData();
  mkdirSync(join(userData.folder, "replays"));
  const crowd = matchOf({ matchType: "versus", seats: Array.from({ length: 99 }, (_, i) => ({ board: modern(GAMES[i % 4]!) })) }, 1800);
  const swap = matchOf({ matchType: "swap", swapFrames: 300, seats: Array.from({ length: 4 }, () => ({ board: modern("tetra"), otherBoards: [modern("blob"), modern("panel")] })) }, 1200);
  writeFileSync(join(userData.folder, "replays/1766620800001-00000000.json"), crowd);
  writeFileSync(join(userData.folder, "replays/1766620800000-00000000.json"), swap);
  const app = await DesktopApp.launch(userData.folder);
  const frame = () => app.page.locator(".replay-bar").evaluate((bar: HTMLElement) => Number(bar.dataset.frame));
  try {
    await app.choose("Replays");
    await app.screen("replays");
    await app.screenshot("replays-crowd");
    await app.press("Enter");
    await app.choose("Watch");
    await app.screen("replay");
    await expect.poll(frame, { timeout: 10_000 }).toBeGreaterThan(200);
    await app.press("Space");
    // By now the states along the way are saved.
    await app.page.waitForTimeout(2500);
    const seeks = await app.page.evaluate(async () => {
      const bar = document.querySelector<HTMLElement>(".replay-bar")!;
      const track = bar.querySelector(".track")!;
      const { left, width } = track.getBoundingClientRect();
      track.setPointerCapture = () => {};
      const canvas = document.querySelector<HTMLElement>('[data-screen="replay"] .round-numbers dd')!;
      const times: number[] = [];
      for (const share of [0.9, 0.1, 0.7, 0.3, 0.97]) {
        const from = performance.now();
        const arrived = new Promise<void>((done) => new MutationObserver((_, own) => (own.disconnect(), done())).observe(canvas, { childList: true, characterData: true, subtree: true }));
        track.dispatchEvent(new PointerEvent("pointerdown", { clientX: left + width * share, button: 0 }));
        await arrived;
        times.push(Math.round(performance.now() - from));
      }
      return times;
    });
    expect(Math.max(...seeks)).toBeLessThan(1500);
    await app.page.waitForTimeout(300);
    await app.screenshotSizes("replay-99");
    await app.press("Escape");
    await app.choose("Back to the replays");
    await app.press("Escape", "ArrowDown", "Enter");
    await app.choose("Watch");
    await expect.poll(frame, { timeout: 10_000 }).toBeGreaterThan(100);
    await app.press("ArrowRight", "ArrowRight", "Space");
    await expect.poll(frame).toBeGreaterThan(600);
    await app.page.waitForTimeout(300);
    await app.screenshotSizes("replay-swap");
    expect(app.errors).toEqual([]);
  } finally {
    await app.close();
    userData.remove();
  }
});
