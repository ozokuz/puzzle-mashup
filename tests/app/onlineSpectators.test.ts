// GDD 5.1 and 5.5: watching a room without a seat, and joining while a match is on.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { DesktopApp } from "../support/desktopApp";
import { heading, HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
});

afterEach(() => close?.());

const hint = (app: DesktopApp) => app.page.locator(".screen:last-child .hint").textContent();
const captions = (app: DesktopApp) => app.page.locator('[data-screen="play"] .caption .name').allTextContents();
/** The canvas as an image. Boards that stand still give the same one. */
const boards = async (app: DesktopApp) => (await app.page.locator("canvas").screenshot()).toString("base64");

async function expectMoves(app: DesktopApp): Promise<void> {
  const before = await boards(app);
  await expect.poll(async () => (await boards(app)) === before, { timeout: 5000 }).toBe(false);
}

async function start(cpus: number): Promise<void> {
  await host.addCpus(cpus);
  expect(await host.playerCount()).toBe(`${cpus + 1} of 99 · 1 of 8 here`);
  await host.focus(HOST_SEAT);
  await host.press("ArrowRight");
  await shows(host, "Start", undefined, "Everyone is ready");
  await host.choose("Start");
  await top(host, "play");
}

test("somebody joins during a round of two, watches it to its end, and gets a seat for the next match", async () => {
  const invitation = await openRoom(host);
  await start(1);
  await host.press("KeyA", "Space", "KeyD", "Space");
  await joinRoom(guest, invitation, "Player", "play");
  expect(await captions(guest)).toEqual(["Player 1", "CPU 2 (Medium)"]);
  // The hint fades, or with reduced motion is just gone after as long.
  const leaves = () => guest.page.locator(".watching").evaluate((hint) => (({ animationDuration, animationDelay }) => [animationDuration, animationDelay])(getComputedStyle(hint)));
  expect(await leaves()).toEqual(["1s", "6s"]);
  await guest.page.emulateMedia({ reducedMotion: "reduce" });
  expect(await leaves()).toEqual(["0s", "7s"]);
  await guest.page.emulateMedia({ reducedMotion: null });
  await expectMoves(guest);
  await guest.screenshotSizes("spectator-two");
  expect(await host.topScreen(), "nobody waited for them").toBe("play");

  // What would pause for a player opens a menu, and the match goes on behind it.
  await guest.press("Escape");
  await top(guest, "watch");
  expect(await hint(guest)).toBe("You get a seat once the match is over");
  await guest.screenshotSizes("spectator-menu");
  await expectMoves(host);
  expect(await host.topScreen()).toBe("play");
  await guest.choose("Back to the match");
  await top(guest, "play");
  await host.press("Escape");
  await Promise.all([top(host, "pause"), top(guest, "pause")]);
  expect(await heading(guest)).toBe("Paused by the host");
  await host.choose("Resume");
  await Promise.all([top(host, "play"), top(guest, "play")]);

  for (let round = 1; round <= 3; round++) {
    for (let i = 0; i < 80 && (await host.topScreen()) === "play"; i++) await host.press("Space");
    if (round < 3) await Promise.all([top(host, "round-result", 10_000), top(guest, "round-result", 10_000)]);
    if (round < 3) await Promise.all([top(host, "play", 10_000), top(guest, "play", 10_000)]);
  }
  await Promise.all([top(host, "match-results", 10_000), top(guest, "match-results", 10_000)]);
  expect(await heading(guest)).toBe("CPU 2 (Medium) wins the match");
  expect(await hint(guest)).toBe("You get a seat once the host goes on");
  expect(await hint(host)).toBe("1 more wants to play, so a rematch opens the match setup first");
  await Promise.all([host.screenshotSizes("spectator-results-host"), guest.screenshotSizes("spectator-results-guest")]);
  await host.page.waitForTimeout(500);
  await host.choose("Rematch");
  await Promise.all([top(host, "lobby"), top(guest, "lobby")]);
  await guest.choose("Ready", "Player 3 (you)");
  await shows(host, "Ready", "Player 3", "✔ Ready");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("a spectator switches between watching and playing in the lobby, follows many boards, and is missed by nobody", async () => {
  const invitation = await openRoom(host);
  await joinRoom(guest, invitation, "Spectator");
  expect(await guest.playerCount()).toBe("1 of 99 · You are watching");
  await shows(host, "Guests", undefined, "Open · Select to close it and send 1 spectator away");
  await guest.screenshotSizes("spectator-lobby-guest");
  await guest.choose("Add a player");
  await shows(guest, "Ready", "Player 2 (you)", "Not ready");
  await shows(host, "Guests", undefined, "Open · Select to close it and send 1 player away");
  await guest.screenshotSizes("spectator-lobby-plays");
  await guest.choose("Only watch");
  await expect.poll(() => guest.playerCount(), { timeout: 5000 }).toBe("1 of 99 · You are watching");
  await shows(host, "Guests", undefined, "Open · Select to close it and send 1 spectator away");
  await host.screenshotSizes("spectator-lobby-host");

  await start(23);
  await top(guest, "play");
  await expect.poll(async () => (await captions(guest)).length).toBe(24);
  await guest.page.waitForTimeout(1500);
  await expectMoves(guest);
  await guest.screenshotSizes("spectator-many");
  await expect.poll(() => guest.page.locator(".watching").isVisible(), { timeout: 10_000 }).toBe(false);

  // Their computer dies. That would pause the round for a player.
  guest.electron.process().kill("SIGKILL");
  for (let i = 0; i < 10; i++) {
    await host.page.waitForTimeout(300);
    expect(await host.topScreen()).toBe("play");
  }
  await expectMoves(host);
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
