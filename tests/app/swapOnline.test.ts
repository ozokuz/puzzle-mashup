// Swap in an online lobby and a whole round of it: GDD 4.2, 5.1 and 9.2.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { MatchEvent } from "../../src/core/events";
import type { DesktopApp } from "../support/desktopApp";
import { detail, heading, HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top } from "../support/twoApps";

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
  expect(await host.topScreen(), "the list of games doesn't open").toBe("seat");

  await host.choose("Game choice");
  await top(guest, "seat");
  await shows(guest, "Games", "Match setup", "Tetra Modern → Blob Modern");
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
  await host.addCpus(1, 1);
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "Everyone is ready");
  await host.choose("Start");
  await top(host, "play");
  await host.page.waitForTimeout(10_500);
  await joinRoom(guest, invitation, "Spectator", "play");
  await guest.page.waitForTimeout(1500);
  await guest.screenshotSizes("swap-spectator");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

const eventsOf = async <T extends MatchEvent["type"]>(app: DesktopApp, type: T) =>
  (await app.matchEvents()).filter((event): event is Extract<MatchEvent, { type: T }> => event.type === type);
/** The games that everyone plays right now, as this computer shows it. */
const games = async (app: DesktopApp) => (await app.views()).map((view) => view.gameMode);
const framesToSwap = async (app: DesktopApp) => (await app.views())[0]!.swap!.framesLeft;

test("two people play a Swap round over the network, each with their own games, and both computers show the same", { timeout: 180_000 }, async () => {
  await Promise.all([host.watchOnline(), guest.watchOnline()]);
  await joinRoom(guest, await openRoom(host));
  await host.focus("Match type");
  await host.press("ArrowRight");
  await host.focus("Swap every");
  await host.press("ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft");
  expect(await host.focusedDetail()).toBe("10 seconds");
  await host.focus("First to");
  while ((await host.focusedDetail()) !== "1 win") await host.press("ArrowLeft");
  await shows(guest, "First to", undefined, "1 win");
  await guest.choose("Games", "Player 2 (you)");
  await guest.screen("swap-boards");
  await guest.focus("Second");
  while ((await guest.focusedDetail()) !== "Panel Modern") await guest.press("ArrowRight");
  await guest.focus("Third");
  while ((await guest.focusedDetail()) !== "Capsule Modern") await guest.press("ArrowRight");
  await guest.press("Escape");
  await shows(host, "Games", "Player 2", "Tetra Modern → Panel Modern → Capsule Modern");
  await guest.choose("Ready", "Player 2 (you)");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "Everyone is ready");
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);

  await expect.poll(() => games(guest)).toEqual(["tetra", "tetra"]);
  await Promise.all([host.press("KeyA", "Space", "Space"), guest.press("ArrowRight", "Space", "Space")]);
  await Promise.all([host.screenshotSizes("swap-online-host-first"), guest.screenshotSizes("swap-online-guest-first")]);
  await expect.poll(() => framesToSwap(guest), { timeout: 12_000, interval: 20 }).toBeLessThan(150);
  await Promise.all([host.screenshot("swap-online-host-warning"), guest.screenshot("swap-online-guest-warning")]);
  // Held over the swap, and so without effect after it.
  await host.page.keyboard.down("Space");
  await expect.poll(() => games(host), { timeout: 5000, interval: 20 }).toEqual(["blob", "panel"]);
  await expect.poll(() => games(guest), { timeout: 5000, interval: 20 }).toEqual(["blob", "panel"]);
  await host.page.waitForTimeout(400);
  const onBlob = async (app: DesktopApp) => (await eventsOf(app, "pieceLocked")).filter(({ seat, board }) => seat === 0 && board === 1).length;
  expect(await onBlob(host), "a key held since before the swap").toBe(0);
  await host.page.keyboard.up("Space");
  await host.press("Space");
  // X swaps two panels, which the same key does not do in Tetra.
  await guest.press("ArrowDown", "KeyX", "ArrowDown", "ArrowLeft", "KeyX");
  await expect.poll(() => onBlob(guest)).toBe(1);
  await expect.poll(async () => (await eventsOf(host, "panelsSwapped")).filter(({ seat }) => seat === 1).length).toBeGreaterThan(0);
  await Promise.all([host.screenshotSizes("swap-online-host-second"), guest.screenshotSizes("swap-online-guest-second")]);

  // The guest's third board begins while the host is back on their first one.
  await expect.poll(() => games(guest), { timeout: 15_000, interval: 50 }).toEqual(["tetra", "capsule"]);
  await guest.press("Space");
  await Promise.all([host.screenshotSizes("swap-online-host-third"), guest.screenshotSizes("swap-online-guest-third")]);
  for (let i = 0; i < 400 && (await host.topScreen()) === "play"; i++) await host.press("Space");
  await Promise.all([host.screen("match-results", 30_000), guest.screen("match-results", 30_000)]);
  for (const app of [host, guest]) expect(await heading(app)).toBe("Player 2 wins the match");
  await host.page.waitForTimeout(1000);
  expect(await guest.views()).toEqual(await host.views());
  for (const type of ["swapped", "pieceLocked", "panelsSwapped", "garbageLanded"] as const) {
    for (const seat of [0, 1]) {
      const [one, other] = await Promise.all([host, guest].map(async (app) => (await eventsOf(app, type)).filter((event) => event.seat === seat)));
      expect(one, `${type} of seat ${seat}`).toEqual(other);
    }
  }
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
