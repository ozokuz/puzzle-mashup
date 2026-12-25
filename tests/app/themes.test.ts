// Five themes for the menus and what is around the boards (GDD 8).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { expectReadable } from "../support/readable";

const THEMES = ["Darker ocean", "Violet", "Graphite", "Pine", "Plum"];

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
/** A part of what is seen, as a picture to compare. */
async function picture(x: number, y: number, width: number, height: number): Promise<string> {
  await drawn();
  return (await app.page.screenshot({ clip: { x, y, width, height } })).toString("base64");
}
const focusColor = () => app.page.locator(".screen:last-child .focused").evaluate((item) => getComputedStyle(item).backgroundColor);

test("a theme changes menus and the canvas at once, also with a round behind Options, but not the board, and survives a restart", async () => {
  await app.prepare({ rows: ["..G...", "..R..Y", "Y.R#.B", "GGRG#B"], pieces: "RBGYBPYG" });
  await app.choose("Blob Modern");
  await app.screen("play");
  await app.press("Escape");
  await app.screen("pause");
  // Nothing covers the canvas for these two: a corner of the window, and the middle of the board with its tiles.
  const bare = async () => {
    await app.page.locator("#screens").evaluate((screens) => ((screens as HTMLElement).style.visibility = "hidden"));
    const seen = { around: await picture(4, 4, 8, 8), board: await picture(580, 300, 120, 440) };
    await app.page.locator("#screens").evaluate((screens) => ((screens as HTMLElement).style.visibility = ""));
    return seen;
  };
  await app.choose("Options");
  await app.focus("Theme");
  const all = [];
  for (const name of THEMES) {
    expect(await app.focusedDetail()).toBe(name);
    all.push({ ...(await bare()), focus: await focusColor() });
    await app.screenshot(`theme-round-${name}`);
    await app.press("ArrowRight");
  }
  expect(await app.focusedDetail()).toBe(THEMES[0]);
  expect(new Set(all.map(({ around }) => around)).size).toBe(THEMES.length);
  expect(new Set(all.map(({ focus }) => focus)).size).toBe(THEMES.length);
  expect(new Set(all.map(({ board }) => board)).size).toBe(1);

  await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("Plum");
  const plum = await focusColor();
  await app.close();
  expect(JSON.parse(readFileSync(join(userData.folder, "settings.json"), "utf8")).theme).toBe("plum");
  app = await DesktopApp.launch(userData.folder);
  expect(await focusColor()).toBe(plum);
  await app.choose("Options");
  await app.focus("Theme");
  expect(await app.focusedDetail()).toBe("Plum");
  expect(app.errors).toEqual([]);
});

test("every theme is readable on the title, in Options and in the lobby", async () => {
  for (const name of THEMES) {
    await app.choose("Options");
    await app.focus("Theme");
    while ((await app.focusedDetail()) !== name) await app.press("ArrowRight");
    await expectReadable(app, `options-${name}`);
    await app.press("Escape");
    await app.focus("Host");
    await expectReadable(app, `title-${name}`);
    await app.press("Enter");
    await app.screen("lobby");
    await expectReadable(app, `lobby-${name}`);
    await app.choose("Title screen");
    await app.screen("title");
  }
  expect(app.errors).toEqual([]);
});
