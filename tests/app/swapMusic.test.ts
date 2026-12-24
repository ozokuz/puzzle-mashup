// Music and sounds in Swap at one computer: GDD 4.2 and 8.
import { resolve } from "node:path";
import { build } from "esbuild";
import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { TRACK_SECONDS } from "../support/music";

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

const { tetra, blob, panel } = TRACK_SECONDS;
/** Waits for player 1's swap to this turn, from 1. */
const turn = (count: number) =>
  expect.poll(async () => (await app.matchEvents()).filter((event) => event.type === "swapped" && event.seat === 0).length, { timeout: 40_000, interval: 50 }).toBe(count);

test("two people's round has every track ready, follows player 1's game back and forth, and warns of each swap", { timeout: 150_000 }, async () => {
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

  // The other tracks are there well before the first swap needs one.
  await expect.poll(async () => (await app.musicMade()).toSorted((a, b) => a - b).map(Math.round), { timeout: 9000 }).toEqual([panel, panel, tetra, tetra, blob, blob].map(Math.round));
  expect((await app.matchEvents()).filter(({ type }) => type === "swapped")).toEqual([]);

  await turn(1);
  await expect.poll(async () => (await app.musicLoops()).length).toBe(4);
  // Three ticks, each half a step higher, and one swap for both.
  const swapSounds = [880, 932, 988, 294];
  expect((await app.soundPitches()).map(Math.round).filter((pitch) => swapSounds.includes(pitch))).toEqual(swapSounds);

  await turn(2);
  await expect.poll(async () => (await app.musicLoops()).length).toBe(6);
  const loops = await app.musicLoops();
  expect(loops.map(({ seconds }) => Math.round(seconds))).toEqual([tetra, tetra, blob, blob, tetra, tetra].map(Math.round));
  // The first track goes on where it was when the second one came.
  const heard = loops[2]!.when - loops[0]!.when;
  // How long depends on how soon the first track was made. It must be far from the beginning.
  expect(heard).toBeGreaterThan(1);
  for (const { offset } of loops.slice(4)) expect(Math.abs(offset - heard)).toBeLessThan(0.2);
  expect(app.errors).toEqual([]);
});

test("a change of track crosses over without a gap, back and forth, and a round that ends starts all over", async () => {
  // Each track is one plain tone here, so that both can be told apart while they sound together.
  const { outputFiles } = await build({
    stdin: {
      contents: `
        import { MusicPlayer } from "./src/app/sound/musicPlayer";
        const tone = (pitch) => async (context) => {
          const calm = context.createBuffer(1, 10 * context.sampleRate, context.sampleRate);
          calm.copyToChannel(Float32Array.from({ length: calm.length }, (_, i) => 0.4 * Math.sin((2 * Math.PI * pitch * i) / context.sampleRate)), 0);
          return { calm, danger: context.createBuffer(1, calm.length, context.sampleRate) };
        };
        window.tones = new MusicPlayer({ tetra: tone(500), blob: tone(2000) }, 10);
      `,
      resolveDir: resolve(import.meta.dirname, "../.."),
    },
    bundle: true, write: false, format: "iife",
  });
  await app.page.evaluate(outputFiles[0]!.text);
  await app.page.evaluate(() => (window as unknown as { tones: { prepare(tracks: string[]): void } }).tones.prepare(["tetra", "blob"]));
  await expect.poll(async () => (await app.musicMade()).length).toBe(4);

  /** Changes to a track and listens for two seconds: how strong each tone is, by its amplitude, some 50 times a second. */
  const change = (track: string) =>
    app.page.evaluate(async (name) => {
      type Scope = { tones: { play(mood: object): void }; heardMusic: { context: AudioContext; analysers: Map<BaseAudioContext, AnalyserNode> } };
      const { tones, heardMusic } = window as unknown as Scope;
      tones.play({ track: name, danger: 0 });
      const moments: { tetra: number; blob: number }[] = [];
      const end = performance.now() + 2000;
      while (performance.now() < end) {
        await new Promise((done) => setTimeout(done, 20));
        const { context, analysers } = heardMusic;
        if (!context) continue;
        const all = new Float32Array(32_768);
        analysers.get(context)!.getFloatTimeDomainData(all);
        // The newest 40 ms.
        const newest = all.subarray(all.length - Math.round(context.sampleRate / 25));
        const strength = (pitch: number) => {
          let [re, im] = [0, 0];
          newest.forEach((value, i) => {
            const angle = (2 * Math.PI * pitch * i) / context.sampleRate;
            re += value * Math.cos(angle);
            im += value * Math.sin(angle);
          });
          return (2 * Math.hypot(re, im)) / newest.length;
        };
        moments.push({ tetra: strength(500), blob: strength(2000) });
      }
      return moments;
    }, track);

  const start = (await change("tetra")).at(-1)!;
  // A tone of 0.4 at the loudest volume, 0.7.
  expect(start.tetra).toBeCloseTo(0.28, 1);
  expect(start.blob).toBeLessThan(0.01);
  for (const [from, to] of [["tetra", "blob"], ["blob", "tetra"], ["tetra", "blob"]] as const) {
    const moments = await change(to);
    expect(moments.at(-1)![to]).toBeCloseTo(0.28, 1);
    expect(moments.at(-1)![from]).toBeLessThan(0.01);
    expect(moments.some((now) => now[from] > 0.05 && now[to] > 0.05), "both at once").toBe(true);
    expect(Math.min(...moments.map((now) => now[from] + now[to])), "never silent").toBeGreaterThan(0.14);
  }
  const loops = await app.musicLoops();
  const starts = [0, 2, 4, 6].map((i) => loops[i]!);
  // Each goes on where it was left, however often.
  expect(Math.abs(starts[2]!.offset - (starts[1]!.when - starts[0]!.when))).toBeLessThan(0.2);
  expect(Math.abs(starts[3]!.offset - (starts[2]!.when - starts[1]!.when))).toBeLessThan(0.2);

  await app.page.evaluate(() => (window as unknown as { tones: { stop(): void } }).tones.stop());
  await change("tetra");
  expect((await app.musicLoops()).at(-1)!.offset).toBe(0);
  expect(app.errors).toEqual([]);
});
