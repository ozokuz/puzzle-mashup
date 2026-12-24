// Music and sounds in Swap at one computer: GDD 4.2 and 8.
import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

const HOST = "Player 1 (host)";
const GUEST = "Player 2";

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(async () => {
  userData = temporaryUserData();
  app = await DesktopApp.launch(userData.folder);
  await app.listenToMusic();
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

async function turnTo(text: string, key = "ArrowRight"): Promise<void> {
  for (let i = 0; i < 40 && (await app.focusedDetail()) !== text; i++) await app.press(key);
  expect(await app.focusedDetail()).toBe(text);
}

/** Waits for player 1's swap to this turn, from 1. */
const turn = (count: number) =>
  expect.poll(async () => (await app.matchEvents()).filter((event) => event.type === "swapped" && event.seat === 0).length, { timeout: 40_000, interval: 50 }).toBe(count);

test("one track plays through every swap of a round, and a sound warns of each", { timeout: 150_000 }, async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await turnTo("Swap");
  await app.focus("Swap every");
  await turnTo("10 seconds", "ArrowLeft");
  await app.focus("Games", HOST);
  expect(await app.focusedDetail()).toBe("Tetra Modern → Blob Modern");
  await app.choose("Games", GUEST);
  await app.screen("swap-boards");
  await app.focus("First");
  await turnTo("Panel Modern");
  await app.press("Escape");
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.fixSeed(1);
  await app.choose("Start");
  await app.screen("play");

  await expect.poll(async () => (await app.musicLoops()).length, { timeout: 9000 }).toBe(2);
  const loops = await app.musicLoops();
  expect((await app.matchEvents()).filter(({ type }) => type === "swapped")).toEqual([]);

  await turn(1);
  // Three ticks, each half a step higher, and one swap for both.
  const swapSounds = [880, 932, 988, 294];
  expect((await app.soundPitches()).map(Math.round).filter((pitch) => swapSounds.includes(pitch))).toEqual(swapSounds);

  await turn(2);
  // Nothing else was started or even made, and the same loops are still heard.
  expect((await app.music(2)).loudness).toBeGreaterThan(0.01);
  expect(await app.musicLoops()).toEqual(loops);
  expect(await app.musicMade()).toHaveLength(2);
  expect(app.errors).toEqual([]);
});
