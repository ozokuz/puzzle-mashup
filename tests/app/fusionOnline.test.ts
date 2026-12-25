// Fusion over the network from the lobby to the results: GDD 4.3, 5.1 and 9.2.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { MatchEvent } from "../../src/core/events";
import type { DesktopApp } from "../support/desktopApp";
import { heading, HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
});

afterEach(() => close?.());

/** The host's third piece is a shifter with this seed, and so is the guest's with all four games. */
const SEED = 498;

/** The host's room draws the seed of a match from the system's random numbers. */
const fixMatchSeed = (app: DesktopApp) =>
  Promise.all(
    app.page.workers().map((worker) =>
      worker.evaluate((seed) => {
        const draw = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = (array) => (array instanceof Uint32Array ? array.fill(seed) : draw(array));
      }, SEED),
    ),
  );

const eventsOf = async (app: DesktopApp, type: MatchEvent["type"], seat: number) =>
  (await app.matchEvents()).filter((event) => event.type === type && "seat" in event && event.seat === seat);
const happens = (app: DesktopApp, type: MatchEvent["type"], seat: number, times: number) =>
  expect.poll(async () => (await eventsOf(app, type, seat)).length, { timeout: 5000, message: `${type} of seat ${seat}` }).toBe(times);

test("two people play Fusion over the network with different games, and both computers show the same", { timeout: 180_000 }, async () => {
  await Promise.all([host.watchOnline(), guest.watchOnline()]);
  await joinRoom(guest, await openRoom(host));
  await host.focus("Match type");
  await host.press("ArrowLeft");
  expect(await host.focusedDetail()).toBe("Fusion");
  await shows(guest, "Match type", undefined, "Fusion");
  await host.focus("First to");
  while ((await host.focusedDetail()) !== "1 win") await host.press("ArrowLeft");
  await shows(guest, "First to", undefined, "1 win");
  await guest.focus("Game", "Player 2 (you)");
  for (let i = 0; i < 11 && (await guest.focusedDetail()) !== "Tetra + Blob + Capsule + Panel"; i++) {
    const before = await guest.focusedDetail();
    await guest.press("ArrowRight");
    // The host answers first.
    await expect.poll(() => guest.focusedDetail()).not.toBe(before);
  }
  await shows(host, "Game", "Player 2", "Tetra + Blob + Capsule + Panel");
  await shows(guest, "Game", "Player 1 (host)", "Tetra + Blob");
  await Promise.all([host.screenshotSizes("fusion-online-lobby-host"), guest.screenshotSizes("fusion-online-lobby-guest")]);
  await guest.choose("Ready", "Player 2 (you)");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "Everyone is ready");
  await fixMatchSeed(host);
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);

  // Two pieces each, the first in the middle. Then both have a shifter, and change it.
  for (const landed of [1, 2]) {
    await Promise.all([host.press("Space"), guest.press("Space")]);
    await Promise.all([happens(host, "pieceLocked", 0, landed), happens(guest, "pieceLocked", 1, landed)]);
    // Until the next piece is there.
    await host.page.waitForTimeout(700);
    await host.press("ArrowLeft", "ArrowLeft");
    await guest.press("ArrowRight", "ArrowRight");
  }
  await Promise.all([host.screenshotSizes("fusion-online-host-shifter"), guest.screenshotSizes("fusion-online-guest-shifter")]);
  await Promise.all([host.press("KeyS"), guest.press("KeyS")]);
  await Promise.all([happens(host, "pieceShifted", 1, 1), happens(guest, "pieceShifted", 0, 1)]);
  await Promise.all([host.screenshotSizes("fusion-online-host-shifted"), guest.screenshotSizes("fusion-online-guest-shifted")]);

  // The raise brings the first panels up to the row of the cursor.
  await guest.press("ShiftLeft");
  await happens(host, "virusesRaised", 1, 1);
  await guest.page.keyboard.down("KeyA");
  await guest.press("KeyZ");
  await happens(host, "panelsSwapped", 1, 1);
  await Promise.all([host.screenshotSizes("fusion-online-host-swapping"), guest.screenshotSizes("fusion-online-guest-swapping")]);
  await guest.page.keyboard.up("KeyA");

  for (let i = 0; i < 400 && (await host.topScreen()) === "play"; i++) await host.press("Space");
  await Promise.all([host.screen("match-results", 30_000), guest.screen("match-results", 30_000)]);
  for (const app of [host, guest]) expect(await heading(app)).toBe("Player 2 wins the match");
  await guest.screenshotSizes("fusion-online-results");
  await host.page.waitForTimeout(1000);
  expect(await guest.views()).toEqual(await host.views());
  for (const type of ["pieceLocked", "pieceShifted", "virusesRaised", "panelsSwapped"] as const) {
    for (const seat of [0, 1]) expect(await eventsOf(guest, type, seat), `${type} of seat ${seat}`).toEqual(await eventsOf(host, type, seat));
  }
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
