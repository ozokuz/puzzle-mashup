import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, readSettings } from "../../src/app/shared/settings";

test("the music volume is remembered, off included", () => {
  expect(readSettings({ musicVolume: 0 }).musicVolume).toBe(0);
  expect(readSettings({ musicVolume: 10 }).musicVolume).toBe(10);
});

test("a missing or wrong music volume becomes the default, which can be heard", () => {
  expect(DEFAULT_SETTINGS.musicVolume).toBeGreaterThan(0);
  for (const musicVolume of [undefined, -1, 11, 2.5, "3", null]) {
    expect(readSettings({ musicVolume }).musicVolume).toBe(DEFAULT_SETTINGS.musicVolume);
  }
});
