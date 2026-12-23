import { afterEach, beforeEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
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

const stat = (name: string) => app.page.locator(".stats div", { hasText: name }).locator("dd").textContent();
const resultsShown = async () => (await app.page.locator('[data-screen="results"]').count()) > 0;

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

test("Modern Capsule plays from title to results by keyboard, with viruses, a clear and raises", async () => {
  // Every form in every color, and a clear of two lines with a virus on the way.
  await prepare({
    rows: ["y.....r.", "y.....4.", "y....2b.", "bbb..RYB", "Rrr..1yY", "yybb.B.R"],
    pieces: "RBYRBYRR",
  });
  await app.focus("Capsule Modern");
  await app.press("Enter");
  await app.screen("play");
  await app.press("KeyZ");
  await app.screenshotSizes("modern-capsule-play");
  await app.press("Space");
  await app.page.waitForTimeout(100);
  await app.screenshot("modern-capsule-clearing");
  await app.page.waitForTimeout(650);
  await app.screenshot("modern-capsule-chain");
  await app.page.waitForTimeout(1000);
  await app.press("ShiftLeft");
  await app.page.waitForTimeout(100);
  await app.screenshot("modern-capsule-raised");

  for (let i = 0; i < 60 && !(await resultsShown()); i++) {
    await app.press("KeyX", "Space");
    await app.page.waitForTimeout(320);
    if (i === 4) await app.screenshot("modern-capsule-stack");
  }
  await app.screen("results", 5000);
  await app.screenshot("capsule-results");
  expect(Number(await stat("Viruses"))).toBeGreaterThanOrEqual(1);
  expect(Number(await stat("Lines"))).toBeGreaterThanOrEqual(3);
  expect(Number(await stat("Capsules"))).toBeGreaterThan(3);
  expect(app.errors).toEqual([]);
});

test("Classic Capsule plays to the results with a controller, raising with LB", async () => {
  await app.connectController();
  while ((await app.focusedItem()) !== "Capsule Classic") await app.pressPad("DpadDown");
  await app.pressPad("A");
  await app.screen("play");
  await app.screenshot("classic-capsule-start");
  await app.pressPad("A", "DpadLeft");
  await app.setPadButton("LB", true);
  for (let i = 0; i < 60 && !(await resultsShown()); i++) await app.page.waitForTimeout(500);
  await app.setPadButton("LB", false);
  await app.screen("results", 5000);
  expect(app.errors).toEqual([]);
});

test("a friend's Tetra and Capsule attack each other", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await chooseGame(HOST, "Tetra Modern");
  await chooseGame(GUEST, "Capsule Modern");
  await app.screenshotSizes("lobby-with-capsule");
  await prepare(
    { rows: [...Array<string>(4).fill("#####.####"), "....##...."], pieces: "IOOOOO" },
    { rows: ["yy......", "yy......", "yy......", "bbb.....", "Rrr.....", "yybb...R"], pieces: "YYRBYBRY" },
  );
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await app.screen("play");
  await app.press("KeyW", "Space");
  await app.page.waitForTimeout(500);
  await app.screenshotSizes("capsule-waiting");
  // The shared keyboard's bindings: L moves right, semicolon drops, U turns.
  await app.press("KeyL", "KeyL", "KeyL", "Semicolon");
  await app.page.waitForTimeout(450);
  await app.screenshot("capsule-landed");
  await app.page.waitForTimeout(400);
  await app.press("KeyU", "Semicolon");
  await app.page.waitForTimeout(1500);
  await app.screenshotSizes("capsule-attacks-tetra");
  await app.press("KeyM");
  await app.page.waitForTimeout(200);
  await app.screenshot("capsule-raised-by-player-2");
  expect(await app.topScreen()).toBe("play");
  expect(app.errors).toEqual([]);
});
