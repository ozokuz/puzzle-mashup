// An online room with more than one player at a computer: GDD 5.1, 5.2, 5.4 and 9.1.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { DesktopApp } from "../support/desktopApp";
import { detail, heading, HOST_SEAT, joinRoom, launchTwo, openPorts, openRoom, shows, top, warning } from "../support/twoApps";

const FIRST = "Player 2 (you)";
const SECOND = "Player 3 (you)";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
});

afterEach(() => close?.());

const captions = (app: DesktopApp) => app.page.locator('[data-screen="play"] .caption .name').allTextContents();
const target = (app: DesktopApp, seat: number) => app.page.locator('[data-screen="play"] .caption').nth(seat).locator(".target").textContent();

test("two players at one computer join a host, and the three play a match to its results", async () => {
  await host.choose("Host");
  await host.screen("lobby");
  expect(await openPorts(host)).toBe(0);
  await host.press("Escape");
  await host.screen("title");
  const invitation = await openRoom(host);
  expect(await openPorts(host)).toBe(1);
  await joinRoom(guest, invitation);

  await guest.choose("Add a player");
  await expect.poll(() => guest.playerCount()).toBe("3 of 99 · 2 of 8 here");
  await shows(host, "Played by", "Player 3", "On another computer");
  await host.focus("Guests");
  await expect.poll(() => host.focusedDetail()).toBe("Open · Select to close it and send 2 players away");
  await guest.focus("Game", SECOND);
  while (!(await detail(guest, "Game", SECOND)).startsWith("Blob")) {
    const before = await guest.focusedDetail();
    await guest.press("ArrowRight");
    await expect.poll(() => guest.focusedDetail()).not.toBe(before);
  }
  await host.focus("Round limit");
  for (let i = 0; i < 4; i++) await host.press("ArrowLeft");
  await guest.choose("Ready", FIRST);
  await guest.choose("Ready", SECOND);
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "Everyone is ready");
  await host.focus("Guests");
  await guest.focus("Remove", SECOND);
  await Promise.all([host.screenshotSizes("online-many-lobby-host"), guest.screenshotSizes("online-many-lobby-guest")]);
  await host.choose("Start");

  await Promise.all([top(host, "play"), top(guest, "play")]);
  await expect.poll(() => captions(guest)).toEqual(["Player 1", "Player 2 (you)", "Player 3 (you)"]);
  expect(await captions(host)).toEqual(["Player 1 (you)", "Player 2", "Player 3"]);
  // The guest's first player has the mouse, and picks the host's board.
  await guest.press("Digit2");
  await expect.poll(() => target(guest, 1)).toContain(": ");
  const box = (await guest.page.locator('[data-screen="play"] .caption').first().boundingBox())!;
  await guest.page.mouse.click(box.x + box.width / 2, box.y + box.height + 60);
  await expect.poll(() => target(guest, 1)).toBe("Player 1");
  for (let i = 0; i < 3; i++) {
    await guest.press("KeyA", "Space", "KeyJ", "Semicolon");
    await host.press("KeyD", "Space");
  }
  await host.page.waitForTimeout(700);
  await Promise.all([host.screenshotSizes("online-many-play-host"), guest.screenshotSizes("online-many-play-guest")]);

  await guest.press("Backspace");
  await Promise.all([top(host, "pause"), top(guest, "pause")]);
  for (const app of [host, guest]) expect(await heading(app)).toBe("Paused by Player 3");
  await host.choose("Resume");
  await Promise.all([top(host, "play"), top(guest, "play")]);

  // Both of the guest's players fill their boards. Blob takes its time between pieces, and pops a few by chance.
  for (let i = 0; i < 600 && (await guest.topScreen()) === "play"; i++) await guest.press("Semicolon", "Space");
  await Promise.all([top(host, "match-results", 20_000), top(guest, "match-results", 20_000)]);
  for (const app of [host, guest]) expect(await heading(app)).toBe("Player 1 wins the match");
  await Promise.all([host.screenshotSizes("online-many-results-host"), guest.screenshotSizes("online-many-results-guest")]);

  await host.page.waitForTimeout(500);
  await host.choose("Match setup");
  await Promise.all([top(host, "lobby"), top(guest, "lobby")]);
  await host.choose("Remove", "Player 2");
  await shows(guest, "Ready", FIRST, "Not ready");
  await host.choose("Remove", "Player 2");
  await top(guest, "title");
  expect(await warning(guest)).toBe("The host removed you from the room.");
  await host.choose("Guests");
  await expect.poll(() => openPorts(host)).toBe(0);
  expect(await detail(host, "Guests")).toBe("Open the room to other computers");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
