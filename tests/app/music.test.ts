import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { TRACK_SECONDS } from "../support/music";

const ROOT = resolve(import.meta.dirname, "../..");
/** Nobody clears anything on this board, and every O adds two rows. */
const LOW_BOARD = { rows: Array<string>(8).fill("####.#####"), pieces: "OOOOOOOO" };
/** Far below the quietest music. */
const SILENCE = 0.001;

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

const loudness = async (seconds?: number) => (await app.music(seconds)).loudness;

/** Plays Tetra alone. */
async function playTetra(): Promise<void> {
  await app.choose("Tetra Modern");
  await app.screen("play");
}

test("music plays in a round, intensifies in danger, pauses, turns off and stops at the end", async () => {
  expect(await loudness()).toBe(0);
  await app.prepare(LOW_BOARD);
  await playTetra();
  await expect.poll(() => loudness(), { timeout: 15_000 }).toBeGreaterThan(SILENCE * 10);
  const calm = await app.music(3);

  await app.press("Space", "Space", "Space", "Space");
  await app.page.waitForTimeout(1500);
  const danger = await app.music(3);
  expect(danger.loudness).toBeGreaterThan(calm.loudness * 1.15);
  // Nothing started over: it is still the same loops.
  expect(danger.starts).toBe(calm.starts);

  await app.press("Escape");
  await app.screen("pause");
  await app.page.waitForTimeout(500);
  expect(await loudness()).toBe(0);
  await app.press("Escape");
  await expect.poll(() => app.topScreen()).toBe("play");
  const resumed = await app.music();
  expect(resumed.loudness).toBeGreaterThan(SILENCE * 10);
  expect(resumed.starts).toBe(calm.starts);

  // A new round with room for the rest of the test. The music of the round that was left doesn't come back.
  await app.press("Escape");
  await app.choose("Quit to title");
  await app.screen("title");
  await playTetra();
  await expect.poll(() => loudness(), { timeout: 15_000 }).toBeGreaterThan(SILENCE * 10);
  expect((await app.music()).starts).toBe(calm.starts * 2);

  await app.press("Escape");
  await app.choose("Options");
  await app.focus("Music volume");
  expect(await app.focusedDetail()).toBe("6 of 10");
  await app.screenshotSizes("options-music");
  for (let i = 0; i < 6; i++) await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("Off");
  await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("Off");
  await app.press("Escape", "Escape");
  await expect.poll(() => app.topScreen()).toBe("play");
  await app.page.waitForTimeout(500);
  expect(await loudness()).toBe(0);

  // Turned on again in the same round, it goes on.
  await app.press("Escape");
  await app.choose("Options");
  await app.focus("Music volume");
  await app.press("ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight");
  await app.press("Escape", "Escape");
  await expect.poll(() => app.topScreen()).toBe("play");
  const quieter = await app.music();
  expect(quieter.loudness).toBeGreaterThan(SILENCE);
  expect(quieter.loudness).toBeLessThan(calm.loudness * 0.8);

  for (let i = 0; i < 20 && (await app.topScreen()) === "play"; i++) await app.press("Space");
  await app.screen("results");
  await app.page.waitForTimeout(500);
  expect(await loudness()).toBe(0);

  // The next round starts its music from the beginning.
  await app.choose("Play again");
  await expect.poll(() => loudness(), { timeout: 15_000 }).toBeGreaterThan(SILENCE);
  expect((await app.music()).starts).toBe(calm.starts * 3);
  expect(app.errors).toEqual([]);
});

test("the volume is remembered, and music that is off doesn't start", async () => {
  await app.choose("Options");
  await app.focus("Music volume");
  for (let i = 0; i < 6; i++) await app.press("ArrowLeft");
  await app.close();
  app = await DesktopApp.launch(userData.folder);
  await app.listenToMusic();
  await app.choose("Options");
  await app.focus("Music volume");
  expect(await app.focusedDetail()).toBe("Off");
  await app.press("Escape");
  await playTetra();
  expect(await app.music(2)).toEqual({ loudness: 0, starts: 0 });
  expect(app.errors).toEqual([]);
});

/** The tracks that played, by their lengths. Both layers of each start together. */
const played = async () => (await app.musicLoops()).filter((_, i) => i % 2 === 0).map(({ seconds }) => Math.round(seconds));
const lengths = (...names: (keyof typeof TRACK_SECONDS)[]) => names.map((name) => Math.round(TRACK_SECONDS[name]));

