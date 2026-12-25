import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

const HOST = "Player 1 (host)";
/** With a CPU in it, the first seat isn't the host's any more. */
const FIRST = "Player 1";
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

const detailOf = async (label: string, group: string) => {
  await app.focus(label, group);
  return app.focusedDetail();
};
const captions = () => app.page.locator('[data-screen="play"] .caption').allTextContents();

async function setGame(name: string, group: string): Promise<void> {
  await app.focus("Game", group);
  for (let i = 0; i < 10 && (await app.focusedDetail()) !== name; i++) await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe(name);
}

async function setLevel(level: number, group: string): Promise<void> {
  await app.focus("CPU level", group);
  while (Number((await app.focusedDetail())[0]) > level) await app.press("ArrowLeft");
  while (Number((await app.focusedDetail())[0]) < level) await app.press("ArrowRight");
}

test("a player beats nobody by waiting: a CPU opponent wins the round, and is remembered", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Played by", GUEST);
  expect(await detailOf("CPU level", GUEST)).toBe("3 · Medium");
  await setGame("Blob Modern", GUEST);
  await setLevel(5, GUEST);
  await app.choose("Ready", HOST);
  expect(await detailOf("Start", "Start")).toBe("Everyone is ready");
  await app.focus("CPU level", GUEST);
  await app.screenshotSizes("lobby-cpu");
  // A fixed round of 28 seconds that the CPU wins. It wins with every seed from 1 to 300, within 90 seconds.
  await app.fixSeed(1);
  await app.choose("Start");
  await app.screen("play");
  expect((await captions())[1]).toContain("CPU 2 (Very Hard)");
  await app.page.waitForTimeout(12_000);
  await app.screenshotSizes("cpu-opponent");
  // The person's own keys still pause.
  await app.press("KeyP");
  await app.screen("pause");
  await app.press("KeyP");
  await app.screen("round-result", 60_000);
  expect(await app.page.locator(".screen:last-child h2").textContent()).toBe("CPU 2 (Very Hard) wins the round");
  await app.close();

  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  expect(await detailOf("Played by", GUEST)).toBe("CPU");
  expect(await detailOf("CPU level", GUEST)).toBe("5 · Very Hard");
  expect(app.errors).toEqual([]);
});

test("the host fills both seats with CPUs and watches a whole match", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.focus("First to");
  await app.press("ArrowLeft", "ArrowLeft");
  expect(await app.focusedDetail()).toBe("1 win");
  await app.choose("Pausing");
  await app.choose("Played by", HOST);
  await app.choose("Played by", GUEST);
  await setGame("Tetra Modern", FIRST);
  await setGame("Blob Modern", GUEST);
  await setLevel(4, FIRST);
  await setLevel(4, GUEST);
  // A fixed round of 29 seconds. With random seeds, most last longer than this test waits.
  await app.fixSeed(20);
  await app.choose("Start");
  await app.screen("play");
  await app.page.waitForTimeout(9000);
  await app.screenshotSizes("cpu-vs-cpu");
  // Nobody plays, so whoever watches may pause.
  await app.press("Escape");
  await app.screen("pause");
  await app.press("Escape");
  await app.screen("match-results", 80_000);
  expect(await app.page.locator(".screen:last-child h2").textContent()).toMatch(/^CPU [12] \(Hard\) wins the match$/);
  await app.screenshotSizes("cpu-results");
  expect(app.errors).toEqual([]);
});
