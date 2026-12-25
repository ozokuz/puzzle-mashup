// Swap matches in the app: GDD 4.2, 6 and 7.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import type { MatchEvent } from "../../src/core/events";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

const HOST = "Player 1 (host)";
const GUEST = "Player 2";
const PLAYERS = "Players";
/** A lying I fits into the gap where it falls, so every hard drop clears a line. */
const LINES: PreparedBoard = { rows: Array.from({ length: 14 }, () => "ZZZ....ZZZ"), pieces: "IIIIIIIIIIIIII" };
/** Every pair that falls straight down pops with the two under it. */
const POPS: PreparedBoard = { rows: ["..RR..", "..GG..", "..RR..", "..GG.."], pieces: "RRGGRRGG" };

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
const onTop = (screen: string, timeout = 5000) => expect.poll(() => app.topScreen(), { timeout }).toBe(screen);

async function detailOf(label: string, group?: string): Promise<string> {
  await app.focus(label, group);
  return app.focusedDetail();
}

/** Changes the focused item until it shows this. */
async function turnTo(text: string, press = () => app.press("ArrowRight")): Promise<void> {
  for (let i = 0; i < 40 && (await app.focusedDetail()) !== text; i++) await press();
  expect(await app.focusedDetail()).toBe(text);
}

const eventsOf = async <T extends MatchEvent["type"]>(type: T) =>
  (await app.matchEvents()).filter((event): event is Extract<MatchEvent, { type: T }> => event.type === type);

/** Waits until this many boards have been swapped to in the round so far. */
const swaps = (count: number) => expect.poll(async () => (await eventsOf("swapped")).filter(({ seat }) => seat === 0).length, { timeout: 25_000, interval: 30 }).toBeGreaterThanOrEqual(count);
const framesToSwap = async () => (await app.views())[0]!.swap!.framesLeft;

test("two players set up Swap with the keyboard, extend a combo across a swap, and play the match to its results", { timeout: 180_000 }, async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await turnTo("Swap");
  expect(await detailOf("Swap every")).toBe("30 seconds");
  await app.press("ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft");
  expect(await app.focusedDetail()).toBe("10 seconds");
  await app.focus("First to");
  await turnTo("1 win");
  expect(await detailOf("Games", HOST)).toBe("Tetra Modern → Blob Modern");

  // Player 2 gets four games, in an order of their own.
  await app.choose("Games", GUEST);
  await app.screen("swap-boards");
  expect(await detailOf("Third")).toBe("No more games");
  await turnTo("Capsule Classic");
  await app.focus("Fourth");
  await turnTo("Panel Modern");
  await app.focus("First");
  expect(await app.focusedDetail()).toBe("Tetra Modern");
  await app.press("Enter");
  expect(await app.focusedDetail()).toBe("Blob Modern");
  expect(await detailOf("Second")).toBe("Tetra Modern");
  await app.screenshotSizes("swap-games");
  await app.press("Escape");
  await onTop("lobby");
  expect(await app.focusedDetail()).toBe("Blob Modern → Tetra Modern → Capsule Classic → Panel Modern");
  await app.screenshotSizes("swap-lobby");
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);

  await app.prepare([LINES, POPS], [{ rows: [] }]);
  await app.fixSeed(1);
  await app.choose("Start");
  await app.screen("play");
  await app.press("Space");
  await expect.poll(async () => (await eventsOf("linesCleared")).length).toBe(1);
  // The next piece comes once the row is gone.
  await expect.poll(async () => (await app.views())[0]!.falling.length).toBe(4);
  await app.press("Space");
  await expect.poll(async () => (await eventsOf("linesCleared")).length).toBe(2);
  await app.screenshotSizes("swap-first-board");
  // Pausing holds the swap back.
  await app.press("KeyP");
  await onTop("pause");
  // The last frame from before the pause may still be on its way to the screen.
  await app.page.waitForTimeout(300);
  const before = await framesToSwap();
  await app.page.waitForTimeout(1000);
  expect(await framesToSwap()).toBe(before);
  await app.press("KeyP");
  await onTop("play");

  await expect.poll(framesToSwap, { timeout: 12_000, interval: 20 }).toBeLessThan(150);
  await app.press("Space");
  await app.screenshotSizes("swap-warning");
  await swaps(1);
  // The same key now drops a pair. The tap was made on the new board, so it counts at once.
  await app.press("Space");
  await expect.poll(async () => (await app.views())[0]!.swap!.combo?.bonusPercent ?? 0, { timeout: 4000, interval: 30 }).toBeGreaterThanOrEqual(25);
  await app.screenshotSizes("swap-combo");
  expect((await eventsOf("linesCleared")).map(({ seat, board }) => [seat, board])).toEqual(Array(3).fill([0, 0]));
  expect((await eventsOf("blobsPopped"))[0]).toMatchObject({ seat: 0, board: 1 });

  // Player 2 has their own keys. They pile up until they are out.
  for (let i = 0; i < 400 && (await app.topScreen()) === "play"; i++) await app.press("Semicolon");
  await app.screen("match-results", 30_000);
  expect(await heading()).toBe("Player 1 wins the match");
  await app.screenshotSizes("swap-match-results");
  expect(app.errors).toEqual([]);
});

