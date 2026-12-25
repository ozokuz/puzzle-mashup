import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

const HOST = "Player 1 (host)";
const GUEST = "Player 2";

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
const wins = () =>
  app.page.locator('[data-screen="play"] .pips').evaluateAll((all) => all.map((pips) => Number((pips as HTMLElement).dataset.wins)));

async function detailOf(label: string, group?: string): Promise<string> {
  await app.focus(label, group);
  return app.focusedDetail();
}

async function readyUp(): Promise<void> {
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
}

/** Presses one player's hard drop until their pile ends the round. */
async function pileUp(hardDrop: string): Promise<void> {
  for (let i = 0; i < 60 && (await app.topScreen()) === "play"; i++) await app.press(hardDrop);
}

test("two players set up a match, play it at one keyboard, and choose a rematch", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  expect(await detailOf("Game choice")).toBe("Each player picks");
  expect(await detailOf("First to")).toBe("3 wins");
  await app.focus("Game", HOST);
  while ((await app.focusedDetail()) !== "Tetra Modern") await app.press("ArrowRight");

  // Both must be ready, and a later change to the setup clears only the guest's readiness.
  await app.choose("Start");
  expect(await app.topScreen()).toBe("lobby");
  await readyUp();
  expect(await detailOf("Start")).toBe("");
  await app.focus("First to");
  await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("2 wins");
  await app.screenshotSizes("lobby");
  expect(await detailOf("Ready", HOST)).toBe("✔ Ready");
  expect(await detailOf("Ready", GUEST)).toBe("Not ready");
  expect(await detailOf("Start")).toBe("Waiting for Player 2");
  await app.choose("Ready", GUEST);
  await app.choose("Start");

  await app.screen("play");
  await app.press("KeyA", "KeyJ", "KeyI", "Space", "Semicolon", "KeyC", "KeyH", "KeyD", "KeyL", "Space", "Semicolon");
  await app.screenshotSizes("versus-play");

  // Either player can pause with their own key.
  for (const key of ["KeyP", "Backspace"]) {
    await app.press(key);
    await app.screen("pause");
    await app.press(key);
    await expect.poll(() => app.topScreen()).toBe("play");
  }

  await pileUp("Space");
  await app.screen("round-result");
  expect(await heading()).toBe("Player 2 wins the round");
  await app.screenshotSizes("versus-round-result");
  await expect.poll(() => app.topScreen(), { timeout: 5000 }).toBe("play");
  expect(await wins()).toEqual([0, 1]);
  await pileUp("Space");
  await app.screen("match-results");
  expect(await heading()).toBe("Player 2 wins the match");
  expect(await app.focusedItem()).toBe("Rematch");
  await app.screenshotSizes("versus-match-results");

  await app.page.waitForTimeout(500);
  await app.press("Enter");
  await expect.poll(() => app.topScreen()).toBe("play");
  expect(await wins()).toEqual([0, 0]);
  await pileUp("Semicolon");
  await app.screen("round-result");
  expect(await heading()).toBe("Player 1 wins the round");
  await expect.poll(() => app.topScreen(), { timeout: 5000 }).toBe("play");
  await pileUp("Semicolon");
  await app.screen("match-results");
  await app.page.waitForTimeout(500);
  await app.choose("Match setup");
  await app.screen("lobby");
  expect(await detailOf("Start")).toBe("Waiting for Player 1 and Player 2");
  expect(app.errors).toEqual([]);
});

test("the last match setup survives a restart, and only the host pauses when they say so", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Game choice");
  expect(await app.focusedDetail()).toBe("Same for everyone");
  await app.focus("Game");
  while ((await app.focusedDetail()) !== "Tetra Classic") await app.press("ArrowRight");
  await app.focus("First to");
  await app.press("ArrowRight", "ArrowRight");
  await app.choose("Pausing");
  await app.screenshot("lobby-shared");
  await app.close();

  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  expect(await detailOf("Game choice")).toBe("Same for everyone");
  expect(await detailOf("Game")).toBe("Tetra Classic");
  expect(await detailOf("First to")).toBe("5 wins");
  expect(await detailOf("Pausing")).toBe("Only the host");
  await readyUp();
  await app.choose("Start");
  await app.screen("play");
  // Escape could come from the guest at the same keyboard, so it doesn't pause either.
  await app.press("Backspace", "Escape");
  expect(await app.topScreen()).toBe("play");
  await app.press("KeyP");
  await app.screen("pause");
  expect(app.errors).toEqual([]);
});

test("the lobby can be completed with a controller alone", async () => {
  await app.connectController();
  const go = async (label: string, group?: string) => {
    for (let i = 0; i < 40; i++) {
      const at = await app.page.locator(".screen:last-child .focused").getAttribute("data-group");
      if ((await app.focusedItem()) === label && (!group || at === group)) return;
      await app.pressPad("DpadDown");
    }
    throw new Error(`Never reached ${label}`);
  };
  await go("Host a room");
  await app.pressPad("A");
  await app.screen("lobby");
  await go("Controls", GUEST);
  await app.pressPad("DpadRight");
  expect(await app.focusedDetail()).toBe("Controller 1");
  await go("Ready", HOST);
  await app.pressPad("A");
  await go("Ready", GUEST);
  await app.pressPad("A");
  await go("Start");
  await app.pressPad("A");
  await app.screen("play");
  for (let i = 0; i < 60 && (await app.topScreen()) === "play"; i++) await app.pressPad("RB");
  await app.screen("round-result");
  expect(await heading()).toBe("Player 1 wins the round");
  expect(app.errors).toEqual([]);
});
