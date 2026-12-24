// Music in an online Swap round: each computer follows its own first player.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { DesktopApp } from "../support/desktopApp";
import { TRACK_SECONDS } from "../support/music";
import { HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
  await Promise.all([host.listenToMusic(), guest.listenToMusic()]);
});

afterEach(() => close?.());

/** Picks a seat's first game. */
async function chooseFirst(app: DesktopApp, seat: string, game: string): Promise<void> {
  await app.choose("Games", seat);
  await app.screen("swap-boards");
  await app.focus("First");
  for (let i = 0; i < 12 && (await app.focusedDetail()) !== game; i++) {
    const before = await app.focusedDetail();
    await app.press("ArrowRight");
    // The host has to agree.
    await expect.poll(() => app.focusedDetail(), { timeout: 5000 }).not.toBe(before);
  }
  expect(await app.focusedDetail()).toBe(game);
  await app.press("Escape");
  await top(app, "lobby");
}

const tracks = async (app: DesktopApp) => (await app.musicLoops()).filter((_, i) => i % 2 === 0).map(({ seconds }) => Math.round(seconds));
const { tetra, blob, capsule } = TRACK_SECONDS;

test("each computer hears the active game of its own local player 1, also when that one has a later seat", { timeout: 150_000 }, async () => {
  const invitation = await openRoom(host);
  await host.focus("Match type");
  await host.press("ArrowRight");
  expect(await host.focusedDetail()).toBe("Swap");
  await host.focus("Swap every");
  for (let i = 0; i < 12 && (await host.focusedDetail()) !== "10 seconds"; i++) await host.press("ArrowLeft");
  await joinRoom(guest, invitation);
  // Local player 1 gives up the seat and takes a new one after local player 2.
  await guest.choose("Add a player here");
  await expect.poll(() => guest.focusedDetail(), { timeout: 5000 }).toBe("2 of 8 at this computer");
  await guest.choose("Remove", "Player 2 (you)");
  await shows(guest, "Add a player here", undefined, "1 of 8 at this computer");
  await guest.press("Enter");
  await expect.poll(() => guest.focusedDetail(), { timeout: 5000 }).toBe("2 of 8 at this computer");
  // The one who came back is the seat with the first keyboard profile.
  await shows(guest, "Profile", "Player 3 (you)", "Standard");
  await chooseFirst(guest, "Player 3 (you)", "Capsule Modern");
  await guest.choose("Ready", "Player 2 (you)");
  await guest.choose("Ready", "Player 3 (you)");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "");
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);

  const twoSwaps = (app: DesktopApp) => expect.poll(async () => (await tracks(app)).length, { timeout: 60_000 }).toBe(3);
  await Promise.all([twoSwaps(host), twoSwaps(guest)]);
  expect(await tracks(host)).toEqual([tetra, blob, tetra].map(Math.round));
  expect(await tracks(guest)).toEqual([capsule, blob, capsule].map(Math.round));
  for (const app of [host, guest]) expect((await app.musicLoops()).at(-1)!.offset).toBeGreaterThan(4);
  // The host has one player here and hears one swap at a time, not everybody's.
  const swaps = async (app: DesktopApp) => (await app.soundPitches()).filter((pitch) => Math.round(pitch) === 294).length;
  expect(await swaps(host)).toBe(2);
  expect(await swaps(guest)).toBe(2);
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
