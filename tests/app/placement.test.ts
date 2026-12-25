// A Placement match from its setup to its final standings: GDD 5.3 and 7.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { expectAllReadable, standingsShown } from "../support/standings";

/** Tops out within seconds, whoever plays it. */
const DOOMED: PreparedBoard = { rows: Array.from({ length: 20 }, () => "....ZZ...."), pieces: "OO" };
/** The same, some seconds later. */
const LOW: PreparedBoard = { rows: DOOMED.rows.slice(5), pieces: "OO" };
/** Rows that can't be cleared from above. The higher, the sooner it is over. */
const full = (height: number): PreparedBoard => ({
  rows: Array.from({ length: height }, (_, i) => (i % 2 === 0 ? "ZZZ.ZZZZZZ" : "ZZZZZZ.ZZZ")), pieces: "OO",
});
const EMPTY: PreparedBoard = { rows: [] };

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

const heading = () => app.page.locator(".screen:last-child h2").textContent();
const hint = () => app.page.locator(".screen:last-child .hint").first().textContent();
const onTop = (screen: string, timeout = 30_000) => expect.poll(() => app.topScreen(), { timeout }).toBe(screen);
const captions = () => app.page.locator('[data-screen="play"] .caption .name').allTextContents();
async function detailOf(label: string, group?: string): Promise<string> {
  await app.focus(label, group);
  return app.focusedDetail();
}

test("three players tie for the lead, two settle it in a tiebreak round while the third watches, and all see the standings", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  expect(await detailOf("Scoring")).toBe("Automatic: First-to");
  await app.addCpus(1, 1);
  expect(await detailOf("Scoring")).toBe("Automatic: Placement");
  expect(await detailOf("Points")).toBe("Automatic: Player count");
  expect(await detailOf("Tie for the lead")).toBe("Tiebreak round");
  expect(await detailOf("Round limit")).toBe("5 rounds");
  await app.press("ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft");
  expect(await app.focusedDetail()).toBe("1 round");
  await app.screenshotSizes("placement-lobby");
  await app.choose("Ready", "Player 1 (host)");
  await app.choose("Ready", "Player 2");

  // The CPU is out first. Nobody touches the other two boards, which are dealt alike, so they fall together.
  await app.prepare(LOW, LOW, DOOMED);
  await app.fixSeed(1);
  await app.choose("Start");
  await onTop("round-result");
  expect(await heading()).toBe("Player 1 and Player 2 share the round");
  expect(await standingsShown(app)).toEqual([["1", "Player 1", "+3", "3"], ["1", "Player 2", "+3", "3"], ["3", "CPU 3 (Very Easy)", "+0", "0"]]);
  expect(await hint()).toBe("Tiebreak round next: Player 1 and Player 2");
  await app.prepare(LOW, DOOMED);
  await expectAllReadable(app, "placement-round");

  await onTop("play");
  expect(await captions()).toEqual(["Player 1", "Player 2"]);
  await app.screenshotSizes("placement-tiebreak");
  await onTop("match-results");
  expect(await heading()).toBe("Player 1 wins the match");
  expect(await standingsShown(app)).toEqual([["1", "Player 1", "Won", "3"], ["2", "Player 2", "Out", "3"], ["3", "CPU 3 (Very Easy)", "", "0"]]);
  await expectAllReadable(app, "placement-results");

  await app.page.waitForTimeout(500);
  await app.choose("Match setup");
  await onTop("lobby");
  await app.focus("Tie for the lead");
  await app.press("ArrowRight");
  await app.focus("Match ends");
  await app.press("ArrowRight");
  await app.focus("Target score");
  await app.press("ArrowRight");
  await app.close();
  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  expect(await detailOf("Tie for the lead")).toBe("Shared victory");
  expect(await detailOf("Target score")).toBe("35 points");
  expect(app.errors).toEqual([]);
});

test.each([10, 24, 45, 68, 99])("the final standings of %i players fit in the window", async (players) => {
  await app.close();
  const seats = Array.from({ length: players }, () => ({ player: { kind: "cpu", level: 1 } }));
  writeFileSync(join(userData.folder, "settings.json"), JSON.stringify({ lobbySetup: { seats, scoring: { ...DEFAULT_SCORING, rounds: 1, tie: "shared" } } }));
  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  await app.prepare(...Array.from({ length: players }, (_, i) => (i === 5 ? EMPTY : full(20 - (i % 4)))));
  await app.fixSeed(1);
  await app.choose("Start");
  await onTop("match-results", 60_000);
  expect(await standingsShown(app)).toHaveLength(players);
  await expectAllReadable(app, `standings-${players}`);
  expect(app.errors).toEqual([]);
});

test("a tie of many with long names and four games each fits after a round and after the match", async () => {
  await app.close();
  const swap = { boards: ["tetra", "blob", "capsule", "panel"].map((gameMode) => ({ gameMode, rulePreset: "modern" })) };
  const seats = Array.from({ length: 16 }, () => ({ player: { kind: "cpu", level: 1 }, choices: { swap } }));
  writeFileSync(join(userData.folder, "settings.json"), JSON.stringify({ lobbySetup: { matchType: "swap", seats, scoring: { ...DEFAULT_SCORING, mode: "placement", rounds: 2, tie: "shared" } } }));
  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  await app.prepare(...seats.map(() => full(20)));
  await app.fixSeed(1);
  await app.choose("Start");
  await onTop("round-result", 60_000);
  expect(await heading()).toBe("CPU 1 (Very Easy), CPU 2 (Very Easy), CPU 3 (Very Easy), CPU 4 (Very Easy) and 12 more share the round");
  expect(await app.page.locator(".screen:last-child .standing:nth-child(2) .game-icon").count()).toBe(4);
  await expectAllReadable(app, "standings-shared-round");
  await onTop("match-results", 60_000);
  expect(await heading()).toBe("CPU 1 (Very Easy), CPU 2 (Very Easy), CPU 3 (Very Easy), CPU 4 (Very Easy) and 12 more share the match");
  await expectAllReadable(app, "standings-shared");
  expect(app.errors).toEqual([]);
});