test("each round plays a track of the song list from Options, which is random at first and is remembered", { timeout: 120_000 }, async () => {
  /** Plays a round alone until its music starts, and leaves it. `chance` is what the app gets instead of a random number. */
  const playRound = async (chance: number) => {
    const before = (await played()).length;
    await app.page.evaluate((value) => void (Math.random = () => value), chance);
    await playTetra();
    await expect.poll(async () => (await played()).length, { timeout: 15_000 }).toBe(before + 1);
    await app.press("Escape");
    await app.choose("Quit to title");
    await app.screen("title");
  };
  const songList = async () => {
    await app.choose("Options");
    await app.focus("Song list");
    return app.focusedDetail();
  };

  expect(await songList()).toBe("Random");
  await app.press("Escape");
  await playRound(0);
  await playRound(0.99);
  expect(await played()).toEqual(lengths("march", "storm"));

  expect(await songList()).toBe("Random");
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("Calm");
  await app.press("Escape");
  await playRound(0.99);
  expect(await songList()).toBe("Calm");
  await app.press("Enter");
  expect(await app.focusedDetail()).toBe("Battle");
  await app.press("Escape");
  await playRound(0);
  expect(await played()).toEqual(lengths("march", "storm", "sprint", "clash"));

  await app.close();
  app = await DesktopApp.launch(userData.folder);
  await app.listenToMusic();
  expect(await songList()).toBe("Battle");
  await app.press("Escape");
  await playRound(0.99);
  expect(await played()).toEqual(lengths("storm"));
  expect(app.errors).toEqual([]);
});

test("another song list counts from the next round, and doesn't touch the music of this one", async () => {
  await playTetra();
  await expect.poll(async () => (await played()).length, { timeout: 15_000 }).toBe(1);
  await app.press("Escape");
  await app.choose("Options");
  await app.focus("Song list");
  await app.press("ArrowRight", "ArrowRight", "Escape", "Escape");
  await expect.poll(() => app.topScreen()).toBe("play");
  expect((await app.music(2)).loudness).toBeGreaterThan(SILENCE * 10);
  expect(await played()).toHaveLength(1);
  expect(app.errors).toEqual([]);
});

test("an audio file can replace a track", async () => {
  // As app.ts would do it, with a file of one second that holds a plain tone.
  const name = `test-music-${process.pid}`;
  const folder = join(ROOT, "dist/renderer", name);
  mkdirSync(folder, { recursive: true });
  try {
    writeFileSync(join(folder, "tone.wav"), wav(Array.from({ length: 8000 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 200 * i) / 8000))));
    const { outputFiles } = await build({
      stdin: {
        contents: `
          import { fileTrack, SYNTH_MUSIC } from "./src/app/assets/music";
          import { MusicPlayer } from "./src/app/sound/musicPlayer";
          window.replaced = new MusicPlayer({ ...SYNTH_MUSIC, march: fileTrack("${name}/tone.wav") }, 10);
        `,
        resolveDir: ROOT,
      },
      bundle: true, write: false, format: "iife",
    });
    await app.page.evaluate(outputFiles[0]!.text);
    const play = (danger: number) =>
      app.page.evaluate((level) => {
        (window as unknown as { replaced: { play(track: string, danger: number): void } }).replaced.play("march", level);
      }, danger);
    await play(0);
    await expect.poll(() => loudness()).toBeGreaterThan(SILENCE * 10);
    const calm = await app.music();
    await play(1);
    await app.page.waitForTimeout(3000);
    const danger = await app.music();
    expect(danger.loudness).toBeGreaterThan(calm.loudness * 1.4);
    expect(danger.starts).toBe(1);
    expect(app.errors).toEqual([]);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

/** A mono file of 8,000 samples per second. */
function wav(samples: number[]): Buffer {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + samples.length * 2, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // plain samples
  head.writeUInt16LE(1, 22); // one channel
  head.writeUInt32LE(8000, 24);
  head.writeUInt32LE(16_000, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(samples.length * 2, 40);
  return Buffer.concat([head, Buffer.from(Int16Array.from(samples, (value) => Math.round(value * 32_767)).buffer)]);
}
