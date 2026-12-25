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

const stat = (name: string) => app.page.locator(".stats div", { hasText: name }).locator("dd").textContent();

test("Modern Panel plays from title to results by keyboard, with a chain built by hand", async () => {
  await app.prepare({ rows: ["######", "######", "..G...", "RRRGYG", "YBYBGB"], pieces: "RGBYRGBYRGBYGBYRGB" });
  await app.choose("Panel Modern");
  await app.screen("play");
  await app.countTones();
  // From column 3, row 5 to the G and Y beside the reds, while those clear.
  await app.press("ArrowRight", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowRight", "KeyX");
  await app.screenshotSizes("panel-clearing");
  await app.page.waitForTimeout(3300);
  await app.screenshot("panel-chain");
  expect(await app.countTones()).toBeGreaterThan(5);
  expect(await app.canvasColors()).toBeGreaterThan(8);

  // Up to the top, and nothing more.
  await app.page.keyboard.down("ShiftLeft");
  await app.page.waitForTimeout(1500);
  await app.screenshot("panel-raised");
  await app.screen("results", 20_000);
  await app.page.keyboard.up("ShiftLeft");
  await app.screenshot("panel-results");
  expect(Number(await stat("Longest chain"))).toBeGreaterThanOrEqual(2);
  expect(await stat("Swaps")).toBe("1");
  expect(app.errors).toEqual([]);
});

test("Classic Panel plays to the results with a controller", async () => {
  await app.connectController();
  await app.playAloneByPad("Panel", "Classic");
  await app.screen("play");
  await app.pressPad("DpadLeft", "DpadDown", "A", "DpadUp", "B");
  await app.screenshotSizes("classic-panel-play");
  await app.setPadButton("RB", true);
  await app.screen("results", 40_000);
  await app.setPadButton("RB", false);
  expect(Number(await stat("Swaps"))).toBeGreaterThan(0);
  expect(app.errors).toEqual([]);
});

test("Panel CPUs play Tetra and each other from the lobby", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  const setGame = async (name: string, group: string) => {
    await app.focus("Game", group);
    for (let i = 0; i < 10 && (await app.focusedDetail()) !== name; i++) await app.press("ArrowRight");
    expect(await app.focusedDetail()).toBe(name);
  };
  await app.choose("Played by", "Player 1 (host)");
  await app.choose("Played by", "Player 2");
  await setGame("Panel Modern", "Player 1");
  await app.screenshotSizes("lobby-panel");
  await app.choose("Start");
  await app.screen("play");
  await app.page.waitForTimeout(14_000);
  await app.screenshotSizes("panel-vs-tetra");
  await app.press("Escape");
  await app.screen("pause");
  expect(app.errors).toEqual([]);
});
