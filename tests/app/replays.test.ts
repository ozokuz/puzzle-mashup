// #91: finished matches save themselves, and the Replays menu lists, plays and deletes them.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { Replay } from "../../src/core/replay/replay";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { top } from "../support/twoApps";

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

const folder = () => join(userData.folder, "replays");
const files = () => readdirSync(folder()).sort();
const read = (file: string) => JSON.parse(readFileSync(join(folder(), file), "utf8")) as Replay;
const rows = () => app.page.locator('[data-screen="replays"] .menu-item').evaluateAll((items) => items.map((item) => item.querySelector("small")!.textContent!.split("\n")));
const bar = () => app.page.locator(".replay-bar").evaluate((own: HTMLElement) => ({ frame: Number(own.dataset.frame), state: own.dataset.state, status: own.querySelector(".status")!.textContent, time: own.querySelector(".time")!.textContent }));
const captions = () => app.page.locator('[data-screen="replay"] .pips').evaluateAll((all) => all.map((pips) => Number((pips as HTMLElement).dataset.wins)));

async function pileUp(key: string, screen: string): Promise<void> {
  for (let i = 0; i < 60 && (await app.topScreen()) === screen; i++) await app.press(key);
}

async function playAlone(): Promise<void> {
  await app.choose("Tetra Modern");
  await app.screen("play");
  // Long enough to have something to pause.
  await app.page.waitForTimeout(3000);
  await pileUp("Space", "play");
  await app.screen("results");
}