test("a controller alone sets up shared games and plays Swap, and the setup is found again", { timeout: 180_000 }, async () => {
  await app.connectController();
  const go = async (label: string, group?: string) => {
    for (let i = 0; i < 60; i++) {
      const at = await app.page.locator(".screen:last-child .focused").getAttribute("data-group");
      if ((await app.focusedItem()) === label && (group === undefined || at === group)) return;
      await app.pressPad("DpadDown");
    }
    throw new Error(`Never reached ${label}`);
  };
  const right = () => app.pressPad("DpadRight");
  await go("Host a room");
  await app.pressPad("A");
  await app.screen("lobby");
  await go("Match type");
  await turnTo("Swap", right);
  await go("Game choice");
  await app.pressPad("A");
  await go("Games", "");
  await app.pressPad("A");
  await app.screen("swap-boards");
  await go("First");
  await turnTo("Capsule Modern", right);
  await go("Third");
  await turnTo("Panel Classic", right);
  await go("Second");
  await app.pressPad("A");
  expect(await app.focusedDetail()).toBe("Panel Classic");
  await app.pressPad("B");
  await onTop("lobby");
  expect(await app.focusedDetail()).toBe("Capsule Modern → Panel Classic → Blob Modern");
  await go("Swap every");
  await turnTo("10 seconds", () => app.pressPad("DpadLeft"));
  await go("First to");
  await turnTo("1 win", () => app.pressPad("DpadLeft"));
  await go("Controls", GUEST);
  await right();
  await go("Played by", GUEST);
  await right();
  expect(await app.focusedDetail()).toBe("CPU");
  // This player hardly moves, and has to live until the second swap.
  await go("CPU level", GUEST);
  await turnTo("1 · Very Easy", () => app.pressPad("DpadLeft"));
  await go("Controls", HOST);
  await turnTo("Controller 1", right);
  await go("Ready", HOST);
  await app.pressPad("A");
  await app.screenshot("swap-lobby-shared");
  await go("Start");
  await app.fixSeed(1);
  await app.pressPad("A");
  await app.screen("play");
  // Held through the swap, a button does nothing on the next board until it is pressed again.
  await expect.poll(framesToSwap, { timeout: 12_000, interval: 20 }).toBeLessThan(60);
  await app.setPadButton("A", true);
  await swaps(1);
  await app.page.waitForTimeout(500);
  expect((await eventsOf("panelsSwapped")).filter(({ seat }) => seat === 0)).toEqual([]);
  await app.setPadButton("A", false);
  await app.pressPad("A");
  await expect.poll(async () => (await eventsOf("panelsSwapped")).some(({ seat, board }) => seat === 0 && board === 1)).toBe(true);
  await app.screenshotSizes("swap-panel");
  await swaps(2);
  for (let i = 0; i < 400 && (await app.topScreen()) === "play"; i++) await app.pressPad("RB");
  await app.screen("match-results", 60_000);
  await app.close();

  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  expect(await detailOf("Match type")).toBe("Swap");
  expect(await detailOf("Swap every")).toBe("10 seconds");
  expect(await detailOf("Games", "")).toBe("Capsule Modern → Panel Classic → Blob Modern");
  expect(app.errors).toEqual([]);
});

