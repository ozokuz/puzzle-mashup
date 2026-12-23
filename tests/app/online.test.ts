import { afterEach, beforeEach, expect, test } from "vitest";
import type { DesktopApp } from "../support/desktopApp";
import { detail, heading, HOST_SEAT, launchTwo, openRoom, shows, top, warning } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
});

afterEach(() => close?.());

async function type(label: string, text: string): Promise<void> {
  await guest.choose(label);
  await guest.screen("text-entry");
  for (let i = 0; i < 20; i++) await guest.page.keyboard.press("Backspace");
  await guest.page.keyboard.type(text);
  await guest.press("Enter");
}

async function pileUp(app: DesktopApp): Promise<void> {
  for (let i = 0; i < 60 && (await app.topScreen()) === "play"; i++) await app.press("Space");
}

test("a friend joins from another copy of the game, and they play, pause, finish and part", async () => {
  const { address, code } = await openRoom(host);
  await host.focus("First to");
  await host.press("ArrowLeft", "ArrowLeft");
  await host.screenshotSizes("online-host-waiting");

  await guest.choose("Join");
  await guest.screen("join");
  await type("Address", "127.0.0.1:9");
  await type("Room code", code.toLowerCase());
  await guest.choose("Join");
  await expect.poll(() => warning(guest), { timeout: 8000 }).toContain("Nobody answers at that address");
  await guest.screenshotSizes("online-join-unreachable");
  await type("Address", address);
  await type("Room code", code === "AAAA" ? "BBBB" : "AAAA");
  await guest.choose("Join");
  await expect.poll(() => warning(guest)).toContain("room code is wrong");
  await type("Room code", code);
  await guest.choose("Join");
  await top(guest, "lobby");

  await shows(host, "Played by", "Player 2", "Online friend");
  await guest.focus("Game", "Player 2 (you)");
  await guest.press("ArrowRight");
  const game = await expect.poll(() => guest.focusedDetail()).not.toBe("Tetra Modern").then(() => guest.focusedDetail());
  await shows(host, "Game", "Player 2", game);
  // What is the host's can only be looked at.
  await guest.focus("First to");
  await guest.press("ArrowRight");
  expect(await guest.focusedDetail()).toBe("1 win");
  while ((await detail(guest, "Game", "Player 2 (you)")) !== "Blob Modern") await guest.press("ArrowRight");

  await guest.choose("Ready", "Player 2 (you)");
  await shows(host, "Ready", "Player 2", "✔ Ready");
  await host.choose("Pausing");
  await shows(guest, "Ready", "Player 2 (you)", "Not ready");
  await host.choose("Pausing");
  // Options don't leave the room.
  await guest.choose("Options");
  await guest.screen("options");
  await host.choose("Ready", HOST_SEAT);
  await guest.press("Escape");
  await shows(guest, "Ready", "Player 1 (host)", "✔ Ready");
  await guest.choose("Ready", "Player 2 (you)");
  await shows(host, "Start", undefined, "");
  await host.screenshotSizes("online-lobby-host");
  await guest.screenshotSizes("online-lobby-guest");
  await host.choose("Start");

  await Promise.all([host.screen("play"), guest.screen("play")]);
  const names = (app: DesktopApp) => app.page.locator('[data-screen="play"] .caption').allTextContents();
  expect(await names(host)).toEqual(["Player 1 (you)", "Player 2"]);
  expect(await names(guest)).toEqual(["Player 1", "Player 2 (you)"]);
  for (let i = 0; i < 4; i++) {
    await host.press("KeyA", "Space");
    await guest.press("ArrowRight", "KeyX", "Space");
  }
  await host.page.waitForTimeout(700);
  await Promise.all([host.screenshotSizes("online-play-host"), guest.screenshotSizes("online-play-guest")]);

  await guest.press("KeyP");
  await Promise.all([top(guest, "pause"), top(host, "pause")]);
  expect(await heading(host)).toBe("Paused by your friend");
  await host.screenshot("online-paused-by-friend");
  await host.choose("Resume");
  await Promise.all([top(guest, "play"), top(host, "play")]);

  await pileUp(host);
  await Promise.all([top(host, "match-results"), top(guest, "match-results")]);
  for (const app of [host, guest]) expect(await heading(app)).toBe("Player 2 wins the match");
  await Promise.all([host.screenshotSizes("online-results-host"), guest.screenshotSizes("online-results-guest")]);

  await host.page.waitForTimeout(500);
  await host.choose("Rematch");
  await Promise.all([top(guest, "play"), top(host, "play")]);
  await pileUp(guest);
  await Promise.all([top(host, "match-results"), top(guest, "match-results")]);
  for (const app of [host, guest]) expect(await heading(app)).toBe("Player 1 wins the match");
  await host.page.waitForTimeout(500);
  await host.choose("Match setup");
  await Promise.all([top(host, "lobby"), top(guest, "lobby")]);

  await guest.choose("Leave the room");
  await top(guest, "title");
  await expect.poll(() => warning(host)).toBe("Your friend left the room.");
  await host.screenshot("online-friend-left");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