test("a match between two players is saved, listed and played again, with every control", async () => {
  // Nothing yet.
  await app.choose("Replays");
  await app.screen("replays");
  expect(await app.focusedItem()).toBe("Back");
  await app.screenshot("replays-none");
  await app.press("Escape");

  await app.choose("Host");
  await app.screen("lobby");
  await app.focus("Game", "Player 1 (host)");
  while ((await app.focusedDetail()) !== "Tetra Modern") await app.press("ArrowRight");
  await app.focus("First to");
  await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("2 wins");
  await app.choose("Ready", "Player 1 (host)");
  await app.choose("Ready", "Player 2");
  await app.choose("Start");
  for (const [key, next] of [["Space", "round-result"], ["Semicolon", "round-result"], ["Space", "match-results"]] as const) {
    await top(app, "play");
    await app.page.waitForTimeout(2000);
    await pileUp(key, "play");
    await app.screen(next);
  }
  // Saved with the last frame, so closing the app now loses nothing.
  expect(files()).toHaveLength(1);
  await app.close();
  app = await DesktopApp.launch(userData.folder);
  await app.choose("Replays");
  await app.screen("replays");
  const saved = read(files()[0]!);
  expect(saved.info.series!.rounds.map(({ finish }) => finish[0])).toEqual([[1], [0], [1]]);
  expect(await rows()).toEqual([["Versus · Player 1 and Player 2", expect.stringMatching(/^Player 2 wins the match · \d:\d\d$/)], [""]]);
  expect(await app.focusedItem()).toMatch(/^\d+ \w+ \d{4}, \d\d:\d\d$/);
  await app.press("Enter");
  await app.screen("replay-file");
  await app.screenshot("replay-file");

  await app.choose("Watch");
  await app.screen("replay");
  await expect.poll(async () => (await bar()).frame, { timeout: 10_000 }).toBeGreaterThan(60);
  expect((await bar()).status).toBe("Round 1 of 3");
  expect(await captions()).toEqual([0, 0]);
  expect(await app.canvasColors()).toBeGreaterThan(8);

  // Pausing holds the frame, and going back and ahead shows another one at once.
  await app.press("Space");
  await expect.poll(async () => (await bar()).state).toBe("paused");
  const held = (await bar()).frame;
  await app.page.waitForTimeout(300);
  expect((await bar()).frame).toBe(held);
  await app.press("ArrowRight");
  await expect.poll(async () => (await bar()).frame).toBe(Math.min(held + 300, saved.info.frames[0]!));
  await app.press("Home");
  await expect.poll(async () => (await bar()).frame).toBe(0);
  const track = (await app.page.locator(".replay-bar .track").boundingBox())!;
  await app.page.mouse.click(track.x + track.width * 0.75, track.y + track.height / 2);
  await expect.poll(async () => (await bar()).frame).toBeCloseTo(saved.info.frames[0]! * 0.75, -1);
  await app.screenshotSizes("replay-versus");

  // Speeds from half to four times, counted against the clock.
  const speedOf = async () => {
    const [from, at] = [(await bar()).frame, performance.now()];
    await app.page.waitForTimeout(600);
    return (((await bar()).frame - from) / (performance.now() - at)) * (1000 / 60);
  };
  await app.press("Home", "ArrowDown", "Space");
  expect(await app.page.locator(".replay-bar").textContent()).toContain("0.5×");
  expect(await speedOf()).toBeCloseTo(0.5, 0);
  await app.press("Home", "ArrowUp", "ArrowUp", "ArrowUp");
  expect(await app.page.locator(".replay-bar").textContent()).toContain("4×");
  await app.press("Home");
  const fast = await speedOf();
  expect(fast).toBeGreaterThan(2.5);
  expect(fast).toBeLessThan(5);

  // The rounds follow each other, with the score of that moment, up to the end of the match.
  await expect.poll(async () => (await bar()).status, { timeout: 15_000 }).toBe("Round 2 of 3");
  expect(await captions()).toEqual([0, 1]);
  await app.press("PageDown");
  await expect.poll(captions).toEqual([1, 1]);
  await expect.poll(async () => (await bar()).status, { timeout: 30_000 }).toBe("Player 2 wins the round");
  await expect.poll(async () => (await bar()).state).toBe("paused");
  expect((await bar()).frame).toBe(saved.info.frames[2]);

  // From the menu to any round.
  await app.press("Escape");
  await app.screen("replay-menu");
  // It is a side panel like any other, and what it leads to takes its place. The boards stay in view, and all of the bar.
  const inPanel = async (screen: string) => {
    await top(app, screen);
    await app.focusedItem();
    const panel = (await app.page.locator(".screen:last-child .card").boundingBox())!;
    const under = (await app.page.locator(".replay-bar").boundingBox())!;
    const width = await app.page.evaluate(() => innerWidth);
    expect(Math.round(panel.x + panel.width), screen).toBe(width);
    expect(panel.x, screen).toBeGreaterThan(width / 2);
    expect([panel.y, Math.round(panel.y + panel.height)], screen).toEqual([0, Math.round(under.y)]);
    expect(await app.page.locator(".screen:last-child").evaluate((overlay) => getComputedStyle(overlay).backgroundColor), "the boards are only dimmed").toMatch(/\/ 0\.45\)$/);
    await lookAtSizes(screen);
  };
  /** Pictures at every size, and the window as it was. */
  const lookAtSizes = async (screen: string) => {
    const [width, height] = await app.page.evaluate(() => [innerWidth, innerHeight] as const);
    for (const [w, h] of [[1920, 1080], [1280, 800], [960, 600]] as const) {
      await app.resize(w, h);
      await app.focusedItem();
      await app.screenshot(`replay-panel-${screen}-${w}x${h}`);
    }
    await app.resize(width, height);
  };
  await inPanel("replay-menu");
  expect(await app.page.locator(".screen:last-child .card").evaluate((card) => getComputedStyle(card).animationName)).toBe("slide-in");
  await app.choose("Options");
  await inPanel("options");
  await app.choose("Player profiles");
  await inPanel("profiles");
  await app.choose("Standard");
  await inPanel("profile");
  await app.choose("Controls");
  await inPanel("bindings");
  await app.press("Escape");
  await app.choose("Handling");
  await inPanel("handling");
  await app.press("Escape", "Escape", "Escape", "Escape");
  await top(app, "replay-menu");
  // The mouse still works the bar.
  const speed = app.page.locator(".replay-bar button[aria-label=Speed]");
  await speed.click();
  expect(await speed.textContent()).toBe("0.5×");
  expect(await app.page.locator(".screen:last-child .menu-item", { hasText: "Speed" }).locator("small").textContent(), "the menu follows").toBe("0.5×");
  // The accent color is for the focus alone.
  await speed.hover();
  const [hovered, accents] = await speed.evaluate((element) => {
    const probe = document.body.appendChild(document.createElement("i"));
    const colors = ["--accent", "--accent-soft"].map((name) => {
      probe.style.setProperty("color", `var(${name})`);
      return getComputedStyle(probe).color;
    });
    probe.remove();
    const { backgroundColor, boxShadow } = getComputedStyle(element);
    return [`${backgroundColor} ${boxShadow}`, colors] as const;
  });
  for (const color of accents) expect(hovered).not.toContain(color);
  expect(hovered).toMatch(/inset/);
  await app.screenshot("replay-bar-hover");
  const place = (await app.page.locator(".replay-bar .track").boundingBox())!;
  await app.page.mouse.click(place.x + place.width * 0.5, place.y + place.height / 2);
  await expect.poll(async () => (await bar()).frame).toBeCloseTo(saved.info.frames[2]! * 0.5, -1);
  // Play that reaches the end of a round doesn't take the menu away.
  await app.page.locator(".replay-bar button[aria-label='Previous round']").click();
  await top(app, "replay");
  await expect.poll(async () => (await bar()).status).toMatch(/^Round 2 of 3/);
  await app.press("Escape");
  await app.screen("replay-menu");
  if ((await bar()).state === "paused") await app.page.locator(".replay-bar .wide").click();
  await app.page.mouse.click(place.x + place.width - 1, place.y + place.height / 2);
  await expect.poll(async () => (await bar()).status).toBe("Player 1 wins the round");
  await app.page.waitForTimeout(2500);
  expect(await app.topScreen()).toBe("replay-menu");
  await app.press("Escape");
  await expect.poll(async () => (await bar()).status, { timeout: 10_000 }).toMatch(/^Round 3 of 3/);
  await app.press("Escape");
  await app.screen("replay-menu");
  await app.choose("Round 1");
  await top(app, "replay");
  await expect.poll(async () => (await bar()).status).toBe("Round 1 of 3");
  expect(await captions()).toEqual([0, 0]);

  // Going to the end by hand stays there while paused or while the mouse holds the timeline, and otherwise goes on like play does.
  const now = (await app.page.locator(".replay-bar .track").boundingBox())!;
  const end = [now.x + now.width - 1, now.y + now.height / 2] as const;
  const staysAtTheEnd = async (state: string) => {
    await expect.poll(async () => (await bar()).status).toBe("Player 2 wins the round");
    await app.page.waitForTimeout(2500);
    expect(await bar()).toMatchObject({ status: "Player 2 wins the round", state });
    expect(await captions()).toEqual([0, 0]);
  };
  await app.press("Space");
  await app.page.mouse.click(...end);
  await staysAtTheEnd("paused");
  await app.press("Space");
  await expect.poll(async () => (await bar()).state).toBe("playing");
  await app.page.mouse.move(...end);
  await app.page.mouse.down();
  await staysAtTheEnd("paused");
  await app.page.mouse.up();
  await expect.poll(captions).toEqual([0, 1]);
  await expect.poll(async () => (await bar()).state).toBe("playing");
  await app.press("Escape");
  await app.choose("Back to the replays");
  await top(app, "replay-file");
  expect(app.errors).toEqual([]);
});

