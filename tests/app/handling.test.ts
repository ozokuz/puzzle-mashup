// Issue #88: a player's own handling, from its menu to the board.
import { afterEach, expect, test } from "vitest";
import type { BoardView } from "../../src/core/boardView";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top } from "../support/twoApps";

let clean: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const step of clean.reverse()) await step();
  clean = [];
});

const START = { rows: [], pieces: "OOOOOOOO" };
const lowest = (view: BoardView | undefined) => Math.min(...(view?.falling ?? []).map(({ y }) => y));
const onTop = (app: DesktopApp, screen: string) => expect.poll(() => app.topScreen()).toBe(screen);

async function openHandling(app: DesktopApp, profile: string): Promise<void> {
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose(profile, "Profiles");
  await app.choose("Handling");
  await onTop(app, "handling");
}

const rows = (app: DesktopApp) =>
  app.page.locator(".screen:last-child .menu-item").evaluateAll((all) => all.slice(0, 7).map((row) => [row.firstChild!.textContent, row.querySelector("small")!.textContent]));

/** Up to infinity from the default of 20×. */
async function makeInstant(app: DesktopApp): Promise<void> {
  await app.focus("Soft drop factor (SDF)");
  await app.press(...Array<string>(5).fill("Enter"));
  expect(await app.focusedDetail()).toBe("Infinity, to the floor at once");
}

test("all seven settings are changed for one profile, survive a restart and count in play", async () => {
  const userData = temporaryUserData();
  clean.push(async () => userData.remove());
  let app = await DesktopApp.launch(userData.folder);
  clean.push(() => app.close());

  await openHandling(app, "Standard");
  expect(await rows(app)).toEqual([
    ["Auto repeat rate (ARR)", "2.0 frames"],
    ["Delayed auto shift (DAS)", "10.0 frames"],
    ["DAS cut delay (DCD)", "0.0 frames, off"],
    ["Soft drop factor (SDF)", "20×"],
    ["Prevent accidental hard drops", "On"],
    ["Cancel DAS when changing directions", "Off"],
    ["Prefer soft drop over movement", "On"],
  ]);
  await app.screenshotSizes("handling");
  await app.focus("Auto repeat rate (ARR)");
  await app.press(...Array<string>(21).fill("ArrowLeft"));
  expect(await app.focusedDetail()).toBe("0.0 frames, to the wall at once");
  await app.focus("Delayed auto shift (DAS)");
  await app.press("ArrowLeft", "ArrowLeft", "ArrowLeft");
  await app.focus("DAS cut delay (DCD)");
  await app.press("Enter", "ArrowRight");
  await makeInstant(app);
  await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("40×");
  await app.press("ArrowRight");
  for (const label of ["Prevent accidental hard drops", "Cancel DAS when changing directions", "Prefer soft drop over movement"]) await app.choose(label);
  const changed = await rows(app);
  expect(changed.map(([, detail]) => detail)).toEqual(["0.0 frames, to the wall at once", "9.7 frames", "1.1 frames", "Infinity, to the floor at once", "Off", "On", "Off"]);
  await app.close();

  app = await DesktopApp.launch(userData.folder);
  await openHandling(app, "Standard");
  expect(await rows(app)).toEqual(changed);
  await app.press("Escape", "Escape");
  await app.choose("Shared keyboard", "Profiles");
  await app.choose("Handling");
  expect((await rows(app))[3]![1], "the other profile keeps its own").toBe("20×");
  await app.press("Escape", "Escape", "Escape", "Escape");
  await onTop(app, "title");

  await app.prepare(START);
  await app.choose("Tetra Modern");
  await onTop(app, "play");
  await expect.poll(async () => (await app.views()).length).toBe(1);
  await app.press("KeyS");
  await expect.poll(async () => lowest((await app.views())[0]), { timeout: 400 }).toBe(0);
  await app.page.keyboard.down("KeyA");
  await expect.poll(async () => Math.min(...(await app.views())[0]!.falling.map(({ x }) => x)), { timeout: 1000 }).toBe(0);
  await app.page.keyboard.up("KeyA");
  expect(app.errors).toEqual([]);

  await app.press("Escape");
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose("Standard", "Profiles");
  await app.choose("Handling");
  await app.choose("Restore defaults");
  expect((await rows(app)).map(([, detail]) => detail)).toEqual(["2.0 frames", "10.0 frames", "0.0 frames, off", "20×", "On", "Off", "On"]);
});

test("two players at one computer each play with their own, even if it changes in the lobby", async () => {
  const userData = temporaryUserData();
  clean.push(async () => userData.remove());
  const app = await DesktopApp.launch(userData.folder);
  clean.push(() => app.close());
  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Ready", "Player 1 (host)");
  await app.choose("Ready", "Player 2");
  await openHandling(app, "Shared keyboard");
  await makeInstant(app);
  await app.press("Escape", "Escape", "Escape", "Escape");
  await onTop(app, "lobby");
  await app.prepare(START, START);
  await app.choose("Start");
  await onTop(app, "play");
  await expect.poll(async () => (await app.views()).length).toBe(2);
  await app.press("KeyS", "KeyK");
  await expect.poll(async () => lowest((await app.views())[1]), { timeout: 400 }).toBe(0);
  expect(lowest((await app.views())[0])).toBeGreaterThan(10);
  expect(app.errors).toEqual([]);
});

test("online, a guest's handling comes from the guest's profile and shows on the host's screen", async () => {
  const { host, guest, close } = await launchTwo();
  clean.push(close);
  await host.watchOnline();
  await guest.watchOnline();
  const invitation = await openRoom(host);
  await joinRoom(guest, invitation);
  await openHandling(guest, "Standard");
  await makeInstant(guest);
  await guest.press("Escape", "Escape", "Escape", "Escape");
  await top(guest, "lobby");
  await guest.choose("Ready", "Player 2 (you)");
  await shows(host, "Ready", "Player 2", "✔ Ready");
  await host.choose("Ready", HOST_SEAT);
  await host.choose("Start");
  await top(host, "play");
  await top(guest, "play");
  await expect.poll(async () => (await host.views()).length).toBe(2);
  await guest.press("KeyS");
  await host.press("KeyS");
  for (const app of [guest, host]) await expect.poll(async () => lowest((await app.views())[1]), { timeout: 1500 }).toBeLessThanOrEqual(0);
  expect(lowest((await host.views())[0])).toBeGreaterThan(5);
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
