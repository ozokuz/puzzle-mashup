// Swap in an online lobby: GDD 4.2 and 5.1. Playing a whole match online is another test's.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { DesktopApp } from "../support/desktopApp";
import { detail, HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
});

afterEach(() => close?.());

test("a guest picks their own games, sees the host's interval, and is sent back when the host decides for everyone", async () => {
  await joinRoom(guest, await openRoom(host));
  await host.focus("Match type");
  await host.press("ArrowRight");
  expect(await host.focusedDetail()).toBe("Swap");
  await shows(guest, "Match type", undefined, "Swap");
  await shows(guest, "Swap every", undefined, "30 seconds");
  await guest.press("ArrowRight");
  expect(await guest.focusedDetail(), "only the host changes it").toBe("30 seconds");

  await guest.choose("Games", "Player 2 (you)");
  await guest.screen("swap-boards");
  await guest.focus("Third");
  // Faster than the host can answer.
  await guest.press("ArrowRight", "ArrowRight", "Enter");
  const theirs = "Capsule Modern → Tetra Modern → Blob Modern";
  await expect.poll(() => detail(guest, "First")).toBe("Capsule Modern");
  await shows(host, "Games", "Player 2", theirs);
  await guest.screenshotSizes("swap-guest-games");
  // They can't be changed from the other computer.
  await host.press("Enter");
  expect(await host.topScreen()).toBe("lobby");

  await host.choose("Game choice");
  await top(guest, "lobby");
  await shows(guest, "Games", "", "Tetra Modern → Blob Modern");
  await guest.press("Enter");
  expect(await guest.topScreen()).toBe("lobby");
  await guest.screenshotSizes("swap-guest-lobby");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("somebody who only watches comes in after a swap, and sees both players' boards and the clock", async () => {
  const invitation = await openRoom(host);
  await host.focus("Match type");
  await host.press("ArrowRight");
  await host.focus("Swap every");
  await host.press("ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft");
  await host.focus("Add a CPU");
  await host.press("ArrowLeft", "ArrowLeft", "Enter");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "");
  await host.choose("Start");
  await top(host, "play");
  await host.page.waitForTimeout(10_500);
  await joinRoom(guest, invitation, "Spectator", "play");
  await guest.page.waitForTimeout(1500);
  await guest.screenshotSizes("swap-spectator");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
