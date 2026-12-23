// Step 5: whole matches between the two new games, at one computer, between CPUs and online. Other files have Tetra and Blob.
import { afterEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { heading, HOST_SEAT, launchTwo, openRoom, shows, top } from "../support/twoApps";

const HOST = "Player 1 (host)";
const GUEST = "Player 2";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function launch(): Promise<DesktopApp> {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  return app;
}

async function chooseGame(app: DesktopApp, group: string, game: string): Promise<void> {
  await app.focus("Game", group);
  for (let i = 0; i < 10 && (await app.focusedDetail()) !== game; i++) await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe(game);
}

async function oneWin(app: DesktopApp): Promise<void> {
  await app.focus("First to");
  await app.press("ArrowLeft", "ArrowLeft");
  expect(await app.focusedDetail()).toBe("1 win");
}

async function dropUntilOver(app: DesktopApp): Promise<void> {
  for (let i = 0; i < 90 && (await app.topScreen()) === "play"; i++) {
    await app.press("Space");
    await app.page.waitForTimeout(150);
  }
}

test("two friends at one computer play Capsule against Panel to the end, attacking both ways", async () => {
  const app = await launch();
  await app.choose("Host");
  await app.screen("lobby");
  await oneWin(app);
  await chooseGame(app, HOST, "Capsule Modern");
  await chooseGame(app, GUEST, "Panel Modern");
  await app.screenshotSizes("capsule-panel-lobby");
  const starts: PreparedBoard[] = [
    { rows: ["yy......", "yy......", "yy......", "bbb.....", "rrr.....", "yybb...."], pieces: "RBYRBYRR" },
    // Swapping the third and fourth panel of the upper row clears six, 5 units.
    { rows: ["RRGRGG", "GBYBYG"], pieces: "RGBYRGBYRGBYGBYRGB" },
  ];
  await app.page.evaluate((boards) => {
    const post = Worker.prototype.postMessage as (message: unknown) => void;
    Worker.prototype.postMessage = function (message: { type: string; setup?: { seats: { board: object }[] } }) {
      if (message.type === "start") message.setup!.seats.forEach(({ board }, i) => Object.assign(board, { start: boards[i] }));
      post.call(this, message);
    };
  }, starts);
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await app.screen("play");
  // The shared keyboard's bindings: K moves the cursor down, O swaps.
  await app.press("KeyK", "KeyK", "KeyK", "KeyO");
  await app.press("KeyZ", "Space");
  await app.page.waitForTimeout(1300);
  await app.screenshotSizes("capsule-attacks-panel");
  await app.page.waitForTimeout(1500);
  await app.screenshotSizes("capsule-panel-landed");
  await dropUntilOver(app);
  await top(app, "match-results");
  expect(await heading(app)).toBe("Player 2 wins the match");
  await app.screenshotSizes("capsule-panel-results");
  expect(app.errors).toEqual([]);
});

test("a Capsule CPU and a Panel CPU play a whole match", async () => {
  const app = await launch();
  await app.choose("Host");
  await app.screen("lobby");
  await oneWin(app);
  await app.choose("Played by", HOST);
  await app.choose("Played by", GUEST);
  await chooseGame(app, HOST, "Capsule Classic");
  await chooseGame(app, GUEST, "Panel Classic");
  // A fixed round of 74 seconds. With random seeds, one in twelve lasts longer than this test waits.
  await app.page.evaluate(() => {
    const post = Worker.prototype.postMessage as (message: unknown) => void;
    Worker.prototype.postMessage = function (message: { type: string; seed?: number }) {
      if (message.type === "start") message.seed = 1;
      post.call(this, message);
    };
  });
  await app.choose("Start");
  await app.screen("play");
  await app.page.waitForTimeout(15_000);
  await app.screenshotSizes("capsule-panel-cpus");
  await top(app, "match-results", 150_000);
  expect(await heading(app)).toMatch(/^CPU [12] \(level 3\) wins the match$/);
  expect(app.errors).toEqual([]);
}, 200_000);

test("Panel and Capsule play a whole match online", async () => {
  const pair = await launchTwo();
  close = pair.close;
  const { host, guest } = pair;
  const { address, code } = await openRoom(host);
  await oneWin(host);
  await chooseGame(host, HOST_SEAT, "Panel Modern");
  await guest.choose("Join");
  await guest.screen("join");
  for (const [label, text] of [["Address", address], ["Room code", code]] as const) {
    await guest.choose(label);
    await guest.screen("text-entry");
    for (let i = 0; i < 20; i++) await guest.page.keyboard.press("Backspace");
    await guest.page.keyboard.type(text);
    await guest.press("Enter");
  }
  await guest.choose("Join");
  await top(guest, "lobby");
  await chooseGame(guest, "Player 2 (you)", "Capsule Modern");
  await shows(host, "Game", "Player 2", "Capsule Modern");
  await guest.choose("Ready", "Player 2 (you)");
  await host.choose("Ready", HOST_SEAT);
  await shows(host, "Start", undefined, "");
  await host.choose("Start");
  await Promise.all([host.screen("play"), guest.screen("play")]);
  for (let i = 0; i < 4; i++) {
    await host.press("ArrowDown", "KeyX", "ArrowRight");
    await guest.press("ArrowLeft", "KeyX", "Space");
    await guest.page.waitForTimeout(150);
  }
  await Promise.all([host.screenshotSizes("panel-capsule-online-host"), guest.screenshotSizes("panel-capsule-online-guest")]);
  await dropUntilOver(guest);
  await Promise.all([top(host, "match-results"), top(guest, "match-results")]);
  for (const app of [host, guest]) expect(await heading(app)).toBe("Player 1 wins the match");
  await host.screenshotSizes("panel-capsule-online-results");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
