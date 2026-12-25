// Step 6: Fusion against a CPU, from setup to results.
import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { heading, top } from "../support/twoApps";

const HOST = "Player 1 (host)";
const GUEST = "Player 2";
const ALL_FOUR = "Tetra + Blob + Capsule + Panel";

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

test("a person plays a whole Fusion match against a CPU, with all four games", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.focus("Match type");
  await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("Fusion");
  await app.choose("Played by", GUEST);
  await app.focus("CPU level", GUEST);
  expect(await app.focusedDetail()).toBe("3 · Medium");
  for (const seat of [HOST, GUEST]) {
    await app.focus("Game", seat);
    for (let i = 0; i < 11 && (await app.focusedDetail()) !== ALL_FOUR; i++) await app.press("ArrowRight");
    expect(await app.focusedDetail()).toBe(ALL_FOUR);
  }
  await app.focus("First to");
  await app.press("ArrowLeft", "ArrowLeft");
  expect(await app.focusedDetail()).toBe("1 win");
  await app.screenshotSizes("fusion-cpu-lobby");
  await app.choose("Ready", HOST);
  await app.choose("Start");
  await app.screen("play");
  // The person spreads a few pieces out, then piles the rest up in the middle.
  for (const key of ["ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight"]) {
    await app.press(key, key, key, "Space");
    await app.page.waitForTimeout(1500);
  }
  await app.screenshotSizes("fusion-cpu-play");
  await app.page.waitForTimeout(8000);
  await app.screenshotSizes("fusion-cpu-later");
  for (let i = 0; i < 120 && (await app.topScreen()) === "play"; i++) {
    await app.press("Space");
    await app.page.waitForTimeout(200);
  }
  await top(app, "match-results");
  expect(await heading(app)).toBe("CPU 2 (Medium) wins the match");
  await app.screenshotSizes("fusion-cpu-results");
  expect(app.errors).toEqual([]);
});
