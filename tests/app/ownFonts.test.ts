// The game's own fonts, and an interface that scales with the window (GDD 8).
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { canvasText, expectReadable, watchCanvasText } from "../support/readable";

const SIZES = [[1920, 1080], [1280, 800], [960, 600]] as const;

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(async () => {
  userData = temporaryUserData();
  app = await DesktopApp.launch(userData.folder);
  await app.page.setViewportSize({ width: 1280, height: 800 });
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

const drawn = () => app.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

test("all text is in the game's own fonts and large enough, in menus and on the canvas", async () => {
  await watchCanvasText(app);
  await app.choose("Options");
  await app.choose("Player profiles");
  await expectReadable(app, "profiles");
  await app.choose("Standard");
  await app.screen("profile");
  await app.choose("Rename");
  await app.screen("text-entry");
  await expectReadable(app, "text-entry");
  // Renaming closes the profile.
  await app.press("Escape");
  await app.choose("Standard");
  await app.screen("profile");
  for (const [item, screen] of [["Controls", "bindings"], ["Handling", "handling"]] as const) {
    await app.choose(item);
    await app.screen(screen);
    await expectReadable(app, screen);
    await app.press("Escape");
  }
  await app.press("Escape", "Escape", "Escape");
  await app.choose("Join");
  await app.screen("join");
  await expectReadable(app, "join");
  await app.press("Escape");
  await app.screen("title");

  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Ready", "Player 1 (host)");
  expect(await app.focusedDetail()).toContain("✔");
  await expectReadable(app, "lobby-ready");
  await app.choose("Title screen");
  await app.screen("title");

  await app.choose("Tetra Modern");
  await app.screen("play");
  await app.page.waitForSelector(".round-numbers dd");
  await expectReadable(app, "alone");
  await app.press("KeyC", "Escape");
  await app.screen("pause");
  await expectReadable(app, "pause");
  await app.press("Escape");
  for (let i = 0; i < 40 && (await app.topScreen()) !== "results"; i++) await app.press("Space");
  await app.screen("results");
  await app.page.waitForTimeout(500);
  await expectReadable(app, "results");
  await app.choose("Title screen");
  await app.screen("title");

  await app.choose("Replays");
  await app.screen("replays");
  await expectReadable(app, "replays");
  await app.press("Enter");
  await app.screen("replay-file");
  await app.press("Enter");
  await app.screen("replay");
  await app.page.waitForSelector(".replay-bar[data-state=playing]");
  await expectReadable(app, "replay");
  await app.press("Space");
  await app.page.waitForSelector(".replay-bar[data-state=paused]");
  await expectReadable(app, "replay-paused");
  const { all, inSystemFonts } = await canvasText(app);
  for (const letter of "HoldNext") expect(all).toContain(letter);
  expect(inSystemFonts).toEqual([]);
  expect(app.errors).toEqual([]);
});

test("the size of the interface follows the window", async () => {
  const measured = [];
  for (const [width, height] of SIZES) {
    await app.page.setViewportSize({ width, height });
    await drawn();
    measured.push(await app.page.locator(".menu-item.focused").evaluate((item) => ({ width: item.getBoundingClientRect().width / innerHeight, text: parseFloat(getComputedStyle(item).fontSize) })));
  }
  const [large, usual, small] = measured as [(typeof measured)[0], (typeof measured)[0], (typeof measured)[0]];
  expect(large.width).toBeCloseTo(usual.width, 2);
  expect(small.width).toBeCloseTo(usual.width, 2);
  expect(large.text).toBeGreaterThan(usual.text * 1.3);
  expect(small.text).toBeGreaterThanOrEqual(13);
});

test("the fonts' licenses are built along", () => {
  const dist = resolve(import.meta.dirname, "../../dist/licenses");
  for (const [file, owner] of [["OFL-Barlow.txt", "Barlow Project Authors"], ["OFL-symbols.txt", "Noto Project Authors"]] as const) {
    expect(existsSync(join(dist, file))).toBe(true);
    const text = readFileSync(join(dist, file), "utf8");
    expect(text).toContain(owner);
    expect(text).toContain("SIL OPEN FONT LICENSE Version 1.1");
  }
});