/** A Swap lobby for the host with all four games and another player here. */
async function openSwapLobby(): Promise<void> {
  await app.choose("Host");
  await app.screen("lobby");
  await turnTo("Swap");
  await app.focus("Swap every");
  await turnTo("10 seconds", () => app.press("ArrowLeft"));
  await app.choose("Games", HOST);
  await app.focus("Third");
  await turnTo("Capsule Modern");
  await app.focus("Fourth");
  await turnTo("Panel Modern");
  await app.press("Escape");
}

/** Adds CPUs up to this many players. More than four have a row each, where right makes a person ready. */
async function fillUp(count: number): Promise<void> {
  await app.focus("Add a CPU");
  while (!(await app.focusedDetail()).includes(`${count} of 99`)) await app.press("Enter");
  for (const player of [HOST, GUEST]) {
    await app.focus(player);
    if ((await app.focusedDetail()).includes("Not ready")) await app.press("ArrowRight");
  }
}

/**
 * Plays from the lobby, takes pictures on two boards, and goes back. `wait` is for something to be in the last ones.
 * Returns how many other boards of each seat the screen gets.
 */
async function look(name: string, wait = () => app.page.waitForTimeout(1500)): Promise<number[]> {
  await app.fixSeed(1);
  // Up from the top of the list is much nearer than past everyone.
  while ((await app.focusedItem()) !== "Start") await app.press("ArrowUp");
  await app.press("Enter");
  await app.screen("play");
  await app.page.waitForTimeout(2500);
  await app.screenshotSizes(`${name}-1`);
  const views = await app.views();
  await swaps(1);
  await wait();
  await app.screenshotSizes(`${name}-2`);
  await app.press("Escape");
  await app.screen("pause");
  await app.choose("Quit to title");
  await app.screen("title");
  await app.choose("Host");
  await app.screen("lobby");
  return views.map((view) => view.swap!.others.length);
}

test("four players here see their own boards, and among eight an opponent's combo shows too", { timeout: 180_000 }, async () => {
  await openSwapLobby();
  await app.choose("Add a player here", PLAYERS);
  await app.choose("Add a player here", PLAYERS);
  for (const player of ["Player 2", "Player 3", "Player 4"]) await app.choose("Ready", player);
  await app.choose("Ready", HOST);
  expect(await look("swap-4-here")).toEqual([3, 1, 1, 1]);

  for (const player of ["Player 4", "Player 3"]) await app.choose("Remove", player);
  await fillUp(8);
  await app.screenshotSizes("swap-lobby-8");
  // The CPUs clear right away on both boards.
  await app.prepare([{ rows: [] }], [{ rows: [] }], ...Array<PreparedBoard[]>(6).fill([LINES, POPS]));
  const combos = async () => (await app.views()).slice(2).filter((view) => view.swap!.combo).length;
  const comboShown = () => expect.poll(combos, { timeout: 12_000, interval: 30 }).toBeGreaterThan(0);
  expect((await look("swap-8", comboShown)).slice(0, 2)).toEqual([3, 1]);
  expect(app.errors).toEqual([]);
});

test("with 99 players everyone is shown, only boards that are seen are sent, and whoever only watches sees the clock", { timeout: 180_000 }, async () => {
  await openSwapLobby();
  await fillUp(99);
  const others = await look("swap-99");
  expect(others.slice(0, 2)).toEqual([3, 1]);
  expect(others.slice(2), "nobody can see these").toEqual(Array(97).fill(0));

  // The other player moves up when the host leaves their seat.
  for (const player of [HOST, "Player 1"]) {
    await app.choose(player);
    await app.screen("seat");
    await app.choose("Remove");
    await onTop("lobby");
  }
  expect(await look("swap-watched")).toEqual(Array(97).fill(0));
  expect(app.errors).toEqual([]);
});
