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

const gone = (screen: string) =>
  app.page.waitForSelector(`[data-screen="${screen}"]`, { state: "detached", timeout: 5000 });
const onTop = () => app.page.evaluate(() => document.querySelector<HTMLElement>(".screen:last-child")!.dataset.screen);
const detail = () => app.page.locator(".screen:last-child .focused small").textContent();

/** Presses until the results appear. */
async function topOut(press: () => Promise<void>): Promise<void> {
  for (let i = 0; i < 80 && (await onTop()) !== "results"; i++) await press();
  await app.screen("results", 5000);
  await app.page.waitForTimeout(500);
}

test("Modern Tetra and every menu work with a controller alone", async () => {
  await app.connectController();
  await app.countTones();
  // Classic and Modern stand side by side, so Down alone stays with Classic.
  while ((await app.focusedItem()) !== "Tetra Classic") await app.pressPad("DpadDown");
  await app.pressPad("DpadRight");
  expect(await app.focusedItem()).toBe("Tetra Modern");

  // Options from the title, using the stick.
  while ((await app.focusedItem()) !== "Options") {
    await app.setStick(0, 1);
    await app.setStick(0, 0);
  }
  await app.pressPad("A");
  await app.screen("options");
  await app.pressPad("DpadLeft");
  await expect.poll(detail).toBe("On");
  await app.pressPad("DpadRight");
  await expect.poll(detail).toBe("Off");
  await app.screenshot("options");
  while ((await app.focusedItem()) !== "Back") await app.pressPad("DpadDown");
  await app.pressPad("A");
  await gone("options");
  while ((await app.focusedItem()) !== "Tetra Modern") await app.pressPad("DpadUp");
  await app.pressPad("A");

  // B turns the piece here. It must not go back or pause.
  await app.screen("play");
  await app.pressPad("X", "B", "Y", "A", "DpadLeft", "RB", "LB", "DpadRight", "DpadUp");
  expect(await onTop()).toBe("play");
  expect(await app.countTones()).toBeGreaterThan(5);
  await app.screenshot("modern-tetra-play");

  await app.pressPad("Start");
  await app.screen("pause");
  await app.pressPad("DpadDown", "A");
  await app.screen("options");
  await app.pressPad("B");
  await gone("options");
  expect(await onTop()).toBe("pause");
  await app.pressPad("Start");
  await gone("pause");

  await topOut(() => app.pressPad("RB"));
  expect(await app.focusedItem()).toBe("Play again");
  await app.pressPad("DpadDown", "A");
  await app.screen("options");
  await app.pressPad("B");
  await gone("options");
  await app.pressPad("DpadUp", "A");
  await gone("results");
  await app.pressPad("Start");
  await app.screen("pause");
  await app.pressPad("DpadUp", "A"); // Quit to title
  await app.screen("title");
  expect(app.errors).toEqual([]);
});

test("Modern Tetra and every menu work with the keyboard alone, and Options are remembered", async () => {
  await app.choose("Options");
  await app.screen("options");
  await app.press("Enter");
  await expect.poll(detail).toBe("On");
  await app.press("F11");
  await expect.poll(detail).toBe("Off");
  await app.press("Escape");
  await gone("options");

  await app.choose("Tetra Modern");
  await app.screen("play");
  await app.press("KeyC", "KeyX", "Space");
  await app.press("Escape");
  await app.screen("pause");
  await app.press("ArrowDown", "Enter");
  await app.screen("options");
  await app.press("Escape");
  await gone("options");
  await app.press("Escape");
  await gone("pause");
  await topOut(() => app.press("Space"));
  await app.press("ArrowDown", "Enter");
  await app.screen("options");
  await app.press("Escape");
  await gone("options");
  await app.press("ArrowDown", "Enter");
  await app.screen("title");
  await app.choose("Options");
  await app.screen("options");
  await app.press("Enter");
  await expect.poll(detail).toBe("On");
  expect(app.errors).toEqual([]);
  await app.close();

  app = await DesktopApp.launch(userData.folder);
  await app.choose("Options");
  await app.screen("options");
  expect(await detail()).toBe("On");
});

test("clear notices, hold and streaks are drawn, and quick taps all count", async () => {
  // Starts the round from a prepared board: two quads and a perfect clear.
  await app.page.evaluate(() => {
    const post = Worker.prototype.postMessage as (message: unknown) => void;
    Worker.prototype.postMessage = function (message: { type: string; setup?: { seats: { board: object }[] } }) {
      const rows = Array.from({ length: 8 }, () => "OOJJLLSZ#.");
      if (message.type === "start") Object.assign(message.setup!.seats[0]!.board, { start: { rows, pieces: "TIIO" } });
      post.call(this, message);
    };
  });
  await app.choose("Tetra Modern");
  await app.screen("play");
  await app.press("KeyC");
  const quad = ["KeyW", ...Array.from({ length: 5 }, () => "KeyD"), "Space"];
  await app.press(...quad);
  await app.screenshot("modern-tetra-quad");
  await app.press(...quad);
  await app.page.waitForTimeout(50);
  await app.screenshot("modern-tetra-notices");
  expect(await app.canvasColors()).toBeGreaterThan(5);
  // Both quads need every tap, so 8 lines means none was lost.
  await topOut(() => app.press("Space"));
  expect(await app.page.locator(".stats dd").nth(1).textContent()).toBe("8");
  expect(app.errors).toEqual([]);
});
