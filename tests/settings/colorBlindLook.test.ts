import { expect, test } from "vitest";
import { readProfileFile, writeProfileFile } from "../../src/app/shared/profileFile";
import { createProfile, DEFAULT_PROFILES, renameProfile, usesColorBlindLook, withColorBlindLook, type Profile } from "../../src/app/shared/profiles";
import { DEFAULT_SETTINGS, readSettings } from "../../src/app/shared/settings";

const restarted = (profiles: unknown) => readSettings(JSON.parse(JSON.stringify({ profiles }))).profiles;
/** What another computer has after importing this profile. */
function moved(profile: Profile): Profile {
  const result = readProfileFile(new TextEncoder().encode(writeProfileFile(profile)));
  if (!result.ok) throw new Error(result.problem);
  const { name, changes, colorBlindLook } = result.profile;
  return createProfile(DEFAULT_PROFILES, name, changes, colorBlindLook).at(-1)!;
}

test("the color-blind look is off by default, and in profiles saved before there was one", () => {
  expect(DEFAULT_SETTINGS.profiles.map(usesColorBlindLook)).toEqual([false, false]);
  expect(usesColorBlindLook(createProfile([], "Ada")[0]!)).toBe(false);
  expect(restarted([{ id: "p1", name: "Old", changes: {} }]).map(usesColorBlindLook)).toEqual([false]);
});

test("the look is saved with its profile, on and off, and stays through a new name", () => {
  const on = withColorBlindLook(DEFAULT_PROFILES[0]!, true);
  expect(restarted([on, DEFAULT_PROFILES[1]]).map(usesColorBlindLook)).toEqual([true, false]);
  expect(renameProfile([on], on.id, "Ada").map(usesColorBlindLook)).toEqual([true]);
  expect(restarted([withColorBlindLook(on, false)]).map(usesColorBlindLook)).toEqual([false]);
});

test("anything but a clear yes reads as off", () => {
  for (const colorBlindLook of ["true", 1, null, {}]) expect(restarted([{ id: "p1", name: "Ada", changes: {}, colorBlindLook }]).map(usesColorBlindLook)).toEqual([false]);
});

test("the look goes to another computer with an exported profile", () => {
  const ada = createProfile([], "Ada")[0]!;
  expect(usesColorBlindLook(moved(withColorBlindLook(ada, true)))).toBe(true);
  expect(usesColorBlindLook(moved(ada))).toBe(false);
});
