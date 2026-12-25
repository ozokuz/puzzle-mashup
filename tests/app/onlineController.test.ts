import { afterEach, beforeEach, expect, test } from "vitest";
import type { DesktopApp } from "../support/desktopApp";
import { heading, HOST_SEAT, launchTwo, openRoom, shows, top, warning } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
});

afterEach(() => close?.());

test("a controller is enough to join, and the guest is told when the host closes the room", async () => {
  const { address, code } = await openRoom(host);
  await host.choose("Pausing");
  await guest.connectController();
  const go = async (label: string) => {
    for (let i = 0; i < 40 && (await guest.focusedItem()) !== label; i++) await guest.pressPad("DpadDown");
    expect(await guest.focusedItem()).toBe(label);
  };
  /** Finds every letter on the screen's keys: first its row, then its place in it. */
  const spell = async (text: string) => {
    const rows = guest.page.locator(".screen:last-child .key-row");
    for (const key of [...text, "Done"]) {
      const at = await rows.evaluateAll((all, wanted) => all.findIndex((row) => [...row.children].some((k) => k.textContent!.toUpperCase() === wanted.toUpperCase())), key);
      const row = () => rows.evaluateAll((all) => all.findIndex((r) => r.querySelector(".focused")));
      while ((await row()) !== at) await guest.pressPad("DpadDown");
      while ((await guest.focusedItem()).toUpperCase() !== key.toUpperCase()) await guest.pressPad("DpadRight");
      if (key === "Done") await guest.screenshot(`online-keys-${text.length > 4 ? "address" : "code"}`);
      await guest.pressPad("A");
    }
  };
  await go("Join a room");
  await guest.pressPad("A");
  await guest.screen("join");
  await guest.pressPad("A");
  await spell(address);
  await go("Room code");
  await guest.pressPad("A");
  await spell(code);
  await go("Join");
  await guest.pressPad("A");
  await top(guest, "lobby");
  await go("Controls");
  await guest.pressPad("DpadRight");
  expect(await guest.focusedDetail()).toBe("Controller 1");
  await go("Ready");
  while ((await guest.page.locator(".screen:last-child .focused").getAttribute("data-group")) !== "Player 2 (you)") {
    await guest.pressPad("DpadDown");
    await go("Ready");
  }
  await guest.pressPad("A");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "");
  await host.choose("Start");
  await guest.screen("play");
  // Only the host may pause this one. The guest gets a menu, and the round goes on.
  await guest.pressPad("Start");
  await top(guest, "watch");
  expect(await heading(guest)).toBe("The round goes on");
  await guest.screenshotSizes("online-host-pauses-menu");
  await guest.page.waitForTimeout(300);
  expect(await host.topScreen()).toBe("play");
  await go("Back to the match");
  await guest.pressPad("A");
  await top(guest, "play");
  await host.press("KeyP");
  await top(guest, "pause");
  expect(await heading(guest)).toBe("Paused by the host");
  await guest.screenshot("online-paused-by-host");
  await host.choose("Close the room");
  await top(guest, "title");
  expect(await warning(guest)).toBe("The host closed the room.");
  await guest.screenshotSizes("online-room-closed");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
