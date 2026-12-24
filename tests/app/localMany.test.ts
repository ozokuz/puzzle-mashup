// Matches with three or more players at one computer: GDD 5.1, 5.3 and 7.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

const HOST = "Player 1 (host)";
const PLAYERS = "Players";
/** Tops out within seconds, whoever plays it. */
const DOOMED: PreparedBoard = { rows: Array.from({ length: 20 }, () => "ZZZZZZZZZ."), pieces: "OO" };
const EMPTY: PreparedBoard = { rows: [] };

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(async () => {
  userData = temporaryUserData();
  app = await DesktopApp.launch(userData.folder);
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

const heading = () => app.page.locator(".screen:last-child h2").textContent();
const onTop = (screen: string, timeout = 5000) => expect.poll(() => app.topScreen(), { timeout }).toBe(screen);
const warning = () => app.page.locator('[data-screen="lobby"] .warning').textContent();
const wins = () =>
  app.page.locator('[data-screen="play"] .pips').evaluateAll((all) => all.map((pips) => Number((pips as HTMLElement).dataset.wins)));
/** The names over the boards, as far as they can be seen inside the window. */
const visibleNames = () =>
  app.page.locator('[data-screen="play"] .caption').evaluateAll((all) =>
    all.flatMap((caption) => {
      const box = caption.getBoundingClientRect();
      const isInside = box.width > 0 && box.left >= 0 && box.top >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight;
      return isInside ? [caption.querySelector(".name")!.textContent] : [];
    }),
  );

async function detailOf(label: string, group?: string): Promise<string> {
  await app.focus(label, group);
  return app.focusedDetail();
}

test("two players and two CPUs set up a match with the keyboard, play it to its results, and find the setup again", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Add a player here");
  expect(await app.focusedDetail()).toBe("3 of 8 at this computer");
  // The third person has only the keyboard left, like the first. With three players there are targets to choose too,
  // and the GDD's keys for that are ones that "Shared keyboard" plays with.
  expect(await warning()).toBe("⚠ Some players share inputs: Player 1 with Player 2, Player 1 with Player 3 and Player 2 with Player 3. Pick other profiles or devices.");
  await app.focus("Add a CPU");
  await app.press("ArrowLeft", "ArrowLeft", "Enter");
  expect(await app.focusedDetail()).toBe("Level 1 · 4 of 99 players");
  await app.screenshotSizes("many-lobby");
  await app.choose("Remove", "Player 3");
  expect(await warning()).toBe("");
  expect(await detailOf("CPU level", "Player 3")).toBe("1 of 5");
  await app.choose("Add a CPU");

  // Three or more play for points unless the host wants round wins.
  await app.focus("Scoring");
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("First-to");
  await app.focus("First to");
  await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("2 wins");
  await app.choose("Ready", "Player 2");
  await app.focus("Start");
  expect(await app.focusedDetail()).toBe("Waiting for Player 1");
  await app.choose("Ready", HOST);
  // A new setup clears the friend's readiness, not the host's.
  await app.choose("Pausing");
  expect(await detailOf("Start")).toBe("Waiting for Player 2");
  await app.choose("Ready", "Player 2");

  await app.prepare(EMPTY, EMPTY, DOOMED, EMPTY);
  await app.fixSeed(1);
  await app.choose("Start");
  await app.screen("play");
  await app.press("KeyA", "KeyJ", "Space", "Semicolon", "KeyD", "KeyL", "Space", "Semicolon");
  for (const [width, height] of [[960, 600], [1280, 800]] as const) {
    await app.page.setViewportSize({ width, height });
    await expect.poll(visibleNames).toEqual(["Player 1", "Player 2", "CPU 3 (level 1)", "CPU 4 (level 1)"]);
  }
  await app.screenshotSizes("many-play");
  // The host is out first, and watches the others play on.
  for (let i = 0; i < 15; i++) await app.press("Space");
  await app.page.waitForTimeout(1500);
  expect(await app.topScreen()).toBe("play");
  await app.screenshotSizes("many-play-out");
  for (let round = 1; round <= 2; round++) {
    for (let i = 0; i < 80 && (await app.topScreen()) === "play"; i++) await app.press("Semicolon", "Space");
    if (round === 1) {
      await onTop("round-result");
      expect(await heading()).toBe("CPU 4 (level 1) wins the round");
      await app.screenshotSizes("many-round-result");
      await onTop("play");
      expect(await wins()).toEqual([0, 0, 0, 1]);
    }
  }
  await onTop("match-results");
  expect(await heading()).toBe("CPU 4 (level 1) wins the match");
  await app.screenshotSizes("many-results");
  await app.close();

  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  expect(await detailOf("Add a CPU")).toBe("Level 3 · 4 of 99 players");
  expect(await detailOf("CPU level", "Player 4")).toBe("1 of 5");
  expect(await detailOf("Ready", HOST)).toBe("Not ready");
  expect(app.errors).toEqual([]);
});

test("with a controller alone, a host without a seat chooses for eight CPUs and watches their match", async () => {
  await app.connectController();
  const go = async (label: string, group?: string) => {
    for (let i = 0; i < 50; i++) {
      const at = await app.page.locator(".screen:last-child .focused").getAttribute("data-group");
      if ((await app.focusedItem()) === label && (!group || at === group)) return;
      await app.pressPad("DpadDown");
    }
    throw new Error(`Never reached ${label}`);
  };
  const pick = async (label: string, group?: string) => {
    await go(label, group);
    await app.pressPad("A");
  };
  await pick("Host");
  await app.screen("lobby");
  await pick("Game choice");
  await go("Game");
  while ((await app.focusedDetail()) !== "Tetra Classic") await app.pressPad("DpadRight");
  await go("Scoring");
  await app.pressPad("DpadRight");
  await go("First to");
  await app.pressPad("DpadLeft", "DpadLeft");
  await go("Add a CPU");
  for (let i = 0; i < 7; i++) await app.pressPad("A");
  expect(await app.focusedDetail()).toBe("Level 3 · 9 of 99 players");
  await app.screenshotSizes("many-lobby-long");
  // A long list has one row for each player, with the rest on a card.
  await go(HOST, PLAYERS);
  expect(await app.focusedDetail()).toBe("Keyboard · Standard · Not ready");
  await app.pressPad("DpadRight");
  expect(await app.focusedDetail()).toBe("Keyboard · Standard · ✔ Ready");
  await go("Player 3", PLAYERS);
  await app.pressPad("DpadRight");
  expect(await app.focusedDetail()).toBe("CPU level 4");
  await pick("Player 2", PLAYERS);
  await app.screen("seat");
  await app.screenshotSizes("many-seat");
  await pick("Played by");
  expect(await app.focusedDetail()).toBe("CPU");
  await app.pressPad("B");
  await onTop("lobby");
  await pick(HOST, PLAYERS);
  await app.screen("seat");
  await pick("Remove");
  await onTop("lobby");
  // The choice is still the host's, though no seat is.
  await go("Game");
  expect(await app.focusedDetail()).toBe("Tetra Classic");
  await go("Start");
  expect(await app.focusedDetail()).toBe("");
  await app.prepare(...Array.from({ length: 8 }, (_, i) => (i === 5 ? EMPTY : DOOMED)));
  await app.pressPad("A");
  await app.screen("play");
  // Nobody here plays, and the match can still be paused.
  await app.pressPad("Start");
  await onTop("pause");
  await app.pressPad("A");
  await onTop("play");
  for (const [width, height] of [[960, 600], [1280, 800]] as const) {
    await app.page.setViewportSize({ width, height });
    await expect.poll(async () => (await visibleNames()).length).toBe(8);
  }
  await app.screenshotSizes("many-watching");
  await onTop("match-results", 60_000);
  expect(await heading()).toMatch(/^CPU 6 \(level 3\) wins the match$/);
  await app.screenshotSizes("many-watching-results");
  expect(app.errors).toEqual([]);
});

test("one player against seven sees everyone, large and small windows alike", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("Remove", "Player 2");
  for (const game of ["Tetra", "Blob", "Panel", "Capsule", "Tetra", "Blob", "Panel"]) {
    await app.choose("Add a CPU");
    const added = Number((await app.focusedDetail()).split(" ")[3]);
    if (added > 4) await app.choose(`Player ${added}`, PLAYERS);
    await app.focus("Game", added > 4 ? undefined : `Player ${added}`);
    while (!(await app.focusedDetail()).startsWith(game)) await app.press("ArrowRight");
    if (added > 4) await app.press("Escape");
  }
  await app.focus(HOST, PLAYERS);
  await app.press("ArrowRight");
  await app.fixSeed(3);
  await app.choose("Start");
  await app.screen("play");
  await app.page.waitForTimeout(8000);
  for (const [width, height] of [[960, 600], [1280, 800]] as const) {
    await app.page.setViewportSize({ width, height });
    await expect.poll(async () => (await visibleNames()).length).toBe(8);
  }
  await app.screenshotSizes("many-eight");
  expect(await app.canvasColors()).toBeGreaterThan(10);
  expect(app.errors).toEqual([]);
});
