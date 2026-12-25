// GDD 5.4 and 9.2: a connection that breaks between two copies of the game, and comes back.
import { afterEach, beforeEach, expect, test } from "vitest";
import { layCable, type Cable } from "../support/cable";
import type { DesktopApp } from "../support/desktopApp";
import { heading, HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top, warning } from "../support/twoApps";

const LOST = "Player 2 lost the connection";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;
let cable: Cable | undefined;
/** Processes that a test has halted. They have to go on before they can close. */
let halted: DesktopApp[] = [];

beforeEach(async () => {
  halted = [];
  cable = undefined;
  ({ host, guest, close } = await launchTwo());
});

afterEach(async () => {
  for (const app of halted) app.electron.process().kill("SIGCONT");
  await close?.();
  await cable?.close();
});

/** The guest joins through a cable, which only this test knows of. */
async function join(): Promise<Cable> {
  const { address, code } = await openRoom(host);
  cable = await layCable(Number(address.split(":")[1] ?? 47600));
  await joinRoom(guest, { address: `127.0.0.1:${cable.port}`, code });
  return cable;
}

async function startMatch(): Promise<void> {
  await guest.choose("Ready", "Player 2 (you)");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "Everyone is ready");
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);
}

const note = (app: DesktopApp) => app.page.locator('[data-screen="pause"] .hint').textContent();
const countdown = (app: DesktopApp) => app.page.locator('[data-screen="play"] .countdown');
const secondsLeft = async (app: DesktopApp) => ((await countdown(app).isVisible()) ? countdown(app).locator("strong").textContent() : null);
/** The canvas as an image. Boards that stand still give the same one. */
async function boards(app: DesktopApp): Promise<string> {
  return (await app.page.locator("canvas").screenshot()).toString("base64");
}
/** The lowest rows of every board, as an image. */
async function lowRows(app: DesktopApp): Promise<string> {
  const { width, height } = await app.page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
  return (await app.page.screenshot({ clip: { x: 0, y: height * 0.75, width, height: height * 0.25 } })).toString("base64");
}
const play = async (app: DesktopApp) => {
  for (let i = 0; i < 3; i++) await app.press("ArrowLeft", "Space");
};
/** After a countdown, play really goes on for both. */
async function expectPlay(): Promise<void> {
  for (const app of [host, guest]) await expect.poll(() => countdown(app).isVisible(), { timeout: 3000 }).toBe(false);
  for (const app of [host, guest]) {
    const before = await boards(app);
    await play(app);
    expect(await boards(app)).not.toBe(before);
  }
}

test("a short break pauses both, and play goes on by itself once the guest is back", async () => {
  const line = await join();
  await startMatch();
  await Promise.all([play(host), play(guest)]);
  line.cut();
  await Promise.all([top(host, "pause", 2000), top(guest, "reconnect", 2000)]);
  expect(await heading(host)).toBe(LOST);
  expect(await note(host)).toBe("Play goes on when everyone is back");
  expect(await heading(guest)).toBe("Connection lost");
  await host.page.waitForTimeout(700);
  line.mend();
  await expect.poll(() => secondsLeft(host), { timeout: 4000, interval: 50 }).toBe("1");
  await Promise.all([top(host, "play"), top(guest, "play")]);
  await expectPlay();
  expect([await host.topScreen(), await guest.topScreen()]).toEqual(["play", "play"]);
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("a key let go while the connection was lost isn't held any more afterwards", async () => {
  const line = await join();
  await startMatch();
  await guest.page.keyboard.down("ArrowDown");
  line.cut();
  await Promise.all([top(host, "pause", 2000), top(guest, "reconnect", 2000)]);
  await guest.page.keyboard.up("ArrowDown");
  line.mend();
  await expect.poll(() => secondsLeft(guest), { timeout: 4000, interval: 50 }).toBe("1");
  await expect.poll(() => countdown(guest).isVisible(), { timeout: 3000 }).toBe(false);
  const before = await lowRows(guest);
  await guest.page.waitForTimeout(2500);
  // A piece that still drops fast lands in this while. One that falls by itself is far from it.
  expect(await lowRows(guest)).toBe(before);
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("after a long break the host resumes with a countdown, and the match goes on to its results", async () => {
  const line = await join();
  await startMatch();
  await Promise.all([play(host), play(guest)]);
  // Nothing is closed this time. Both notice the silence.
  line.pull();
  await Promise.all([top(host, "pause", 4000), top(guest, "reconnect", 4000)]);
  await Promise.all([host.screenshotSizes("disconnect-host"), guest.screenshotSizes("disconnect-guest")]);
  const still = await boards(host);
  await host.page.waitForTimeout(5200);
  expect(await boards(host)).toBe(still);
  expect(line.tries()).toBeGreaterThan(3);
  line.mend();
  await Promise.all([expect.poll(() => heading(host), { timeout: 5000 }).toBe("Everyone is back"), top(guest, "pause")]);
  expect(await note(guest)).toBe("Waiting for the host to resume");
  await Promise.all([host.screenshotSizes("disconnect-back-host"), guest.screenshotSizes("disconnect-back-guest")]);
  await host.choose("Resume");
  await expect.poll(() => secondsLeft(guest), { interval: 50 }).toBe("5");
  await Promise.all([host.screenshotSizes("disconnect-countdown-host"), guest.screenshotSizes("disconnect-countdown-guest")]);
  await expect.poll(() => secondsLeft(host), { timeout: 8000, interval: 50 }).toBe("1");
  await expect.poll(() => countdown(host).isVisible(), { timeout: 3000 }).toBe(false);

  for (let i = 0; i < 60 && (await guest.topScreen()) === "play"; i++) await guest.press("Space");
  await Promise.all([top(host, "round-result", 10_000), top(guest, "round-result", 10_000)]);
  for (const app of [host, guest]) expect(await heading(app)).toBe("Player 1 wins the round");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("in the lobby the seat waits, and a guest can give up", async () => {
  const line = await join();
  line.cut();
  await top(guest, "reconnect", 2000);
  await shows(host, "Played by", "Player 2", "Connection lost");
  await host.screenshotSizes("disconnect-lobby-host");
  line.mend();
  await top(guest, "lobby");
  await shows(host, "Played by", "Player 2", "On another computer");
  line.cut();
  await top(guest, "reconnect", 2000);
  await guest.page.waitForTimeout(500);
  await guest.choose("Give up and leave");
  await top(guest, "title");
  line.mend();
  await guest.page.waitForTimeout(1500);
  await shows(host, "Played by", "Player 2", "Connection lost");
  await host.choose("Remove", "Player 2");
  expect(await guest.topScreen()).toBe("title");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test.skipIf(process.platform === "win32")("a guest whose computer stands still counts as lost, and plays on when it runs again", async () => {
  await join();
  await startMatch();
  guest.electron.process().kill("SIGSTOP");
  halted.push(guest);
  await top(host, "pause", 5000);
  expect(await heading(host)).toBe(LOST);
  guest.electron.process().kill("SIGCONT");
  halted = [];
  await Promise.all([top(host, "play", 10_000), top(guest, "play", 10_000)]);
  await expectPlay();
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("a host who closes the game has left, and nobody waits for them", async () => {
  await join();
  await startMatch();
  await host.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await top(guest, "title");
  expect(await warning(guest)).toBe("The host closed the room.");
  expect(guest.errors).toEqual([]);
});
