import { expect, test } from "vitest";
import { DEFAULT_SETTINGS, readSettings } from "../../src/app/shared/settings";

test("Effects is remembered, and belongs to the computer", () => {
  for (const effects of ["full", "reduced"]) expect(readSettings(JSON.parse(JSON.stringify({ effects }))).effects).toBe(effects);
});

test("Full is the default, also for settings from before there were effects or with an unknown value", () => {
  expect(DEFAULT_SETTINGS.effects).toBe("full");
  for (const effects of [undefined, "none", true, null]) expect(readSettings({ effects }).effects).toBe("full");
});
