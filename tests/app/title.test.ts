// The title: a menu that stays on the left, and what opens from it to its right (GDD 7).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { finishingGroups } from "../../src/core/referee";
import { RoundRecorder } from "../../src/core/replay/recording";
import { createReplay, writeReplay } from "../../src/core/replay/replay";
import { createSeries, currentRound, recordRound } from "../../src/core/room/series";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { modern } from "../support/severalGuests";
import { launchTwo, openRoom, joinRoom } from "../support/twoApps";

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(async () => {
  userData = temporaryUserData();
  app = await DesktopApp.launch(userData.folder);
  await app.page.setViewportSize({ width: 1280, height: 800 });
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

const top = (screen: string) => expect.poll(() => app.topScreen(), { timeout: 5000 }).toBe(screen);
/** The menu item on the left that what is open belongs to, or the focused one. */
const current = () => app.page.locator(".title .menu-item.focused").evaluate((item) => item.firstChild!.textContent);
const card = () => app.page.locator(".screen:last-child .focused").evaluate((item) => `${(item as HTMLElement).dataset.group} ${item.firstChild!.textContent}`);
const clickMenu = (label: string) => app.page.locator(".title .menu-item", { hasText: label }).click();
/** Whether the menu can be seen and lies left of everything in the screen on top. */
const isBeside = () =>
  app.page.evaluate(() => {
    const menu = document.querySelector(".title .menu")!;
    const right = menu.getBoundingClientRect().right;
    const shown = [...document.querySelectorAll(".screen:last-child .card, .screen:last-child .focused")];
    return menu.checkVisibility({ visibilityProperty: true }) && shown.length > 0 && shown.every((element) => element.getBoundingClientRect().left >= right && element.getBoundingClientRect().right <= innerWidth);
  });

test("by keyboard, each choice opens beside the menu, and Back returns to the item it came from", async () => {
  expect(await app.page.locator(".title .menu-item").allTextContents()).toEqual(["Play alone", "Host a room", "Join a room", "Replays", "Options", "Quit"]);
  expect(await app.focusedItem()).toBe("Play alone");
  const ground = () => app.page.locator(".title .focused").evaluate((item) => getComputedStyle(item).backgroundColor);
  expect(await ground()).not.toBe("rgba(0, 0, 0, 0)");
  for (const [item, screen] of [["Play alone", "play-alone"], ["Join a room", "join"], ["Replays", "replays"], ["Options", "options"]] as const) {
    await app.choose(item);
    await top(screen);
    expect(await isBeside(), screen).toBe(true);
    expect(await current()).toBe(item);
    await app.press("Escape");
    await top("title");
    expect(await app.focusedItem()).toBe(item);
  }
  // Two steps deep, one step back at a time.
  await app.choose("Options");
  await app.choose("Player profiles");
  await top("profiles");
  expect(await isBeside()).toBe(true);
  await app.press("Escape");
  await top("options");
  expect(await app.focusedItem()).toBe("Player profiles");
  expect(app.errors).toEqual([]);
});

test("Play alone has a card per game, crossed with left and right, and a round starts from it", async () => {
  await app.press("ArrowRight");
  await top("play-alone");
  const seen = [];
  for (let i = 0; i < 8; i++) {
    seen.push(await card());
    if (i < 7) await app.press("ArrowRight");
  }
  expect(seen).toEqual(["Tetra", "Blob", "Capsule", "Panel"].flatMap((game) => [`${game} Classic`, `${game} Modern`]));
  for (let i = 0; i < 7; i++) await app.press("ArrowLeft");
  expect(await card()).toBe("Tetra Classic");
  // Further left is the menu.
  await app.press("ArrowLeft");
  await top("title");
  expect(await app.focusedItem()).toBe("Play alone");
  await app.press("Enter", "ArrowRight", "ArrowRight", "ArrowRight", "Enter");
  await app.screen("play");
  await expect.poll(() => app.page.locator(".title").count()).toBe(0);
  expect(app.errors).toEqual([]);
});

test("by mouse, the menu changes what is open, and closes it", async () => {
  await clickMenu("Options");
  await top("options");
  // Passing over the menu doesn't take the focus from what is open.
  await app.page.locator(".title .menu-item", { hasText: "Quit" }).hover();
  await app.page.mouse.move(100, 300, { steps: 5 });
  expect(await current()).toBe("Options");
  await app.page.locator(".screen:last-child .menu-item", { hasText: "Player profiles" }).click();
  await top("profiles");
  await clickMenu("Join a room");
  await top("join");
  expect(await current()).toBe("Join a room");
  await clickMenu("Join a room");
  await top("title");
  await clickMenu("Play alone");
  await app.page.locator('.screen:last-child .menu-item[data-group="Blob"]', { hasText: "Modern" }).click();
  await app.screen("play");
  expect(app.errors).toEqual([]);
});

test("a click on the menu can't interrupt what waits for a press", async () => {
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose("Standard", "Profiles");
  await app.choose("Controls");
  await app.focus("Game");
  while ((await app.focusedDetail()) !== "Targeting") await app.press("ArrowRight");
  await app.press("ArrowDown", "ArrowDown", "Enter");
  await top("action");
  await app.choose("Add an input");
  await top("listen");
  const at = (await app.page.locator(".title .menu-item", { hasText: "Quit" }).boundingBox())!;
  await app.page.mouse.click(at.x + 20, at.y + 10);
  await top("action");
  expect(app.errors).toEqual([]);
});

test("by controller, everything is reached and left", async () => {
  await app.connectController();
  await app.pressPad("A");
  await top("play-alone");
  await app.pressPad("DpadRight", "B");
  await top("title");
  for (const screen of ["join", "replays", "options"]) {
    await app.pressPad(...(screen === "join" ? (["DpadDown", "DpadDown"] as const) : (["DpadDown"] as const)), "A");
    await top(screen);
    await app.pressPad("B");
    await top("title");
  }
  expect(await app.focusedItem()).toBe("Options");
  await app.pressPad("DpadDown", "DpadDown");
  expect(await app.focusedItem()).toBe("Play alone");
  expect(app.errors).toEqual([]);
});

/** Texts to the right of the menu that the falling pieces could be seen behind: no element around them has a solid ground. */
const unprotected = () =>
  app.page.evaluate(() => {
    const walker = document.createTreeWalker(document.querySelector(".screen:last-child")!, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    let seen = 0;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent!.trim() || !node.parentElement!.checkVisibility()) continue;
      seen++;
      let isSolid = false;
      for (let at: Element | null = node.parentElement; at && !isSolid; at = at.parentElement) isSolid = at.id !== "screens" && at !== document.body && at !== document.documentElement && /^rgb\(/.test(getComputedStyle(at).backgroundColor);
      if (!isSolid) found.push(node.textContent!);
    }
    return seen === 0 ? ["no text at all"] : found;
  });

test("nothing falls behind the text of any screen that opens, and everything fits at every size", async () => {
  const check = async (name: string) => {
    await top(name);
    expect(await unprotected(), name).toEqual([]);
    for (const [width, height] of [[1920, 1080], [1280, 800], [960, 600]] as const) {
      await app.page.setViewportSize({ width, height });
      await app.page.waitForTimeout(200);
      expect(await isBeside(), `${name} at ${width}`).toBe(true);
      // No text runs out of its item or its card.
      const cut = await app.page.locator(".title .rail, .title .menu-item, .screen:last-child .card, .screen:last-child .menu-item, .screen:last-child .swatch, .screen:last-child .menu").evaluateAll((all) =>
        all.filter((element) => element.scrollWidth > element.clientWidth + 1).map((element) => element.textContent),
      );
      expect(cut, `${name} at ${width}`).toEqual([]);
      const cards = await app.page.locator(".screen:last-child .card").evaluateAll((all) => all.every((element) => element.getBoundingClientRect().bottom <= innerHeight));
      expect(cards, `${name} at ${width}`).toBe(true);
      await app.screenshot(`title-${name}-${width}x${height}`);
    }
    await app.page.setViewportSize({ width: 1280, height: 800 });
  };
  await app.choose("Play alone");
  await check("play-alone");
  await app.press("Escape");
  await app.choose("Join");
  await check("join");
  await app.choose("Address");
  await check("text-entry");
  await app.press("Escape");
  await app.choose("Search the LAN");
  await check("room-search");
  await app.press("Escape", "Escape");
  await app.choose("Replays");
  await check("replays");
  await app.press("Escape");
  await app.choose("Options");
  await check("options");
  await app.choose("Player profiles");
  await check("profiles");
  await app.choose("Standard", "Profiles");
  await check("profile");
  await app.choose("Handling");
  await check("handling");
  await app.press("Escape");
  await app.choose("Controls");
  await check("bindings");
  await app.choose("Move left");
  await check("action");
  expect(app.errors).toEqual([]);
});

test("all bindings of every game can be reached in the smallest window", async () => {
  await app.page.setViewportSize({ width: 960, height: 600 });
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose("Standard", "Profiles");
  await app.choose("Controls");
  for (let set = 0; set < 6; set++) {
    const count = await app.page.locator(".screen:last-child .menu-item").count();
    // `focusedItem` fails when the focused one can't be seen.
    const seen = new Set<string>();
    for (let i = 0; i < count; i++) {
      seen.add(await app.focusedItem());
      await app.press("ArrowDown");
    }
    expect(seen.size).toBe(count);
    expect(await app.focusedItem()).toBe("Game");
    await app.press("ArrowRight");
  }
  expect(app.errors).toEqual([]);
});

test("the pieces fall behind the title and what it opens, nowhere else, and follow the look", async () => {
  const places = () => app.page.locator(".falling-piece").evaluateAll((all) => all.map((piece) => Math.round(piece.getBoundingClientRect().top * 100)));
  const moving = () => app.page.evaluate(() => document.getAnimations().filter((one) => one.playState === "running").length);
  const pictures = () => app.page.locator(".falling-piece").evaluateAll((all) => all.map((piece) => (piece as HTMLCanvasElement).toDataURL()).join());
  const before = await places();
  expect(before.length).toBeGreaterThan(20);
  await app.page.waitForTimeout(500);
  const after = await places();
  expect(after.every((top, i) => top !== before[i])).toBe(true);
  const familiar = await pictures();
  await app.choose("Options");
  await app.choose("Color-blind look");
  expect(await pictures()).not.toBe(familiar);
  await app.choose("Color-blind look");
  expect(await pictures()).toBe(familiar);
  await app.press("Escape");

  await app.choose("Host");
  await top("lobby");
  expect(await moving()).toBe(0);
  await app.choose("Title screen");
  await top("title");
  await app.choose("Tetra Modern");
  await app.screen("play");
  await app.page.waitForTimeout(300);
  expect(await app.page.locator(".falling-piece").count()).toBe(0);
  expect(await moving()).toBe(0);
  expect(app.errors).toEqual([]);
});

test("with reduced motion the pieces stand still, spread as ever, and panels don't slide", async () => {
  await app.page.emulateMedia({ reducedMotion: "reduce" });
  await app.choose("Options");
  await top("options");
  expect(await app.page.evaluate(() => document.getAnimations().filter((one) => one.playState === "running").length)).toBe(0);
  const places = () => app.page.locator(".falling-piece").evaluateAll((all) => all.map((piece) => piece.getBoundingClientRect().top));
  const before = await places();
  await app.page.waitForTimeout(500);
  expect(await places()).toEqual(before);
  expect(before.filter((top) => top > 0 && top < 700).length).toBeGreaterThan(12);
  expect(app.errors).toEqual([]);
});

test("a click on a theme's picture chooses it", async () => {
  await app.choose("Options");
  await app.page.locator(".swatch", { hasText: "Pine" }).click();
  await app.focus("Theme");
  expect(await app.focusedDetail()).toBe("Pine");
  expect(await app.page.locator(".swatch.chosen").allTextContents()).toEqual(["Pine"]);
  await app.press("ArrowRight");
  expect(await app.page.locator(".swatch.chosen").allTextContents()).toEqual(["Plum"]);
  expect(app.errors).toEqual([]);
});

/** A match of four with long names, all games, and nobody pressing anything. */
function longReplay(playedAt: number): string {
  const games = ["tetra", "blob", "capsule", "panel"] as const;
  const setup: MatchSetup = { matchType: "versus", seats: games.map((game) => ({ board: modern(game) })) };
  const series = createSeries(4, { mode: "placement", schedule: "curve15", end: "rounds", count: 1, tie: "shared" }, 5);
  const { seed } = currentRound(series);
  const match = createMatch(setup, seed);
  const recorder = new RoundRecorder(setup, seed);
  while (match.phase === "playing") {
    const gone = match.roundFrame < 300 ? [] : [1, 2, 3].map((seat) => ({ seat, frame: match.roundFrame }));
    [0, 1, 2, 3].forEach((seat) => recorder.play(seat, 0));
    gone.forEach((order) => recorder.eliminate(order));
    match.step([0, 0, 0, 0], [], [], gone);
  }
  const players = games.map((_, seat) => ({ name: `Wilhelmina the ${seat + 1}.`, isOwn: seat === 0 }));
  return writeReplay(createReplay({ playedAt, players, series: recordRound(series, finishingGroups(match.winners, match.eliminations)), rounds: [recorder.finish(match.roundFrame)] }));
}

test("50 replays with long lines are usable in the smallest window", async () => {
  const folder = join(userData.folder, "replays");
  mkdirSync(folder, { recursive: true });
  const first = 1_766_620_800_000;
  const text = longReplay(first);
  for (let i = 0; i < 50; i++) writeFileSync(join(folder, `${first + i}-00000000.json`), text);
  await app.page.setViewportSize({ width: 960, height: 600 });
  await app.choose("Replays");
  await top("replays");
  const items = app.page.locator(".screen:last-child .menu-item");
  expect(await items.count()).toBe(51);
  const visible = await items.evaluateAll((all) => all.filter((item) => item.getBoundingClientRect().bottom <= innerHeight).length);
  expect(visible).toBeGreaterThanOrEqual(7);
  expect(await items.evaluateAll((all) => all.filter((item) => item.scrollWidth > item.clientWidth + 1).length)).toBe(0);
  expect(await isBeside()).toBe(true);
  await app.screenshotSizes("title-replays-50");
  await app.page.setViewportSize({ width: 960, height: 600 });
  // `focusedItem` fails when the focused one can't be seen.
  await app.press("ArrowUp");
  expect(await app.focusedItem()).toBe("Back");
  for (let i = 0; i < 12; i++) {
    await app.press("ArrowUp");
    await app.focusedItem();
  }
  // By mouse: scroll there, and pick one.
  await items.nth(20).hover();
  await app.page.mouse.wheel(0, 300);
  await items.nth(25).click();
  await top("replay-file");
  await app.screenshotSizes("title-replay-file");
  // The replay has the whole window, and nothing falls behind it. What opens over it is a side panel, not beside a menu that isn't there.
  await app.choose("Watch");
  await top("replay");
  await app.page.waitForTimeout(500);
  await app.press("Escape");
  await top("replay-menu");
  await app.focusedItem();
  expect(await app.page.locator('[data-screen="replay"]').boundingBox()).toMatchObject({ x: 0, width: 1280 });
  expect(await app.page.locator(".title").isVisible()).toBe(false);
  expect(await app.page.evaluate(() => document.getAnimations().filter((one) => one.playState === "running").length)).toBe(0);
  const box = (await app.page.locator(".screen:last-child .card").boundingBox())!;
  expect(box.x + box.width).toBeCloseTo(1280, 0);
  for (const [width, height] of [[1920, 1080], [1280, 800], [960, 600]] as const) {
    await app.resize(width, height);
    await app.screenshot(`replay-menu-${width}x${height}`);
  }
  await app.choose("Back to the replays");
  await top("replay-file");
  expect(await isBeside()).toBe(true);
  expect(app.errors).toEqual([]);
});

test("a lost room is explained on the title, with everything still in view", async () => {
  const two = await launchTwo();
  try {
    const { host, guest } = two;
    await joinRoom(guest, await openRoom(host));
    await host.choose("Close the room");
    await expect.poll(() => guest.topScreen(), { timeout: 5000 }).toBe("title");
    const message = guest.page.locator(".title .warning");
    for (const [width, height] of [[960, 600], [1280, 800], [1920, 1080]] as const) {
      await guest.page.setViewportSize({ width, height });
      expect(await message.isVisible()).toBe(true);
      expect(await message.textContent()).toBe("The host closed the room.");
      // As long as any message gets.
      const cut = await guest.page.evaluate(() => {
        const box = document.querySelector(".title .warning")!;
        const said = box.textContent;
        box.textContent = "The host has a different version of the game. Everyone needs the same one.";
        const parts = [...document.querySelectorAll(".rail h1, .rail .warning, .rail .menu, .rail .hint")].map((part) => part.getBoundingClientRect());
        box.textContent = said;
        return parts.filter((part, i) => part.top < (parts[i - 1]?.bottom ?? 0) || part.bottom > innerHeight).length;
      });
      expect(cut).toBe(0);
      await guest.screenshot(`title-message-${width}x${height}`);
    }
    expect([...host.errors, ...guest.errors]).toEqual([]);
  } finally {
    await two.close();
  }
});
