// GDD 5.2, 6.3 and 7: choosing whom to attack with each device, and seeing it.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

const EMPTY: PreparedBoard = { rows: [] };
/** Tops out within seconds, whoever plays it. */
const DOOMED: PreparedBoard = { rows: Array.from({ length: 20 }, () => "ZZZZZZZZZ."), pieces: "OO" };

/** A drop clears two lines. */
const DOUBLE: PreparedBoard = { rows: ["####..####", "####..####", "....##...."], pieces: "OOOO" };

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

const caption = (seat: number) => app.page.locator('[data-screen="play"] .caption').nth(seat);
/** What stands beside a player's name: the strategy and the target. */
const aim = (seat: number) => caption(seat).locator(".target").textContent();
const expectAim = (seat: number, text: string | RegExp) => expect.poll(() => aim(seat)).toMatch(text);
const boxOf = async (seat: number) => (await caption(seat).boundingBox())!;
const seatNamed = (name: string) => Number(/\d+$/.exec(name)![0]) - 1;

async function clickBoard(seat: number): Promise<void> {
  const box = await boxOf(seat);
  await app.page.mouse.click(box.x + box.width / 2, box.y + box.height + 40);
}

async function startMatch(cpus: number, starts: PreparedBoard[]): Promise<void> {
  await app.focus("Add a CPU");
  await app.press("ArrowLeft", "ArrowLeft");
  for (let i = 0; i < cpus; i++) await app.press("Enter");
  await app.focus("Player 1 (host)");
  await app.press("ArrowRight");
  await app.focus("Player 2");
  if ((await app.focusedDetail()).includes("Not ready")) await app.press("ArrowRight");
  await app.prepare(...starts);
  await app.fixSeed(1);
  await app.choose("Start");
  await app.screen("play");
}

test("two players here choose targets by keyboard, mouse and controller, and the mouse changes hands", async () => {
  await app.connectController();
  await app.choose("Host");
  await app.screen("lobby");
  await app.focus("Controls", "Player 2");
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("Controller 1");
  await startMatch(5, [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, DOOMED]);

  await expectAim(0, /^Even: /);
  await expectAim(1, /^Even: /);
  // The mouse is Player 1's. This target falls soon, which makes it Random.
  await clickBoard(6);
  await expectAim(0, "CPU 7");
  await expect.poll(() => aim(0), { timeout: 15_000 }).toMatch(/^Random: (Player 2|CPU [3-6])$/);
  // Nobody can pick someone who is out.
  await clickBoard(6);
  await app.page.waitForTimeout(200);
  expect(await aim(0)).toMatch(/^Random: /);

  await app.press("Digit4");
  await expectAim(0, /^Payback: /);
  await app.press("Digit2");
  await expectAim(0, /^Eliminations: /);
  await clickBoard(4);
  await expectAim(0, /^CPU 5$/);
  await expect.poll(async () => (await boxOf(4)).width * (await boxOf(4)).height).toBeGreaterThan(0);

  // Keys and the right stick go from board to board.
  const before = await boxOf(4);
  await app.press("KeyL");
  if ((await aim(0)) === "CPU 5") await app.press("KeyJ");
  await expect.poll(() => aim(0)).toMatch(/^(CPU [346]|Player 2)$/);
  const moved = await boxOf(seatNamed((await aim(0))!));
  expect(Math.abs(moved.y - before.y)).toBeLessThan(before.width);
  await app.screenshotSizes("targeting-keyboard");

  await expectAim(1, /^Even: /);
  await app.pressPad("RT");
  await expectAim(1, /^Eliminations: /);
  await app.pressPad("RT", "RT");
  await expectAim(1, /^Payback: /);
  const seen = new Set<string>();
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 0]] as const) {
    await app.setStick(0, 0, x, y);
    await app.setStick(0, 0);
    await app.page.waitForTimeout(80);
    seen.add((await aim(1))!);
  }
  const picked = [...seen].filter((name) => /^(CPU [3-6]|Player 1)$/.test(name));
  expect(picked.length).toBeGreaterThanOrEqual(2);
  await app.screenshotSizes("targeting-controller");

  // From Options, in the middle of the round, the mouse goes to Player 2.
  const mine = await aim(0);
  await app.press("KeyP");
  await app.screen("pause");
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.focus("Mouse, for choosing targets");
  expect(await app.focusedDetail()).toBe("Local player 1");
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("Local player 2");
  await app.screenshotSizes("targeting-mouse-owner");
  await app.press("Escape", "Escape", "Escape");
  await expect.poll(() => app.topScreen()).toBe("play");
  const other = (await aim(1)) === "CPU 6" ? 4 : 5;
  await clickBoard(other);
  await expectAim(1, `CPU ${other + 1}`);
  expect(await aim(0)).toBe(mine);
  expect(app.errors).toEqual([]);
});