test("a round alone is saved, and deleting it takes a second word", async () => {
  await playAlone();
  await expect.poll(() => files().length).toBe(1);
  await app.page.waitForTimeout(500);
  await app.choose("Title screen");
  await app.choose("Replays");
  await app.screen("replays");
  expect(await rows()).toEqual([["Alone, Tetra Modern", expect.stringMatching(/^Topped out · \d:\d\d$/)], [""]]);
  await app.press("Enter");
  await app.choose("Watch");
  await app.screen("replay");
  await expect.poll(async () => (await bar()).frame, { timeout: 10_000 }).toBeGreaterThan(30);
  await app.screenshotSizes("replay-alone");
  // The end is the end of the replay. Playing on starts it anew.
  for (let i = 0; i < 40 && (await bar()).status !== "Topped out"; i++) await app.press("ArrowRight");
  await app.press("Space");
  await expect.poll(async () => (await bar()).status).toBe("");
  expect((await bar()).frame).toBeLessThan(200);
  await app.press("Escape");
  await app.choose("Back to the replays");
  await app.choose("Delete");
  await app.screen("delete-replay");
  expect(await app.focusedItem()).toBe("Keep it");
  await app.press("Enter");
  expect(files()).toHaveLength(1);
  await app.choose("Delete");
  await app.choose("Delete");
  await top(app, "replays");
  expect(await rows()).toEqual([[""]]);
  expect(files()).toEqual([]);
  expect(app.errors).toEqual([]);
});

