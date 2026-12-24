import { expect, test } from "vitest";
import { renderTrack } from "../../src/app/assets/synthMusic";
import { GAME_MODES } from "../../src/core/gameModes";

const RATE = 16_000;
const tracks = GAME_MODES.map((gameMode) => ({ gameMode, ...renderTrack(gameMode, RATE) }));

const rms = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
/** Loudness of each stretch of a tenth of a second. */
const loudness = (samples: Float32Array) =>
  Array.from({ length: Math.floor(samples.length / (RATE / 10)) }, (_, i) => rms(samples.subarray((i * RATE) / 10, ((i + 1) * RATE) / 10)));

test.each(tracks)("$gameMode loops without a gap or a click", ({ calm, danger }) => {
  expect(danger.length).toBe(calm.length);
  expect(calm.length / RATE).toBeGreaterThan(15);
  // The melody and chords go on over the seam, so that no stretch is silent, the seam's included.
  const seam = new Float32Array(RATE / 5);
  seam.set(calm.subarray(calm.length - RATE / 10));
  seam.set(calm.subarray(0, RATE / 10), RATE / 10);
  const average = rms(calm);
  expect(rms(seam)).toBeGreaterThan(average / 5);
  expect(Math.min(...loudness(calm))).toBeGreaterThan(average / 20);
  // A click is a jump that the music itself doesn't make.
  for (const samples of [calm, danger]) {
    let largest = 0;
    for (let i = 1; i < samples.length; i++) largest = Math.max(largest, Math.abs(samples[i]! - samples[i - 1]!));
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThanOrEqual(largest);
    expect(Math.abs(samples[0]! - samples.at(-1)!)).toBeLessThan(0.1);
  }
});

test.each(tracks)("$gameMode gets clearly louder in danger, and never distorts", ({ calm, danger }) => {
  const both = calm.map((value, i) => value + danger[i]!);
  expect(rms(both)).toBeGreaterThan(rms(calm) * 1.2);
  expect(both.every((value) => Math.abs(value) <= 1)).toBe(true);
});

test("the four tracks are different pieces of music, equally loud", () => {
  for (const [i, a] of tracks.entries()) {
    for (const b of tracks.slice(i + 1)) {
      const length = Math.min(a.calm.length, b.calm.length);
      const [x, y] = [a.calm.subarray(0, length), b.calm.subarray(0, length)];
      const likeness = x.reduce((sum, value, at) => sum + value * y[at]!, 0) / length / (rms(x) * rms(y));
      expect(Math.abs(likeness)).toBeLessThan(0.3);
      expect(rms(a.calm) / rms(b.calm)).toBeGreaterThan(0.75);
      expect(rms(a.calm) / rms(b.calm)).toBeLessThan(1.34);
    }
  }
});

test("a track is the same every time", () => {
  expect(renderTrack("tetra", RATE).calm).toEqual(tracks[0]!.calm);
});
