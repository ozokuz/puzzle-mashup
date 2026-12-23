import { afterEach, beforeEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { QUAD, TWO_CHAIN } from "../support/versus";

const HOST = "Player 1 (host)";
const GUEST = "Player 2";
const TWO_QUADS: PreparedBoard = { rows: [...Array<string>(8).fill("#####.####"), "....##...."], pieces: "IIOOTT" };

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

/** Starts the next rounds from prepared boards, one per seat. */
async function prepare(...starts: PreparedBoard[]): Promise<void> {
  await app.page.evaluate((boards) => {
    const post = Worker.prototype.postMessage as (message: unknown) => void;
    Worker.prototype.postMessage = function (message: { type: string; setup?: { seats: { board: object }[] } }) {
      if (message.type === "start") message.setup!.seats.forEach(({ board }, i) => Object.assign(board, { start: boards[i] }));
      post.call(this, message);
    };
  }, starts);
}

async function chooseGame(group: string, game: string): Promise<void> {
  await app.focus("Game", group);
  while ((await app.focusedDetail()) !== game) await app.press("ArrowRight");
}

/** Sets a value that left and right change. */
async function adjust(label: string, value: string, key = "ArrowRight"): Promise<void> {
  await app.focus(label);
  for (let i = 0; i < 60 && (await app.focusedDetail()) !== value; i++) await app.press(key);
  expect(await app.focusedDetail()).toBe(value);
}

const summary = () => app.page.locator('[data-screen="lobby"] .tuning').textContent();

async function startMatch(): Promise<void> {
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await app.screen("play");
}

test("the host tunes the garbage where everyone sees it, and Tetra and Blob attack each other", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await chooseGame(HOST, "Tetra Modern");
  await chooseGame(GUEST, "Blob Modern");
  expect(await summary()).toContain("Tetra → Blob 50%");
  expect(await summary()).toContain("Blob → Tetra 100%");
  await app.choose("Ready", GUEST);

  await app.choose("Match tuning");
  await app.screen("tuning");
  await adjust("Overall multiplier", "× 1.5");
  await adjust("Travel time", "120 frames");
  await adjust("Opener protection", "13 placements", "ArrowLeft");
  await adjust("Tetra → Blob", "55%");
  await adjust("To Blob", "30");
  await app.screenshotSizes("tuning");
  await app.choose("Restore defaults");
  await adjust("Travel time", "120 frames");
  await app.press("Escape");
  await app.screen("lobby");
  expect(await summary()).toContain("travels 120 frames");
  expect(await summary()).toContain("Tetra → Blob 50%");
  await app.screenshotSizes("lobby-tuning");
  await app.focus("Ready", GUEST);
  expect(await app.focusedDetail()).toBe("Not ready");

  await prepare(TWO_QUADS, TWO_CHAIN.start!);
  await startMatch();
  await app.press("KeyW", "Space");
  await app.page.waitForTimeout(500);
  await app.screenshotSizes("garbage-on-the-way");
  await app.page.waitForTimeout(1800);
  await app.press("KeyW", "Space");
  await app.page.waitForTimeout(200);
  await app.screenshotSizes("garbage-about-to-land");
  await app.press("Semicolon");
  await app.page.waitForTimeout(1500);
  await app.screenshot("garbage-after-chain");
  await app.press("Semicolon");
  await app.page.waitForTimeout(500);
  await app.screenshot("garbage-landed-blob");
  expect(app.errors).toEqual([]);
});

test("Tetra rows wait with their hole and land", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await chooseGame(HOST, "Tetra Modern");
  await chooseGame(GUEST, "Tetra Modern");
  await prepare(TWO_QUADS, { ...QUAD.start!, rows: [], pieces: "TOOO" });
  await startMatch();
  await app.press("KeyW", "Space", "KeyW", "Space");
  await app.page.waitForTimeout(400);
  await app.screenshotSizes("garbage-rows");
  await app.press("Semicolon");
  await app.page.waitForTimeout(100);
  await app.screenshot("garbage-landed-tetra");
  expect(app.errors).toEqual([]);
});

/** Drop for a three-link chain, which sends 14 units. The yellow blob keeps it from being an all clear. */
const THREE_CHAIN: PreparedBoard = { rows: ["G.....", "G.....", "G.....", "BG....", "RR....", "BBB..Y"], pieces: "RRYGYGYGYG" };

test("a whole match in which garbage lands on both players and decides it", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await chooseGame(HOST, "Tetra Modern");
  await chooseGame(GUEST, "Blob Modern");
  await adjust("First to", "1 win", "ArrowLeft");
  await app.choose("Match tuning");
  await app.screen("tuning");
  await adjust("Overall multiplier", "× 3");
  await app.press("Escape");
  await app.screen("lobby");
  await prepare({ ...TWO_QUADS, pieces: "OIIOTT" }, THREE_CHAIN);
  await startMatch();

  // The chain's 42 units wait beside Tetra's board, then land as 7 rows after a placement without a clear.
  await app.press("Semicolon");
  await app.page.waitForTimeout(2200);
  await app.screenshotSizes("match-tetra-waiting");
  await app.press("KeyA", "KeyA", "KeyA", "KeyA", "Space");
  await app.page.waitForTimeout(200);
  await app.screenshotSizes("match-tetra-landed");

  // Two quads, the second back-to-back, are 36 and 45 units for Blob. At most 24 land at a time.
  await app.press("KeyW", "Space", "KeyW", "Space");
  await app.page.waitForTimeout(600);
  await app.screenshotSizes("match-blob-waiting");
  await app.press("Semicolon");
  await app.page.waitForTimeout(700);
  await app.screenshotSizes("match-blob-landed");
  expect(await app.topScreen()).toBe("play");

  for (let i = 0; i < 4 && (await app.topScreen()) === "play"; i++) {
    await app.press("Semicolon");
    await app.page.waitForTimeout(900);
  }
  await app.screen("match-results");
  expect(await app.page.locator(".screen:last-child h2").textContent()).toBe("Player 1 wins the match");
  await app.screenshotSizes("match-garbage-results");
  expect(app.errors).toEqual([]);
});
