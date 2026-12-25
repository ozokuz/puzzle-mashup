// GDD 5.4: two copies of the game go on without a player who is gone.
import { afterEach, beforeEach, expect, test } from "vitest";
import { layCable, type Cable } from "../support/cable";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { detail, heading, HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top, warning } from "../support/twoApps";

const OPTION = "Lost connection";
const FIRST = "Player 2 (you)";
const SECOND = "Player 3 (you)";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;
let line: Cable | undefined;

beforeEach(async () => {
  line = undefined;
  ({ host, guest, close } = await launchTwo());
});

afterEach(async () => {
  await close?.();
  await line?.close();
});

/** The guest joins through a cable, with this many players. */
async function join(players: 1 | 2): Promise<Cable> {
  const { address, code } = await openRoom(host);
  line = await layCable(Number(address.split(":")[1] ?? 47600));
  await joinRoom(guest, { address: `127.0.0.1:${line.port}`, code });
  if (players === 2) {
    await guest.choose("Add a player");
    await shows(host, "Played by", "Player 3", "On another computer");
  }
  return line;
}

async function startMatch(players: 1 | 2): Promise<void> {
  await guest.choose("Ready", FIRST);
  if (players === 2) await guest.choose("Ready", SECOND);
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "Everyone is ready");
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);
}

const items = (app: DesktopApp) =>
  app.page.locator(".screen:last-child .menu-item:visible").evaluateAll((rows) => rows.map((row) => row.firstChild!.textContent));
const standings = (app: DesktopApp) => app.page.locator(".screen:last-child .standing:not(.header)").allTextContents();

