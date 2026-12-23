// What happens to match tuning saved before the garbage defaults changed (#24).
import { expect, test } from "vitest";
import { readSettings, type Settings } from "../../src/app/shared/settings";
import { createLobby } from "../../src/core/room/lobby";
import { DEFAULT_TUNING, setLandingLimit, setMatchup, type MatchTuning } from "../../src/core/tuning";
import { FIRST_DEFAULTS } from "../support/firstDefaults";

const saved = (value: unknown) => JSON.parse(JSON.stringify(value));
const oldSettings = (tuning: MatchTuning) => ({ fullscreen: true, lobbySetup: { ...createLobby().setup, tuning } });

test("saved garbage settings that were never changed move to the new defaults", () => {
  const loaded = readSettings(saved(oldSettings(FIRST_DEFAULTS)));
  expect(loaded.lobbySetup.tuning).toEqual(DEFAULT_TUNING);
  expect(loaded.fullscreen).toBe(true);
});

test("saved garbage settings with any change keep every value", () => {
  for (const tuning of [
    { ...FIRST_DEFAULTS, travelFrames: 60 },
    setMatchup(FIRST_DEFAULTS, "tetra", "blob", 80),
    setLandingLimit(FIRST_DEFAULTS, "capsule", 6),
  ]) {
    expect(readSettings(saved(oldSettings(tuning))).lobbySetup.tuning).toEqual(tuning);
  }
});

test("a host who goes back to the old defaults by hand keeps them", () => {
  const now: Settings = readSettings(null);
  const chosen = { ...now, lobbySetup: { ...now.lobbySetup, tuning: FIRST_DEFAULTS } };
  expect(readSettings(saved(chosen)).lobbySetup.tuning).toEqual(FIRST_DEFAULTS);
});
