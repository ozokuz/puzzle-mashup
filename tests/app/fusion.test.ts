// Step 6: a local Fusion match from setup to results.
import { afterEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { heading, top } from "../support/twoApps";

const HOST = "Player 1 (host)";
const GUEST = "Player 2";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

test("two people at one computer play Fusion from setup to results", async () => {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  await app.choose("Host");
  await app.screen("lobby");
  await app.focus("Match type");
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("Fusion");
  await app.focus("Game", GUEST);
  expect(await app.focusedDetail()).toBe("Tetra + Blob");
  await app.focus("First to");
  await app.press("ArrowLeft", "ArrowLeft");
  expect(await app.focusedDetail()).toBe("1 win");
  await app.screenshotSizes("fusion-lobby");

  const starts: PreparedBoard[] = [
    // Two lines, then the red blobs meet: a 2-chain that sends 6 + 4 units.
    { rows: ["r.......", "III..III", "TTT..LLL", "rg.OO.yy", "rrbOO.#b"], pieces: "O rg T by I J" },
    { rows: ["...gb...", "...rg...", "JJ.by.SS", "ggby#rrb"], pieces: "O by L rr S gb" },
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
  await app.page.waitForTimeout(300);
  await app.screenshotSizes("fusion-start");
  await app.press("Space");
  await app.page.waitForTimeout(150);
  await app.screenshot("fusion-clearing");
  await app.page.waitForTimeout(750);
  await app.screenshotSizes("fusion-chain");
  // The shared keyboard's bindings: a semicolon drops, H holds.
  await app.press("Semicolon");
  await app.page.waitForTimeout(900);
  await app.press("KeyH");
  await app.press("KeyC");
  await app.page.waitForTimeout(300);
  await app.screenshotSizes("fusion-landed");
  for (let i = 0; i < 90 && (await app.topScreen()) === "play"; i++) {
    await app.press("Semicolon");
    await app.page.waitForTimeout(250);
  }
  await top(app, "match-results");
  expect(await heading(app)).toBe("Player 1 wins the match");
  await app.screenshotSizes("fusion-results");
  expect(app.errors).toEqual([]);
});
