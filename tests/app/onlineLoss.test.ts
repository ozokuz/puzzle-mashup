import { afterEach, beforeEach, expect, test } from "vitest";
import type { DesktopApp } from "../support/desktopApp";
import { HOST_SEAT, launchTwo, openRoom, shows, top, warning } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;
/** Processes that a test has halted. They have to go on before they can close. */
let halted: DesktopApp[] = [];

beforeEach(async () => {
  halted = [];
  ({ host, guest, close } = await launchTwo());
});

afterEach(async () => {
  for (const app of halted) app.electron.process().kill("SIGCONT");
  await close?.();
});

async function startMatch(): Promise<void> {
  const { address, code } = await openRoom(host);
  await guest.choose("Join");
  await guest.screen("join");
  for (const [label, text] of [["Address", address], ["Room code", code]] as const) {
    await guest.choose(label);
    await guest.screen("text-entry");
    for (let i = 0; i < 20; i++) await guest.page.keyboard.press("Backspace");
    await guest.page.keyboard.type(text);
    await guest.press("Enter");
  }
  await guest.choose("Join");
  await top(guest, "lobby");
  await guest.choose("Ready", "Player 2 (you)");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "");
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);
}

/** The computer is still there but nothing comes from it any more, as when a cable is pulled. */
function halt(app: DesktopApp): void {
  app.electron.process().kill("SIGSTOP");
  halted.push(app);
}

const waiting = (app: DesktopApp) => app.page.locator('[data-screen="play"] .waiting').isVisible();

test.skipIf(process.platform === "win32")("a guest who falls silent: the host is told, then returns to the lobby", async () => {
  await startMatch();
  expect(await waiting(host)).toBe(false);
  halt(guest);
  await expect.poll(() => waiting(host), { timeout: 9000 }).toBe(true);
  await host.screenshotSizes("online-waiting");
  await top(host, "lobby", 15_000);
  expect(await warning(host)).toBe("The connection to your friend was lost.");
  await host.screenshotSizes("online-friend-lost");
  expect(host.errors).toEqual([]);
});

test.skipIf(process.platform === "win32")("a host who falls silent: the guest returns to the title with a message", async () => {
  await startMatch();
  halt(host);
  await top(guest, "title", 20_000);
  expect(await warning(guest)).toBe("The connection to the host was lost.");
  await guest.screenshotSizes("online-host-lost");
  expect(guest.errors).toEqual([]);
});
