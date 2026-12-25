// What is on the screen after a round and after a match: GDD 7 and 8.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { expectAllReadable, standingsShown } from "../support/standings";

const EMPTY: PreparedBoard = { rows: [], pieces: "OO" };
/** Tops out within seconds, whoever plays it. */
const DOOMED: PreparedBoard = { rows: Array.from({ length: 20 }, () => "....ZZ...."), pieces: "OO" };
/** Rows that can't be cleared from above. The higher, the sooner it is over. */
const full = (height: number): PreparedBoard => ({
  rows: Array.from({ length: height }, (_, i) => (i % 2 === 0 ? "ZZZ.ZZZZZZ" : "ZZZZZZ.ZZZ")), pieces: "OO",
});

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(async () => {
  userData = temporaryUserData();
  app = await DesktopApp.launch(userData.folder);
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

const text = (selector: string) => app.page.locator(`.screen:last-child ${selector}`).first().textContent();
const onTop = (screen: string, timeout = 30_000) => expect.poll(() => app.topScreen(), { timeout }).toBe(screen);
const isVisible = (screen: string) => app.page.locator(`[data-screen="${screen}"]`).evaluate((element) => getComputedStyle(element).visibility === "visible");
const fontSize = (selector: string) => app.page.locator(`.screen:last-child ${selector}`).first().evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
/** Whether nothing behind the top screen can be seen, apart from the pieces that fall there. */
const fillsWindow = () =>
  app.page.locator(".screen:last-child").evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return width === innerWidth && height === innerHeight && /^rgb\(/.test(getComputedStyle(element).backgroundColor) && element.firstElementChild!.matches(".falling");
  });

/** Starts again with a match of these many seats set up. */
async function launchWith(lobbySetup: object): Promise<void> {
  await app.close();
  writeFileSync(join(userData.folder, "settings.json"), JSON.stringify({ lobbySetup }));
  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
}
const people = [{ player: { kind: "person", computer: 0, localPlayer: 0 } }, { player: { kind: "person", computer: 0, localPlayer: 1 } }];

test("a round's result is in a side panel over the boards and leaves by itself, and a match's fills the window", async () => {
  await launchWith({ seats: people, scoring: { ...DEFAULT_SCORING, wins: 2 } });
  await app.prepare(EMPTY, DOOMED);
  await app.choose("Ready", "Player 1");
  await app.choose("Ready", "Player 2");
  await app.choose("Start");
  await onTop("round-result");
  expect(await text(".eyebrow")).toBe("Round 1");
  expect(await text("h2")).toBe("Player 1 wins the round");
  expect(await standingsShown(app)).toEqual([["1", "Player 1", "Won", "1"], ["2", "Player 2", "", "0"]]);
  expect(await app.page.locator(".screen:last-child .standing .game-icon").count()).toBe(2);
  expect(await text(".hint")).toBe("First to 2");
  expect(await isVisible("play")).toBe(true);
  const panel = await app.page.locator(".screen:last-child .card").evaluate(async (card) => {
    await Promise.all(card.getAnimations().map(({ finished }) => finished));
    const { left, right, height } = card.getBoundingClientRect();
    return { isAtEdge: right === innerWidth && height === innerHeight, share: left / innerWidth };
  });
  expect(panel.isAtEdge).toBe(true);
  expect(panel.share).toBeGreaterThan(0.6);
  await app.screenshot("results-round");

  await onTop("play", 3500);
  await onTop("match-results");
  expect(await fillsWindow()).toBe(true);
  expect(await text(".eyebrow")).toBe("First to 2 · 2 rounds");
  expect(await text("h2")).toBe("Player 1 wins the match");
  expect(await fontSize("h2 .who")).toBeGreaterThan(4 * (await fontSize(".hint, .eyebrow")));
  expect(await standingsShown(app)).toEqual([["1", "Player 1", "Won", "2"], ["2", "Player 2", "", "0"]]);
  expect(await app.focusedItem()).toBe("Rematch");
  await expectAllReadable(app, "results-match");

  // Options is a panel beside the results, which stay.
  await app.choose("Options");
  await app.screen("options");
  expect(await isVisible("match-results")).toBe(true);
  await app.screenshot("results-options");
  await app.press("Escape");
  await onTop("match-results");
  expect(await app.focusedItem()).toBe("Options");
  await app.choose("Rematch");
  await onTop("play");
  expect(app.errors).toEqual([]);
});

test("after a round of 99, the panel has the leaders and the player here", async () => {
  const seats = [people[0], ...Array.from({ length: 98 }, () => ({ player: { kind: "cpu", level: 1 } }))];
  await launchWith({ seats, scoring: { ...DEFAULT_SCORING, rounds: 2, tie: "shared" } });
  // Player 1 is among the first who are out, and CPU 6 is the last one left.
  await app.prepare(...Array.from({ length: 99 }, (_, i) => (i === 5 ? { rows: [] } : i === 0 ? DOOMED : full(20 - (i % 4)))));
  await app.fixSeed(1);
  await app.choose("Ready", "Player 1");
  await app.choose("Start");
  await onTop("round-result", 60_000);
  const shown = await standingsShown(app);
  expect(shown).toHaveLength(10);
  expect(shown[0]).toEqual(["1", expect.stringMatching(/^CPU 6 /), "+15", "15"]);
  expect(shown[9]![1]).toBe("Player 1");
  expect(Number(shown[9]![0])).toBeGreaterThan(10);
  expect(await app.page.locator(".screen:last-child .standing.own .name").allTextContents()).toEqual(["Player 1"]);
  expect(await text(".hint")).toBe("Round 1 of 2");
  await expectAllReadable(app, "results-round-99");
  expect(app.errors).toEqual([]);
});

test("a match's result appears in sequence within a second, and at once with reduced motion", async () => {
  /** When each part has appeared, in milliseconds after the screen. The pieces behind it never stop. */
  const arrivals = () =>
    app.page.evaluate(() => {
      const isIn = (selector: string) => (animation: Animation) => (animation.effect as KeyframeEffect).target!.matches(`.screen:last-child ${selector}`);
      const ends = (selector: string) => document.getAnimations().filter(isIn(selector)).map((one) => Number(one.effect!.getComputedTiming().endTime));
      return { name: ends("h2"), standings: ends(".standing"), choices: ends(".menu, .screen:last-child .menu-item") };
    });
  await launchWith({ seats: people, scoring: { ...DEFAULT_SCORING, wins: 1 } });
  await app.prepare(EMPTY, DOOMED);
  // What has ended is no longer listed, so everything on the results stands still from the start.
  await app.page.evaluate(() => {
    const stop = () => document.getAnimations().forEach((one) => (one.effect as KeyframeEffect).target!.closest('[data-screen="match-results"]') && one.pause());
    new MutationObserver(stop).observe(document.body, { childList: true, subtree: true });
  });
  await app.choose("Ready", "Player 1");
  await app.choose("Ready", "Player 2");
  await app.choose("Start");
  await onTop("match-results");
  const { name, standings, choices } = await arrivals();
  expect(name).toHaveLength(1);
  expect(standings.length).toBeGreaterThanOrEqual(2);
  expect(standings).toEqual([...standings].sort((a, b) => a - b));
  expect(name[0]).toBeLessThan(standings.at(-1)!);
  expect(standings.at(-1)).toBeLessThanOrEqual(1000);
  expect(choices).toEqual([]);

  await app.page.emulateMedia({ reducedMotion: "reduce" });
  expect(await arrivals()).toEqual({ name: [], standings: [], choices: [] });
  expect(await app.page.locator(".screen:last-child .standing").evaluateAll((rows) => rows.every((row) => getComputedStyle(row).opacity === "1"))).toBe(true);
  expect(app.errors).toEqual([]);
});

test("a round played alone ends on the same screen, with the score and its numbers", async () => {
  await app.prepare(DOOMED);
  await app.choose("Tetra Modern");
  await onTop("results");
  expect(await fillsWindow()).toBe(true);
  expect(await text(".eyebrow")).toBe("Tetra Modern");
  expect(await text("h2")).toBe("Topped out");
  expect(await app.page.locator(".stats dt").allTextContents()).toEqual(["Score", "Time", "Lines", "Pieces"]);
  expect(await fontSize(".stats dd")).toBeGreaterThan(1.5 * (await fontSize(".stats div:last-child dd")));
  expect(await app.focusedItem()).toBe("Play again");
  for (const [width, height] of [[1920, 1080], [960, 600], [1280, 800]] as const) {
    await app.resize(width, height);
    await app.page.waitForTimeout(100);
    await app.screenshot(`results-alone-${width}x${height}`);
  }
  // A key still held or mashed from the round picks nothing at first. By now it does.
  await app.page.waitForTimeout(500);
  await app.press("Enter");
  await onTop("play");
  expect(app.errors).toEqual([]);
});
