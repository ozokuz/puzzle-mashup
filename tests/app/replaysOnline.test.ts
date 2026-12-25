// #91: an online match is saved at every computer in the room, and is the same everywhere.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Replay } from "../../src/core/replay/replay";
import type { DesktopApp } from "../support/desktopApp";
import { HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
});
afterEach(() => close?.());

async function saved(app: DesktopApp): Promise<Replay[]> {
  const folder = join(await app.electron.evaluate(({ app }) => app.getPath("userData")), "replays");
  return existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(".json")).sort().map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as Replay) : [];
}

async function pileUp(app: DesktopApp): Promise<void> {
  for (let i = 0; i < 300 && (await app.topScreen()) === "play"; i++) await app.press("Space");
}

const own = ({ info }: Replay) => info.players.map(({ isOwn }) => isOwn);

/** From the results to the end of the only round. */
async function watch(app: DesktopApp, leave: string | null, end: string): Promise<void> {
  await app.page.waitForTimeout(500);
  if (leave) await app.choose(leave);
  await top(app, "title");
  await app.choose("Replays");
  await app.screen("replays");
  await app.press("Enter");
  await app.choose("Watch");
  await app.screen("replay");
  await app.press("ArrowUp", "ArrowUp");
  await expect.poll(() => app.page.locator(".replay-bar .status").textContent(), { timeout: 20_000 }).toBe(end);
}

test("host and guest both save the match and see it end as it did", async () => {
  const invitation = await openRoom(host);
  await host.focus("First to");
  await host.press("ArrowLeft", "ArrowLeft");
  await joinRoom(guest, invitation);
  await guest.choose("Ready", "Player 2 (you)");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "Everyone is ready");
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);
  for (let i = 0; i < 3; i++) await guest.press("KeyA", "KeyX", "Space");
  await pileUp(host);
  await Promise.all([top(host, "match-results"), top(guest, "match-results")]);
  await expect.poll(async () => (await saved(guest)).length, { timeout: 5000 }).toBe(1);
  const [[atHost], [atGuest]] = await Promise.all([saved(host), saved(guest)]);
  expect(atGuest!.rounds).toEqual(atHost!.rounds);
  expect(own(atHost!)).toEqual([true, false]);
  expect(own(atGuest!)).toEqual([false, true]);
  await watch(guest, "Leave the room", "Player 2 wins the round");
  await guest.screenshot("replay-online-guest");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("somebody who only watched has the match too, although the host closes the room at once and opens another", async () => {
  const invitation = await openRoom(host);
  await host.focus("First to");
  await host.press("ArrowLeft", "ArrowLeft");
  await host.choose("Add a CPU");
  await joinRoom(guest, invitation, "Spectator");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "Everyone is ready");
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);
  await pileUp(host);
  await Promise.all([top(host, "match-results"), top(guest, "match-results")]);
  await host.choose("Close the room");
  await Promise.all([top(host, "title"), top(guest, "title")]);
  await openRoom(host);
  await expect.poll(async () => (await saved(guest)).length, { timeout: 5000 }).toBe(1);
  const [[atHost], [atGuest]] = await Promise.all([saved(host), saved(guest)]);
  expect(atGuest!.rounds).toEqual(atHost!.rounds);
  expect(own(atGuest!)).toEqual([false, false]);
  await watch(guest, null, "CPU 2 (level 3) wins the round");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
