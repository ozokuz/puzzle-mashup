import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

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

/** Holds soft drop until the round ends, as a player piling pieces up would. */
async function pileUp(): Promise<void> {
  const deadline = Date.now() + 60_000;
  while ((await app.page.locator('[data-screen="results"]').count()) === 0) {
    if (Date.now() > deadline) throw new Error("The round never ended");
    await app.page.keyboard.down("ArrowDown"); // repeats while already down, like a held key
    await app.page.waitForTimeout(100);
  }
  await app.page.keyboard.up("ArrowDown");
}

test("Classic Tetra can be played from title to results and again, by keyboard alone", async () => {
  expect(await app.focusedItem()).toBe("Tetra Classic");
  await app.screenshot("title");
  await app.press("ArrowUp");
  expect(await app.focusedItem()).toBe("Quit");
  await app.press("ArrowDown", "Enter");
  await app.countTones();

  await app.screen("play");
  await app.press("KeyA", "KeyA", "KeyA", "KeyW");
  await app.page.keyboard.down("KeyS");
  await app.page.waitForTimeout(1200);
  await app.page.keyboard.up("KeyS");
  expect(await app.canvasColors()).toBeGreaterThan(5);
  await app.screenshot("classic-tetra-play");

  expect(await app.countTones()).toBeGreaterThan(0);

  await app.press("KeyP");
  await app.screen("pause");
  expect(await app.focusedItem()).toBe("Resume");
  await app.screenshot("pause");
  await app.press("Enter");
  await app.page.waitForSelector('[data-screen="pause"]', { state: "detached" });

  await pileUp();
  expect(await app.focusedItem()).toBe("Play again");
  await app.screenshot("results");
  const pieces = await app.page.locator(".stats dd").last().textContent();
  expect(Number(pieces)).toBeGreaterThan(5);

  await app.page.waitForTimeout(500);
  await app.press("Enter");
  await app.page.waitForSelector('[data-screen="results"]', { state: "detached" });
  await app.screen("play");
  await pileUp();
  await app.page.waitForTimeout(500);
  await app.press("ArrowDown", "ArrowDown", "Enter");
  await app.screen("title");
  expect(await app.focusedItem()).toBe("Tetra Classic");
  expect(app.errors).toEqual([]);
});

test("a paused round stands still", async () => {
  await app.press("Enter");
  await app.screen("play");
  await app.press("KeyP");
  await app.screen("pause");
  const picture = () => app.page.screenshot();
  await app.page.waitForTimeout(100);
  const before = await picture();
  await app.page.waitForTimeout(1500); // longer than one gravity step
  expect((await picture()).equals(before)).toBe(true);
  await app.press("KeyP");
  await app.page.waitForSelector('[data-screen="pause"]', { state: "detached" });
  expect(app.errors).toEqual([]);
});

test("fullscreen is remembered after a restart", async () => {
  const isFullscreen = () => app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.isFullScreen());
  expect(await isFullscreen()).toBe(false);
  await app.press("F11");
  await expect.poll(isFullscreen).toBe(true);
  await app.close();

  app = await DesktopApp.launch(userData.folder);
  await expect.poll(isFullscreen).toBe(true);
  await app.screenshot("title-fullscreen");
  await app.press("F11");
  await expect.poll(isFullscreen).toBe(false);
  expect(app.errors).toEqual([]);
});
