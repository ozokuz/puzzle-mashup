// The lobby in two halves, and side panels (GDD 7).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { DEFAULT_LOBBY_SETUP } from "../../src/core/room/lobby";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { lookAtLobby } from "../support/lobbyLook";

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(async () => {
  userData = temporaryUserData();
  app = await DesktopApp.launch(userData.folder);
  await app.page.setViewportSize({ width: 1280, height: 800 });
  await app.choose("Host");
  await app.screen("lobby");
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

const onTop = (screen: string) => expect.poll(() => app.topScreen()).toBe(screen);
const partOfFocus = () => app.page.locator(".screen:last-child .focused").getAttribute("data-group");
const look = (name: string) => lookAtLobby(app, name);

test("each player has a row with everything about them, and opens in a side panel over the lobby", async () => {
  expect(await app.playerRow(1)).toEqual({ name: "Player 1", role: "host", games: ["tetra"], game: "Tetra Modern", controls: "Keyboard · Standard", state: "Not ready" });
  expect(await app.playerRow(2)).toMatchObject({ name: "Player 2", role: "", controls: "Keyboard · Shared keyboard" });
  await look("two");
  await app.choose("Player 2");
  await onTop("seat");
  expect(await app.page.locator(".lobby").isVisible(), "the lobby stays in view").toBe(true);
  await app.focusedItem();
  const panel = (await app.page.locator(".screen:last-child .card").boundingBox())!;
  expect(panel.x + panel.width).toBeCloseTo(1280, 0);
  expect([panel.y, panel.height]).toEqual([0, 800]);
  await look("panel");
  await app.focus("Played by");
  await app.press("ArrowRight");
  expect(await app.playerRow(2)).toMatchObject({ name: "CPU 2", controls: "CPU · Medium", state: "Ready" });
  await app.press("Escape");
  await onTop("lobby");
  expect(await app.focusedItem()).toBe("CPU 2");
  // On the row itself, left and right change a CPU's level or somebody's readiness.
  await app.press("ArrowRight");
  expect((await app.playerRow(2)).controls).toBe("CPU · Hard");
  await app.focus("Player 1");
  await app.press("ArrowLeft");
  expect((await app.playerRow(1)).state).toBe("Ready");
  // Another CPU is like the last one.
  await app.choose("Add a CPU");
  expect(await app.playerRow(3)).toMatchObject({ name: "CPU 3", controls: "CPU · Hard" });
  expect(await app.playerCount()).toBe("3 of 99 · 1 of 8 here");
  expect(app.errors).toEqual([]);
});

test("a controller moves between the halves predictably, also at 99 players", async () => {
  await app.connectController();
  // Without a value, right goes across to the players, and left back to where one was.
  await app.focusWithPad("Match tuning");
  await app.pressPad("DpadRight");
  expect(await app.focusedItem()).toBe("Player 1");
  await app.pressPad("DpadUp");
  expect(await app.focusedItem()).toBe("Add a player");
  await app.pressPad("DpadRight");
  expect(await app.focusedItem()).toBe("Add a CPU");
  await app.pressPad("DpadLeft", "DpadLeft");
  expect(await app.focusedItem()).toBe("All CPUs");
  await app.pressPad("DpadLeft");
  expect(await app.focusedItem()).toBe("Match tuning");

  await app.chooseWithPad("All CPUs");
  await onTop("cpus");
  await app.chooseWithPad("Fill the room");
  await app.pressPad("B");
  await onTop("lobby");
  expect(await app.playerCount()).toBe("99 of 99 · 2 of 8 here");
  await app.focusWithPad("CPU 40");
  await look("ninety-nine");
  // The shoulder buttons go from part to part, and each remembers its item.
  await app.pressPad("RB");
  expect(await app.focusedItem()).toBe("Start");
  await app.pressPad("LB");
  expect(await app.focusedItem()).toBe("CPU 40");
  await app.pressPad("LB", "LB");
  expect(await app.focusedItem(), "the last one on the way down").toBe("Title screen");
  await app.pressPad("LB");
  expect(await app.focusedItem()).toBe("Start");
  // Who isn't ready is beside it.
  await app.pressPad("DpadLeft");
  expect(await app.focusedItem()).toBe("Readiness");
  await app.pressPad("A");
  expect(await app.focusedItem()).toBe("Player 1");
  await app.pressPad("DpadRight", "RB", "DpadLeft", "A", "DpadRight", "RB");
  expect(await app.focusedDetail()).toBe("Everyone is ready");
  // The same with a keyboard, and all the way around with up and down.
  await app.press("Tab");
  expect(await partOfFocus()).toBe("Match setup");
  await app.press("Shift+Tab", "Shift+Tab");
  expect(await partOfFocus()).toBe("Players");
  await app.focus("Match type");
  await app.press("ArrowUp");
  expect(await app.focusedItem()).toBe("Start");
  await app.press("ArrowUp");
  expect(await app.focusedItem()).toBe("CPU 99");
  await app.pressPad("RB", "A");
  await onTop("play");
  expect(app.errors).toEqual([]);
});

test("Swap and Fusion with all their rows fit or scroll with the focus in view", async () => {
  await app.choose("All CPUs");
  await app.choose("Add 10");
  await app.press("Escape");
  await app.choose("Add a player");
  await app.choose("Game choice");
  await app.resize(960, 600);
  for (const type of ["Swap", "Fusion"]) {
    await app.focus("Match type");
    while ((await app.focusedDetail()) !== type) await app.press("ArrowRight");
    const labels = await app.page.locator(".lobby .settings .menu-item:not([hidden])").evaluateAll((all) => all.map((row) => row.firstChild!.textContent!));
    expect(labels).toEqual(expect.arrayContaining(["Scoring", "Points", "Match ends", "Round limit", "Tie for the lead", "Match tuning", "Mouse", "Guests", "Options", "Title screen", ...(type === "Swap" ? ["Games", "Swap every"] : ["Game"])]));
    // `focusedItem` throws once the focus is out of sight.
    for (const label of labels) {
      expect(await app.focusedItem()).toBe(label);
      await app.press("ArrowDown");
    }
    await app.focus("Match tuning");
    await look(type.toLowerCase());
    await app.resize(960, 600);
  }
  // Every player with a choice of their own.
  await app.choose("Game choice");
  await app.focus("Player 1");
  await look("fusion-own");
  await app.focus("Match type");
  while ((await app.focusedDetail()) !== "Swap") await app.press("ArrowRight");
  await app.focus("Player 1");
  await look("swap-own");
  expect(app.errors).toEqual([]);
});

test("each row has the icons and games of its player, also when everyone plays the same", async () => {
  const games = ["tetra", "blob", "capsule", "panel"] as const;
  await app.close();
  const shared = {
    ...DEFAULT_LOBBY_SETUP.shared, swap: { boards: games.map((gameMode) => ({ gameMode, rulePreset: "classic" as const })) }, fusion: { gameMode: "fusion" as const, games: [...games] },
  };
  const people = DEFAULT_LOBBY_SETUP.seats;
  const cpus = Array.from({ length: 6 }, () => ({ ...people[0]!, player: { kind: "cpu", level: 3 } }));
  writeFileSync(join(userData.folder, "settings.json"), JSON.stringify({ lobbySetup: { ...DEFAULT_LOBBY_SETUP, selection: "shared", shared, seats: [...people, ...cpus] } }));
  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  for (const [type, icons, game] of [["Versus", ["tetra"], "Tetra Modern"], ["Swap", games, "Tetra → Blob → Capsule → Panel"], ["Fusion", games, "Tetra + Blob + Capsule + Panel"]] as const) {
    await app.focus("Match type");
    while ((await app.focusedDetail()) !== type) await app.press("ArrowRight");
    for (const player of [1, 2, 8]) expect(await app.playerRow(player), `${type}, player ${player}`).toMatchObject({ games: icons, game });
    await look(`shared-${type.toLowerCase()}`);
  }
  // It follows the setup.
  await app.focus("Match type");
  while ((await app.focusedDetail()) !== "Versus") await app.press("ArrowRight");
  await app.focus("Game");
  await app.press("ArrowRight");
  expect((await app.playerRow(8)).game).toBe(await app.focusedDetail());
  expect(app.errors).toEqual([]);
});

test("a panel opened during a match dims the boards but leaves them visible", async () => {
  await app.choose("Add a CPU");
  await app.focus("Player 1");
  await app.press("ArrowRight");
  await app.focus("Player 2");
  await app.press("ArrowRight");
  await app.choose("Start");
  await app.screen("play");
  await app.page.waitForTimeout(500);
  const boardColor = async () => {
    const shot = (await app.page.screenshot()).toString("base64");
    return app.page.evaluate(async (shot) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(shot), (letter) => letter.charCodeAt(0))]));
      const context = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 100, 640, 600);
      let most = 0;
      for (let i = 0; i < data.length; i += 4) most = Math.max(most, data[i]! + data[i + 1]! + data[i + 2]!);
      return most;
    }, shot);
  };
  const before = await boardColor();
  await app.press("Escape");
  await onTop("pause");
  await look("pause");
  const dimmed = await boardColor();
  expect(dimmed).toBeLessThan(before * 0.8);
  expect(dimmed).toBeGreaterThan(before * 0.3);
  // Options and what it leads to take the same place.
  const opens = async (item: string, screen: string, group?: string) => {
    await app.choose(item, group);
    await onTop(screen);
    await app.focusedItem();
    const box = (await app.page.locator(".screen:last-child .card").boundingBox())!;
    expect(Math.round(box.x + box.width), screen).toBe(1280);
    expect(box.x, screen).toBeGreaterThan(640);
    await look(`pause-${screen}`);
  };
  await opens("Options", "options");
  await app.focus("Effects");
  expect(await app.focusedDetail()).toBe("Full");
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("Reduced");
  await opens("Player profiles", "profiles");
  await opens("New profile", "text-entry");
  await app.press("Escape");
  await onTop("profiles");
  await opens("Standard", "profile", "Profiles");
  await opens("Controls", "bindings");
  await app.press("Escape");
  await onTop("profile");
  await opens("Handling", "handling");
  await app.press("Escape", "Escape", "Escape", "Escape", "Escape");
  await onTop("play");
  expect(app.errors).toEqual([]);
});

test("with reduced motion, a panel is there at once", async () => {
  const animations = () => app.page.locator(".screen:last-child .card").evaluate((card) => getComputedStyle(card).animationName);
  await app.choose("Options");
  expect(await animations()).toBe("slide-in");
  await app.press("Escape");
  await app.page.emulateMedia({ reducedMotion: "reduce" });
  await app.choose("Options");
  expect(await animations()).toBe("none");
});
