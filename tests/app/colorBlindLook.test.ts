// The color-blind look, off until someone turns it on. Look at the screenshots of both looks in artLook.test.ts and fusionLook.test.ts.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

const LOOK = "Color-blind look";

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(() => {
  userData = temporaryUserData();
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

/** The lowest rows of the board, below the menu in the middle. */
const board = async () => (await app.page.screenshot({ clip: { x: 0, y: 700, width: 1280, height: 100 } })).toString("base64");
/** The pictures of games in every menu that is open, and the falling pieces of the title. */
const icons = () => app.page.locator("canvas.art").evaluateAll((all) => all.map((icon) => (icon as HTMLCanvasElement).toDataURL()).join());

test("the look changes at once in an open round and in open menus, and comes back exactly", async () => {
  // Saved before there was a choice of look.
  writeFileSync(join(userData.folder, "settings.json"), JSON.stringify({ profiles: [{ id: "p1", name: "Old", changes: {} }] }));
  app = await DesktopApp.launch(userData.folder);
  await app.page.setViewportSize({ width: 1280, height: 800 });
  const familiarIcons = await icons();

  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Options");
  await app.focus(LOOK);
  expect(await app.focusedDetail()).toBe("Off");
  const lobbyIcons = await icons();
  await app.press("Enter");
  expect(await app.focusedDetail()).toBe("On");
  expect(await icons()).not.toBe(lobbyIcons);
  await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("Off");
  expect(await icons()).toBe(lobbyIcons);
  await app.press("Escape");
  await app.choose("Title screen");
  await app.screen("title");
  expect(await icons()).toBe(familiarIcons);

  await app.prepare({ rows: ["..G...", "..R..Y", "Y.R#.B", "GGRG#B"], pieces: "RBGYBPYG" });
  await app.choose("Blob Modern");
  await app.screen("play");
  await app.press("Escape");
  await app.screen("pause");
  await app.choose("Options");
  await app.focus(LOOK);
  const familiar = await board();
  await app.screenshot("look-off-in-a-round");
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("On");
  await app.page.waitForTimeout(200);
  expect(await board()).not.toBe(familiar);
  await app.screenshot("look-on-in-a-round");
  await app.press("ArrowRight");
  await app.page.waitForTimeout(200);
  expect(await board()).toBe(familiar);
  expect(app.errors).toEqual([]);
});

test("with a controller the look is turned on, and it survives a restart", async () => {
  app = await DesktopApp.launch(userData.folder);
  await app.connectController();
  await app.choose("Options");
  await app.focus(LOOK);
  const familiar = await icons();
  await app.pressPad("A");
  expect(await app.focusedDetail()).toBe("On");
  await app.pressPad("DpadRight");
  expect(await app.focusedDetail()).toBe("Off");
  await app.pressPad("DpadRight");
  const chosen = await icons();
  expect(chosen).not.toBe(familiar);
  await app.close();

  app = await DesktopApp.launch(userData.folder);
  expect(await icons()).toBe(chosen);
  await app.choose("Options");
  await app.focus(LOOK);
  expect(await app.focusedDetail()).toBe("On");
  expect(app.errors).toEqual([]);
});
