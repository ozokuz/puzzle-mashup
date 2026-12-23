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
const resultsShown = async () => (await app.page.locator('[data-screen="results"]').count()) > 0;

/** Starts the next round from a prepared board. */
async function prepare(rows: string[], pieces: string): Promise<void> {
  await app.page.evaluate(
    (start) => {
      const post = Worker.prototype.postMessage as (message: unknown) => void;
      Worker.prototype.postMessage = function (message: { type: string; setup?: { seats: { board: object }[] } }) {
        if (message.type === "start") Object.assign(message.setup!.seats[0]!.board, { start });
        post.call(this, message);
      };
    },
    { rows, pieces },
  );
}

test("Modern Blob plays from title to results by keyboard, with a chain on the way", async () => {
  await prepare(["..G...", "..R..Y", "Y.R#.B", "GGRG#B"], "RBGYBPYG");
  await app.focus("Blob Modern");
  await app.screenshotSizes("title-with-blob");
  await app.press("Enter");
  await app.screen("play");
  await app.countTones();
  await app.press("ArrowRight", "KeyX", "KeyZ");
  await app.screenshot("modern-blob-play");
  await app.press("Space");
  await app.page.waitForTimeout(100);
  await app.screenshot("modern-blob-popping");
  await app.page.waitForTimeout(700);
  await app.screenshot("modern-blob-chain");
  expect(await app.countTones()).toBeGreaterThan(5);
  expect(await app.canvasColors()).toBeGreaterThan(8);

  for (let i = 0; i < 60 && !(await resultsShown()); i++) {
    await app.press("Space");
    await app.page.waitForTimeout(320);
    if (i === 3) await app.screenshot("modern-blob-stack");
  }
  await app.screen("results", 5000);
  await app.screenshot("blob-results");
  expect(await stat("Longest chain")).toBe("2");
  expect(Number(await stat("Score"))).toBeGreaterThanOrEqual(360);
  expect(Number(await stat("Pairs"))).toBeGreaterThan(3);
  expect(app.errors).toEqual([]);
});

test("Classic Blob plays to the results with a controller", async () => {
  await app.connectController();
  while ((await app.focusedItem()) !== "Blob Classic") await app.pressPad("DpadDown");
  await app.pressPad("A");
  await app.screen("play");
  await app.pressPad("B", "DpadLeft", "DpadLeft");
  await app.setPadButton("DpadDown", true);
  await app.page.waitForTimeout(2500);
  await app.screenshot("classic-blob-play");
  for (let i = 0; i < 120 && !(await resultsShown()); i++) await app.page.waitForTimeout(500);
  await app.setPadButton("DpadDown", false);
  await app.screen("results", 5000);
  expect(Number(await stat("Pairs"))).toBeGreaterThan(3);
  expect(app.errors).toEqual([]);
});
