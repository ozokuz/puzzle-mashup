import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, readSettings } from "../../src/app/shared/settings";

test("a room can't be found unless the host has chosen that, and the choice is remembered", () => {
  expect(DEFAULT_SETTINGS.findableOnLan).toBe(false);
  expect(readSettings({}).findableOnLan).toBe(false);
  expect(readSettings({ findableOnLan: "yes" }).findableOnLan).toBe(false);
  expect(readSettings(JSON.parse(JSON.stringify({ ...DEFAULT_SETTINGS, findableOnLan: true }))).findableOnLan).toBe(true);
});
