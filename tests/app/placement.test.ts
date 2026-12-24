// A Placement match from its setup to its final standings: GDD 5.3 and 7.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

/** Tops out within seconds, whoever plays it. */
const DOOMED: PreparedBoard = { rows: Array.from({ length: 20 }, () => "....ZZ...."), pieces: "OO" };
/** The same, some seconds later. */
const LOW: PreparedBoard = { rows: DOOMED.rows.slice(5), pieces: "OO" };
/** Rows that can't be cleared from above. The higher, the sooner it is over. */
const full = (height: number): PreparedBoard => ({
  rows: Array.from({ length: height }, (_, i) => (i % 2 === 0 ? "ZZZ.ZZZZZZ" : "ZZZZZZ.ZZZ")), pieces: "OO",
});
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
const hint = () => app.page.locator(".screen:last-child .hint").first().textContent();
const onTop = (screen: string, timeout = 30_000) => expect.poll(() => app.topScreen(), { timeout }).toBe(screen);
/** Place, name, latest round and total of each player, best first. */
const table = () =>
  app.page.locator(".screen:last-child .standing:not(.header)").evaluateAll((rows) =>
    rows.map((row) => [...row.children].map((cell) => cell.textContent)),
  );
const captions = () => app.page.locator('[data-screen="play"] .caption .name').allTextContents();
/** Nobody in the standings is outside the window, cut off by the card or too small to read. */
const isAllVisible = () =>
  app.page.evaluate(() => {
    const card = document.querySelector(".screen:last-child .card")!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>(".screen:last-child .standing")].every((row) => {
      const box = row.getBoundingClientRect();
      const name = row.querySelector<HTMLElement>(".name")!;
      return box.top >= card.top && box.bottom <= Math.min(card.bottom, innerHeight) && box.left >= 0 && box.right <= innerWidth
        && parseFloat(getComputedStyle(row).fontSize) >= 11 && name.scrollWidth <= name.clientWidth + 1;
    });
  });

async function inBothSizes(name: string): Promise<void> {
  for (const [width, height] of [[960, 600], [1280, 800]] as const) {
    await app.page.setViewportSize({ width, height });
    expect(await isAllVisible(), `${name} at ${width}×${height}`).toBe(true);
  }
  await app.screenshotSizes(name);
}

async function detailOf(label: string, group?: string): Promise<string> {
  await app.focus(label, group);
  return app.focusedDetail();
}

test("three players tie for the lead, two settle it in a tiebreak round while the third watches, and all see the standings", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  expect(await detailOf("Scoring")).toBe("Automatic: First-to");
  await app.focus("Add a CPU");
  await app.press("ArrowLeft", "ArrowLeft", "Enter");
  expect(await detailOf("Scoring")).toBe("Automatic: Placement");
  expect(await detailOf("Points")).toBe("Automatic: Player count");
  expect(await detailOf("Tie for the lead")).toBe("Tiebreak round");
  expect(await detailOf("Round limit")).toBe("5 rounds");
  await app.press("ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft");
  expect(await app.focusedDetail()).toBe("1 round");
  await app.screenshotSizes("placement-lobby");
  await app.choose("Ready", "Player 1 (host)");
  await app.choose("Ready", "Player 2");

  // The CPU is out first. Nobody touches the other two boards, which are dealt alike, so they fall together.
  await app.prepare(LOW, LOW, DOOMED);
  await app.fixSeed(1);
  await app.choose("Start");
  await onTop("round-result");
  expect(await heading()).toBe("Player 1 and Player 2 share the round");
  expect(await table()).toEqual([["1", "Player 1", "+3", "3"], ["1", "Player 2", "+3", "3"], ["3", "CPU 3 (level 1)", "+0", "0"]]);
  expect(await hint()).toBe("Tiebreak round next: Player 1 and Player 2");
  await app.prepare(LOW, DOOMED);
  await inBothSizes("placement-round");

  await onTop("play");
  expect(await captions()).toEqual(["Player 1", "Player 2"]);
  await app.screenshotSizes("placement-tiebreak");
  await onTop("match-results");
  expect(await heading()).toBe("Player 1 wins the match");
  expect(await table()).toEqual([["1", "Player 1", "Won", "3"], ["2", "Player 2", "Out", "3"], ["3", "CPU 3 (level 1)", "", "0"]]);
  await inBothSizes("placement-results");

  await app.page.waitForTimeout(500);
  await app.choose("Match setup");
  await onTop("lobby");
  await app.focus("Tie for the lead");
  await app.press("ArrowRight");
  await app.focus("Match ends");
  await app.press("ArrowRight");
  await app.focus("Target score");
  await app.press("ArrowRight");
  await app.close();
  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  expect(await detailOf("Tie for the lead")).toBe("Shared victory");
  expect(await detailOf("Target score")).toBe("35 points");
  expect(app.errors).toEqual([]);
});

test.each([10, 24, 45, 68, 99])("the final standings of %i players fit in the window", async (players) => {
  await app.close();
  const seats = Array.from({ length: players }, () => ({ player: { kind: "cpu", level: 1 } }));
  writeFileSync(join(userData.folder, "settings.json"), JSON.stringify({ lobbySetup: { seats, scoring: { ...DEFAULT_SCORING, rounds: 1, tie: "shared" } } }));
  app = await DesktopApp.launch(userData.folder);
  await app.choose("Host");
  await app.screen("lobby");
  await app.prepare(...Array.from({ length: players }, (_, i) => (i === 5 ? EMPTY : full(20 - (i % 4)))));
  await app.fixSeed(1);
  // From the top of the list, up goes around to its end.
  await app.press("ArrowUp", "ArrowUp", "ArrowUp");
  expect(await app.focusedItem()).toBe("Start");
  await app.press("Enter");
  await onTop("match-results", 60_000);
  expect(await table()).toHaveLength(players);
  await inBothSizes(`standings-${players}`);
  expect(app.errors).toEqual([]);
});
