import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, readSettings } from "../../src/app/shared/settings";
import { pickTrack } from "../../src/app/shared/songLists";

test("the song list is remembered", () => {
  for (const songList of ["calm", "battle", "random"]) expect(readSettings({ songList }).songList).toBe(songList);
});

test("a missing or wrong song list becomes random", () => {
  expect(DEFAULT_SETTINGS.songList).toBe("random");
  for (const songList of [undefined, null, "", "Calm", "toString", 1, ["calm"], {}]) {
    expect(readSettings({ songList }).songList).toBe("random");
  }
});

/** Every track a list can give, in order, from evenly spread chances up to just below 1. */
const tracksFrom = (list: "calm" | "battle" | "random") =>
  [...new Set(Array.from({ length: 1000 }, (_, i) => pickTrack(list, () => i / 1000)))];

test("calm and battle give four tracks each and share none, and random gives all eight", () => {
  expect(tracksFrom("calm")).toEqual(["march", "bounce", "sneak", "sprint"]);
  expect(tracksFrom("battle")).toEqual(["clash", "surge", "chase", "storm"]);
  expect(tracksFrom("random")).toEqual([...tracksFrom("calm"), ...tracksFrom("battle")]);
});

test("every track of a list is equally likely", () => {
  const picks = Array.from({ length: 800 }, (_, i) => pickTrack("random", () => i / 800));
  for (const track of tracksFrom("random")) expect(picks.filter((pick) => pick === track)).toHaveLength(100);
});
