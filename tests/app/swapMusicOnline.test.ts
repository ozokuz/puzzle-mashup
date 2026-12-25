// Music in an online Swap round: each computer picks its own track.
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

/** Goes from Random to another list in Options and back to the title screen. */
async function chooseSongList(app: DesktopApp, list: string): Promise<void> {
  await app.choose("Options");
  await app.focus("Song list");
  for (let i = 0; i < 3 && (await app.focusedDetail()) !== list; i++) await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe(list);
  await app.press("Escape");
  await app.screen("title");
}

const tracks = async (app: DesktopApp) => (await app.musicLoops()).filter((_, i) => i % 2 === 0).map(({ seconds }) => Math.round(seconds));
const { march, bounce, sneak, sprint, clash, surge, chase, storm } = TRACK_SECONDS;

test("each computer plays one track of its own song list through the whole round", { timeout: 150_000 }, async () => {
  await chooseSongList(host, "Calm");
  await chooseSongList(guest, "Battle");
  const invitation = await openRoom(host);
  await host.focus("Match type");
  await host.press("ArrowRight");
  expect(await host.focusedDetail()).toBe("Swap");
  await host.focus("Swap every");
  for (let i = 0; i < 12 && (await host.focusedDetail()) !== "10 seconds"; i++) await host.press("ArrowLeft");
  await joinRoom(guest, invitation);
  await guest.choose("Add a player");
  await expect.poll(() => guest.playerCount(), { timeout: 5000 }).toBe("3 of 99 · 2 of 8 here");
  await guest.choose("Ready", "Player 2 (you)");
  await guest.choose("Ready", "Player 3 (you)");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "Everyone is ready");
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);

  // Everyone here swaps at once, and each computer sounds that once.
  const swaps = async (app: DesktopApp) => (await app.soundPitches()).filter((pitch) => Math.round(pitch) === 294).length;
  const twoSwaps = (app: DesktopApp) => expect.poll(() => swaps(app), { timeout: 60_000 }).toBe(2);
  await Promise.all([twoSwaps(host), twoSwaps(guest)]);
  const [hosts, guests] = [await tracks(host), await tracks(guest)];
  expect(hosts).toHaveLength(1);
  expect(guests).toHaveLength(1);
  expect([march, bounce, sneak, sprint].map(Math.round)).toContain(hosts[0]);
  expect([clash, surge, chase, storm].map(Math.round)).toContain(guests[0]);
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