test("the host kicks both players of a lost computer, wins the match, and they come back for the next one", async () => {
  const cable = await join(2);
  await startMatch(2);
  await host.press("Space");
  cable.cut();
  await Promise.all([top(host, "pause", 2000), top(guest, "reconnect", 2000)]);
  expect(await heading(host)).toBe("Player 2 and Player 3 lost the connection");
  await expect.poll(() => items(host)).toEqual(["Kick Player 2", "Kick Player 3", "Options", "Close the room"]);
  // Nobody is kicked by a key that was meant for the board.
  expect(await host.focusedItem()).toBe("Options");
  await host.focus("Kick Player 2");
  await host.screenshotSizes("kick-host");
  await host.choose("Kick Player 2");
  await expect.poll(() => heading(host)).toBe("Player 3 lost the connection");
  await expect.poll(() => items(host)).toEqual(["Kick Player 3", "Options", "Close the room"]);
  await host.choose("Kick Player 3");
  await top(host, "match-results", 5000);
  expect(await heading(host)).toBe("Player 1 wins the match");
  await host.screenshotSizes("kick-results-host");
  expect(await standings(host)).toHaveLength(3);

  cable.mend();
  await top(guest, "match-results", 8000);
  expect(await heading(guest)).toBe("Player 1 wins the match");
  await expect.poll(() => standings(guest)).toHaveLength(3);
  await host.page.waitForTimeout(500);
  await host.choose("Match setup");
  await Promise.all([top(host, "lobby"), top(guest, "lobby")]);
  await shows(host, "Played by", "Player 3", "On another computer");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("a kicked guest who comes back watches the rest of the match, with a menu and a way out", async () => {
  const cable = await join(1);
  await host.addCpus(1);
  expect(await host.playerCount()).toBe("3 of 99 · 1 of 8 here");
  await startMatch(1);
  cable.cut();
  await Promise.all([top(host, "pause", 2000), top(guest, "reconnect", 2000)]);
  await host.choose("Kick Player 2");
  await top(host, "play", 8000);
  cable.mend();
  await top(guest, "play", 8000);

  const isWatching = () => guest.page.locator(".watching").isVisible();
  /** The menu opens with both inputs, and nothing pauses. */
  const looksAtMenu = async (input: string) => {
    await guest.press(input);
    await top(guest, "watch");
    expect(await heading(guest)).toBe("You are watching");
    expect(await items(guest)).toEqual(["Back to the match", "Options", "Leave the room"]);
    expect(await host.topScreen()).toBe("play");
  };
  await expect.poll(isWatching).toBe(true);
  await guest.screenshotSizes("kick-guest-watches");
  await looksAtMenu("Escape");
  await guest.screenshotSizes("kick-guest-menu");
  await guest.choose("Back to the match");
  await top(guest, "play");

  for (let i = 0; i < 80 && (await host.topScreen()) === "play"; i++) await host.press("Space");
  await Promise.all([top(host, "round-result", 10_000), top(guest, "round-result", 10_000)]);
  await Promise.all([top(host, "play", 10_000), top(guest, "play", 10_000)]);
  await expect.poll(isWatching).toBe(true);
  await looksAtMenu("KeyP");
  await guest.choose("Leave the room");
  await top(guest, "title");
  expect(await host.topScreen()).toBe("play");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("with the option on, nothing pauses, and whoever comes back plays the next round", async () => {
  const cable = await join(1);
  expect(await detail(guest, OPTION)).toBe("Pauses the round");
  await host.choose(OPTION);
  await Promise.all([shows(host, OPTION, undefined, "Eliminates the player"), shows(guest, OPTION, undefined, "Eliminates the player")]);
  // A guest only looks at it.
  await guest.choose(OPTION);
  await guest.page.waitForTimeout(200);
  expect(await detail(host, OPTION)).toBe("Eliminates the player");
  await Promise.all([host.screenshotSizes("eliminate-lobby-host"), guest.screenshotSizes("eliminate-lobby-guest")]);
  await startMatch(1);
  cable.cut();
  await Promise.all([top(host, "round-result", 5000), top(guest, "reconnect", 2000)]);
  expect(await heading(host)).toBe("Player 1 wins the round");
  expect(await warning(host)).toBe("Player 2 lost the connection");
  await host.screenshot("eliminate-round-result");
  cable.mend();
  await Promise.all([top(host, "play", 8000), top(guest, "play", 8000)]);
  await guest.page.waitForTimeout(500);
  expect([await host.topScreen(), await guest.topScreen()]).toEqual(["play", "play"]);
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("after a match the guest sees who decides, and the host sees who lost the connection", async () => {
  const cable = await join(1);
  await host.focus("First to");
  await host.press("ArrowLeft", "ArrowLeft");
  await startMatch(1);
  for (let i = 0; i < 80 && (await host.topScreen()) === "play"; i++) await host.press("Space");
  await Promise.all([top(host, "match-results", 10_000), top(guest, "match-results", 10_000)]);
  expect(await guest.page.locator(".screen:last-child .hint").textContent()).toBe("Waiting for the host to choose a rematch or a new setup");
  expect(await items(guest)).toEqual(["Options", "Leave the room"]);
  expect(await warning(host)).toBe("");
  cable.cut();
  await expect.poll(() => warning(host), { timeout: 10_000 }).toBe("Player 2 lost the connection");
  await host.screenshotSizes("results-lost-connection");
  cable.mend();
  await expect.poll(() => warning(host), { timeout: 10_000 }).toBe("");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("a guest who leaves during a round loses the match, and has no seat after it", async () => {
  await join(1);
  await startMatch(1);
  await guest.press("Escape");
  await top(guest, "pause");
  await guest.choose("Leave the room");
  await top(guest, "title");
  await top(host, "match-results", 5000);
  expect(await heading(host)).toBe("Player 1 wins the match");
  await host.page.waitForTimeout(500);
  await host.choose("Match setup");
  await top(host, "lobby");
  expect(await warning(host)).toBe("Player 2 left the room.");
  expect(await detail(host, "Start")).toBe("Needs two players");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("the host's choice is there again after a restart", async () => {
  const userData = temporaryUserData();
  let app = await DesktopApp.launch(userData.folder);
  try {
    await openRoom(app);
    await app.choose(OPTION);
    await shows(app, OPTION, undefined, "Eliminates the player");
    await app.page.waitForTimeout(500);
    await app.close();
    app = await DesktopApp.launch(userData.folder);
    await app.choose("Host");
    await app.screen("lobby");
    await app.choose("Guests");
    await shows(app, OPTION, undefined, "Eliminates the player");
    expect(app.errors).toEqual([]);
  } finally {
    await app.close();
    userData.remove();
  }
});
