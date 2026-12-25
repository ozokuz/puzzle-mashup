// #89: the numbers beside the boards of the players at this computer.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

/** Drop for a double. */
const DOUBLE: PreparedBoard = { rows: ["####..####", "####..####", "....##...."], pieces: "OOOO" };
const EMPTY: PreparedBoard = { rows: [] };
/** Tops out with the first drops. */
const FULL: PreparedBoard = { rows: Array.from({ length: 19 }, () => "ZZZZZZZZZ."), pieces: "OO" };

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

/** Every line of numbers that can be seen, by name. */
const numbers = () =>
  app.page.locator('[data-screen="play"] .round-numbers').evaluateAll((all) =>
    all.filter((line) => line.checkVisibility()).map((line) => Object.fromEntries([...line.children].map((item) => [item.querySelector("dt")!.textContent, item.querySelector("dd")!.textContent]))),
  );
/** Lines whose text is cut off, leaves the window or is too small to read. */
const badLines = () =>
  app.page.locator('[data-screen="play"] .round-numbers').evaluateAll((all) =>
    all.flatMap((line) => {
      const boxes = [...line.children].map((item) => item.getBoundingClientRect());
      const own = line.getBoundingClientRect();
      const isFine = boxes.every((box) => box.left >= own.left && box.right <= own.right && box.bottom <= innerHeight) && parseFloat(getComputedStyle(line).fontSize) >= 13;
      return isFine ? [] : [line.textContent];
    }),
  );

test("alone, pace and score show, count up, stand still in a pause and start again at zero", async () => {
  await app.prepare(DOUBLE);
  await app.choose("Tetra Modern");
  await app.screen("play");
  await expect.poll(numbers).toEqual([{ PPS: "0.00", Score: "0" }]);
  await app.press("Space");
  // 300 for the double and 2 for each row of the drop.
  await expect.poll(async () => Number((await numbers())[0]!.Score)).toBeGreaterThan(300);
  const [{ PPS, Score }] = (await numbers()) as [{ PPS: string; Score: string }];
  expect(PPS).toMatch(/^\d+\.\d\d$/);
  expect(Number(PPS)).toBeGreaterThan(0);
  expect(Number(Score)).toBeLessThan(400);
  await app.screenshotSizes("numbers-alone");

  await app.prepare(FULL);
  for (let i = 0; i < 40 && (await app.topScreen()) === "play"; i++) await app.press("Space");
  await app.screen("results");
  await app.page.waitForTimeout(500);
  await app.prepare(EMPTY);
  await app.press("Enter");
  await app.page.waitForSelector('[data-screen="results"]', { state: "detached" });
  await expect.poll(numbers).toEqual([{ PPS: "0.00", Score: "0" }]);
  expect(app.errors).toEqual([]);
});

test("Panel shows swaps per second", async () => {
  await app.choose("Panel Modern");
  await app.screen("play");
  await expect.poll(numbers).toEqual([{ SPS: "0.00", Score: "0" }]);
  for (let i = 0; i < 4; i++) await app.press("KeyS");
  await app.press("KeyZ");
  await expect.poll(async () => Number((await numbers())[0]!.SPS)).toBeGreaterThan(0);
  await app.screenshotSizes("numbers-panel");
  expect(app.errors).toEqual([]);
});

test("against others, everyone here has pace, APM and VS Score, and CPUs have none", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Add a CPU");
  await app.prepare(DOUBLE, EMPTY, EMPTY);
  for (const player of ["Player 1 (host)", "Player 2"]) await app.choose("Ready", player);
  await app.choose("Start");
  await app.screen("play");
  const nothing = { PPS: "0.00", APM: "0.0", "VS Score": "0.0" };
  await expect.poll(numbers).toEqual([nothing, nothing]);
  await app.press("Space");
  await expect.poll(async () => Number((await numbers())[0]!.APM)).toBeGreaterThan(0);
  const [first, second] = await numbers();
  // One row sent and two garbage rows cleared, with one piece.
  expect(first!["VS Score"]).toBe("300.0");
  expect(first!.APM).toMatch(/^\d+\.\d$/);
  expect(second).toEqual(nothing);
  await app.screenshotSizes("numbers-two-and-cpu");
  expect(app.errors).toEqual([]);
});

test("the numbers of eight players at one computer can be read, also with 22 CPUs around them", { timeout: 150_000 }, async () => {
  await app.choose("Host");
  await app.screen("lobby");
  for (const count of [8, 30]) {
    const label = count === 8 ? "Add a player here" : "Add a CPU";
    for (let i = 0; i < 40; i++) {
      await app.focus(label);
      if ((await app.focusedDetail()).startsWith(count === 8 ? "8 of" : "3 · Medium · 30")) break;
      await app.press("Enter");
    }
    for (let player = 1; player <= 8; player++) {
      await app.focus(player === 1 ? "Player 1 (host)" : `Player ${player}`, "Players");
      if ((await app.focusedDetail()).includes("Not ready")) await app.press("ArrowRight");
    }
    await app.prepare(...Array.from({ length: count }, () => EMPTY));
    await app.choose("Start");
    await app.screen("play");
    await expect.poll(async () => (await numbers()).length).toBe(8);
    for (const [width, height] of [[960, 600], [1280, 800]] as const) {
      await app.page.setViewportSize({ width, height });
      await app.page.waitForTimeout(100);
      expect(await badLines()).toEqual([]);
    }
    await app.screenshotSizes(`numbers-8-here-of-${count}`);
    if (count === 30) break;
    await app.press("KeyP");
    await app.screen("pause");
    await app.choose("Quit to title");
    await app.choose("Host");
    await app.screen("lobby");
  }
  expect(app.errors).toEqual([]);
});
