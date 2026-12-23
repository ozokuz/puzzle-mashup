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

test("the title shows every game without scrolling, and all of it can be reached", async () => {
  await app.focus("Panel Modern");
  await app.screenshotSizes("title-with-panel");
  // A real mouse may lie over the window, and items move under it when the size changes.
  await app.focus("Panel Modern");
  await app.press("ArrowLeft");
  expect(await app.focusedItem()).toBe("Panel Classic");
  await app.press("ArrowUp", "ArrowDown", "ArrowRight", "ArrowUp");
  expect(await app.focusedItem()).toMatch(/ Modern$/);
  await app.page.setViewportSize({ width: 960, height: 600 });
  const cut = await app.page.evaluate(() => {
    // As if there were four games, whatever is built today.
    const menu = document.querySelector(".title .menu")!;
    const pairs = [...menu.querySelectorAll(".paired")];
    for (let i = pairs.length; i < 8; i++) pairs.at(-1)!.after(pairs.at(-1)!.cloneNode(true));
    return [...document.querySelectorAll(".title h1, .title .menu-item, .title .hint")].filter((element) => {
      const box = element.getBoundingClientRect();
      return box.top < 0 || box.bottom > innerHeight || box.left < 0 || box.right > innerWidth;
    }).length;
  });
  await app.screenshot("title-with-four-games");
  expect(cut).toBe(0);
});

test("Modern Panel plays from title to results by keyboard, with a chain built by hand", async () => {
  await prepare(["######", "######", "..G...", "RRRGYG", "YBYBGB"], "RGBYRGBYRGBYGBYRGB");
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
  while ((await app.focusedItem()) !== "Panel Classic") await app.pressPad("DpadDown");
  await app.pressPad("A");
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
  await setGame("Panel Modern", "Player 1 (host)");
  await app.screenshotSizes("lobby-panel");
  await app.choose("Start");
  await app.screen("play");
  await app.page.waitForTimeout(14_000);
  await app.screenshotSizes("panel-vs-tetra");
  await app.press("Escape");
  await app.screen("pause");
  expect(app.errors).toEqual([]);
});
