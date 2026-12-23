// What happens to match tuning saved before the garbage defaults changed (#24, #58).
import { expect, test } from "vitest";
import { readSettings, type Settings } from "../../src/app/shared/settings";
import { createLobby } from "../../src/core/room/lobby";
import { DEFAULT_TUNING } from "../../src/core/tuning";
import { forBothPresets, SAVED_FIRST_DEFAULTS, SAVED_SECOND_DEFAULTS } from "../support/oldDefaults";

const saved = (value: unknown) => JSON.parse(JSON.stringify(value));
/** Settings from back then. The first ones didn't have a version yet. */
const oldSettings = (tuning: unknown, tuningDefaultsVersion?: number) =>
  saved({ fullscreen: true, lobbySetup: { ...createLobby().setup, tuning }, tuningDefaultsVersion });

const OLD = [
  ["the first defaults", SAVED_FIRST_DEFAULTS, undefined],
  ["the first defaults, saved again since", SAVED_FIRST_DEFAULTS, 2],
  ["the defaults of #56", SAVED_SECOND_DEFAULTS, 2],
] as const;

test.each(OLD)("saved garbage settings that equal %s move to the new defaults", (_name, tuning, version) => {
  const loaded = readSettings(oldSettings(tuning, version));
  expect(loaded.lobbySetup.tuning).toEqual(DEFAULT_TUNING);
  expect(loaded.fullscreen).toBe(true);
});

test.each(OLD)("%s with any change keep every value, for both rule presets", (_name, old, version) => {
  const { tetra } = old.matchups;
  for (const tuning of [
    { ...old, travelFrames: 60 },
    { ...old, matchups: { ...old.matchups, tetra: { ...tetra, blob: 80 } } },
    { ...old, matchups: { ...old.matchups, fusion: { fusion: 150 } } },
    { ...old, landingLimits: { ...old.landingLimits, capsule: 6 } },
  ]) {
    const loaded = readSettings(oldSettings(tuning, version));
    expect(loaded.lobbySetup.tuning).toEqual(forBothPresets(tuning));
    // And they stay after being saved again.
    expect(readSettings(saved(loaded))).toEqual(loaded);
  }
});

test("a host who goes back to old defaults by hand keeps them", () => {
  const now: Settings = readSettings(null);
  for (const old of [SAVED_FIRST_DEFAULTS, SAVED_SECOND_DEFAULTS]) {
    const tuning = forBothPresets(old);
    expect(readSettings(saved({ ...now, lobbySetup: { ...now.lobbySetup, tuning } })).lobbySetup.tuning).toEqual(tuning);
  }
});