test("only the 50 newest are kept, and files that can't be played say why and hide nobody else", async () => {
  await playAlone();
  await expect.poll(() => files().length).toBe(1);
  const text = readFileSync(join(folder(), files()[0]!), "utf8");
  const time = Number(files()[0]!.split("-")[0]);
  const put = (ago: number, content: string) => writeFileSync(join(folder(), `${time - ago * 60_000}-0000000${ago % 10}.json`), content);
  mkdirSync(folder(), { recursive: true });
  put(1, "not a replay");
  put(2, text.replace(/"rules":\d+/, '"rules":999'));
  put(3, text.replace(/"rules":\d+/, '"rules":0'));
  put(4, text.slice(0, -300));
  put(5, "");
  for (let ago = 6; ago < 50; ago++) put(ago, text);
  expect(files()).toHaveLength(50);
  const [oldest, second] = files();

  await app.page.waitForTimeout(500);
  await app.choose("Play again");
  await app.screen("play");
  await pileUp("Space", "play");
  await app.screen("results");
  await expect.poll(() => files().includes(oldest!)).toBe(false);
  expect(files()).toHaveLength(50);
  expect(files()[0]).toBe(second);

  await app.page.waitForTimeout(500);
  await app.choose("Title screen");
  await app.choose("Replays");
  await app.screen("replays");
  const shown = await rows();
  expect(shown).toHaveLength(51);
  expect(shown[2]).toEqual([expect.stringMatching(/^The file is damaged/)]);
  expect(shown[3]).toEqual(["Alone, Tetra Modern", expect.stringMatching(/^Made by a newer version/)]);
  expect(shown[4]).toEqual(["Alone, Tetra Modern", expect.stringMatching(/^Made by an older version/)]);
  await app.screenshotSizes("replays");

  await app.press("ArrowDown", "ArrowDown", "ArrowDown", "Enter");
  await app.screen("replay-file");
  expect(await app.page.locator(".screen:last-child .warning").textContent()).toContain("newer version");
  expect(await app.focusedItem()).toBe("Delete");
  await app.choose("Watch");
  expect(await app.topScreen()).toBe("replay-file");
  await app.screenshot("replay-newer");
  // Cut off, which shows only when all of it is read.
  await app.press("Escape", "ArrowDown", "ArrowDown", "Enter");
  await app.choose("Watch");
  await expect.poll(() => app.page.locator(".screen:last-child .warning").textContent()).toContain("damaged");
  await app.press("Escape", "Escape");
  await top(app, "title");
  expect(app.errors).toEqual([]);
});

test("a replay is watched with a controller alone", async () => {
  await playAlone();
  await app.page.waitForTimeout(500);
  await app.choose("Title screen");
  await app.choose("Replays");
  await app.screen("replays");
  await app.connectController();
  await app.pressPad("A");
  await app.screen("replay-file");
  await app.pressPad("A");
  await app.screen("replay");
  await expect.poll(async () => (await bar()).frame, { timeout: 10_000 }).toBeGreaterThan(30);
  await app.pressPad("A");
  expect((await bar()).state).toBe("paused");
  await app.pressPad("X");
  await expect.poll(async () => (await bar()).frame).toBe(0);
  await app.pressPad("B");
  await app.screen("replay-menu");
  await app.pressPad("B");
  await top(app, "replay");
  expect(app.errors).toEqual([]);
}, 60_000);