test("at one keyboard with the default profiles, a key that one player plays with doesn't move the other's target", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Add a CPU");
  await app.focus("Mouse");
  await app.screenshotSizes("targeting-lobby");
  await startMatch(2, []);
  await expectAim(0, /^Even: /);
  await app.press("KeyI", "KeyJ", "KeyK", "KeyL");
  await app.page.waitForTimeout(200);
  expect(await aim(0)).toMatch(/^Even: /);
  await app.press("Digit2");
  await expectAim(0, /^Eliminations: /);
  expect(await aim(1)).toMatch(/^Even: /);
  // Their own keys choose for the second player alone.
  await app.press("Digit9");
  await expectAim(1, /^Random: /);
  for (const key of ["KeyT", "KeyF", "KeyV", "KeyG"]) await app.press(key);
  await expectAim(1, /^(Player 1|CPU [3-5])$/);
  expect(await aim(0)).toMatch(/^Eliminations: /);
  expect(app.errors).toEqual([]);
});

test("one player against seven sees the target and attackers larger, everyone else as well, and can rebind the click", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Profile", "Player 1 (host)");
  await app.screen("bindings");
  await app.focus("Game");
  while ((await app.focusedDetail()) !== "Targeting") await app.press("ArrowRight");
  await app.screenshotSizes("targeting-bindings");
  await app.choose("Pick the player under the mouse");
  expect(await app.page.locator(".screen:last-child .menu").textContent()).toContain("Left click");
  await app.choose("Add an input");
  await app.screen("listen");
  await app.page.mouse.click(10, 10, { button: "right" });
  await expect.poll(() => app.topScreen()).toBe("action");
  expect(await app.page.locator(".screen:last-child .menu").textContent()).toContain("Right click");
  await app.press("Escape", "Escape");
  await app.choose("Remove", "Player 2");
  await app.focus("Add a CPU");
  await app.press("ArrowLeft", "ArrowLeft");
  for (let i = 0; i < 7; i++) await app.press("Enter");
  await app.focus("Player 1 (host)");
  await app.press("ArrowRight");
  // With this seed, a double reaches Player 1 at once and waits for as long as their first piece falls.
  await app.prepare(EMPTY, ...Array<PreparedBoard>(7).fill(DOUBLE));
  await app.fixSeed(3);
  await app.choose("Start");
  await app.screen("play");
  // The round itself only starts once the CPUs' threads have warmed up.
  await expect.poll(() => app.page.locator(".caption.attacker").count(), { timeout: 10_000 }).toBeGreaterThan(0);
  await app.page.waitForTimeout(600);
  await app.screenshotSizes("targeting-attackers");
  const box = await boxOf(5);
  await app.page.mouse.click(box.x + box.width / 2, box.y + box.height + 40, { button: "right" });
  await expectAim(0, /^CPU 6$/);
  for (const [width, height] of [[960, 600], [1280, 800]] as const) {
    await app.page.setViewportSize({ width, height });
    await expect.poll(async () => {
      const boxes = await Promise.all([1, 2, 3, 4, 5, 6, 7].map(boxOf));
      return boxes.every((own) => own && own.x >= 0 && own.y >= 0 && own.x + own.width <= width + 1);
    }).toBe(true);
  }
  await app.screenshotSizes("targeting-eight");
  expect(app.errors).toEqual([]);
});
