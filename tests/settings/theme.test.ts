import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, readSettings } from "../../src/app/shared/settings";

test("the theme is remembered, and belongs to the computer", () => {
  for (const theme of ["ocean", "violet", "graphite", "pine", "plum"]) expect(readSettings(JSON.parse(JSON.stringify({ theme }))).theme).toBe(theme);
});

test("Darker ocean is the default, also for settings from before there were themes or with an unknown one", () => {
  expect(DEFAULT_SETTINGS.theme).toBe("ocean");
  for (const theme of [undefined, "sunset", 2, null, "toString"]) expect(readSettings({ theme }).theme).toBe("ocean");
});
