// What happens to match tuning saved before the garbage defaults changed (#24, #58, #93).
import { expect, test } from "vitest";
import { readSettings, type Settings } from "../../src/app/shared/settings";
import { createLobby } from "../../src/core/room/lobby";
import { DEFAULT_TUNING, setMatchup } from "../../src/core/tuning";
import { forBothPresets, SAVED_FIRST_DEFAULTS, SAVED_FOURTH_DEFAULTS, SAVED_SECOND_DEFAULTS } from "../support/oldDefaults";

const saved = (value: unknown) => JSON.parse(JSON.stringify(value));
/** #67 gave each rule preset its own table and kept the values of #56. */
const SAVED_THIRD = forBothPresets(SAVED_SECOND_DEFAULTS);
/** Settings from back then. The first ones didn't have a version yet. */
const oldSettings = (tuning: unknown, tuningDefaultsVersion?: number) =>
  saved({ fullscreen: true, lobbySetup: { ...createLobby().setup, tuning }, tuningDefaultsVersion });

const OLD = [
  ["the first defaults", SAVED_FIRST_DEFAULTS, undefined],
  ["the first defaults, saved again since", SAVED_FIRST_DEFAULTS, 2],
  ["the defaults of #56", SAVED_SECOND_DEFAULTS, 2],
] as const;
const OLD_PER_PRESET = [
  ["the defaults of #67", SAVED_THIRD, 3],
  ["the defaults of #68", SAVED_FOURTH_DEFAULTS, 4],
  ["the first defaults, picked again after #67", forBothPresets(SAVED_FIRST_DEFAULTS), 3],
] as const;

test.each([...OLD, ...OLD_PER_PRESET])("saved garbage settings that equal %s move to the new defaults", (_name, tuning, version) => {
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

test.each(OLD_PER_PRESET)("%s with any change keep every value of each rule preset", (_name, old, version) => {
  const blob = (rulePreset: "classic" | "modern") => ({ gameMode: "blob", rulePreset }) as const;
  for (const tuning of [
    { ...old, multiplierPercent: 150 },
    { ...old, travelFrames: 60 },
    { ...old, openerPlacements: 0 },
    { ...old, fusionPercent: 150 },
    { ...old, landingLimits: { ...old.landingLimits, capsule: 6 } },
    setMatchup(old, "tetra", blob("classic"), 80),
    setMatchup(old, "tetra", blob("modern"), 80),
    // A host who picked one of today's defaults has made a choice too.
    setMatchup(old, "blob", blob("modern"), DEFAULT_TUNING.matchups.modern.blob.blob),
  ]) {
    const loaded = readSettings(oldSettings(tuning, version));
    expect(loaded.lobbySetup.tuning).toEqual(tuning);
    expect(readSettings(saved(loaded))).toEqual(loaded);
  }
});

test("a host who goes back to old defaults by hand keeps them", () => {
  const now: Settings = readSettings(null);
  for (const tuning of [forBothPresets(SAVED_FIRST_DEFAULTS), forBothPresets(SAVED_SECOND_DEFAULTS), SAVED_FOURTH_DEFAULTS]) {
    expect(readSettings(saved({ ...now, lobbySetup: { ...now.lobbySetup, tuning } })).lobbySetup.tuning).toEqual(tuning);
  }
});
