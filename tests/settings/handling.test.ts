import { expect, test } from "vitest";
import { readProfileFile, writeProfileFile } from "../../src/app/shared/profileFile";
import { createProfile, DEFAULT_PROFILES, handlingOf, renameProfile, withHandling, type Profile } from "../../src/app/shared/profiles";
import { DEFAULT_SETTINGS, readSettings } from "../../src/app/shared/settings";
import { DEFAULT_HANDLING, type Handling } from "../../src/core/handling";

const restarted = (profiles: unknown) => readSettings(JSON.parse(JSON.stringify({ profiles }))).profiles.map(handlingOf);
const file = (profile: unknown) => readProfileFile(new TextEncoder().encode(JSON.stringify({ format: "puzzle-mashup-profile", version: 1, profile })));
/** What another computer has after importing this profile. */
function moved(profile: Profile): Handling {
  const result = readProfileFile(new TextEncoder().encode(writeProfileFile(profile)));
  if (!result.ok) throw new Error(result.problem);
  const { name, changes, colorBlindLook, handling } = result.profile;
  return handlingOf(createProfile(DEFAULT_PROFILES, name, changes, colorBlindLook, handling).at(-1)!);
}

const OWN: Handling = { arr: 0, das: 87, dcd: 15, sdf: "instant", guardHardDrop: false, cancelDas: true, preferSoftDrop: false };
const ada = createProfile([], "Ada")[0]!;

test("every profile starts with the default handling, also one saved before there was any", () => {
  expect([...DEFAULT_SETTINGS.profiles, ada].map(handlingOf)).toEqual(Array(3).fill(DEFAULT_HANDLING));
  expect(restarted([{ id: "p1", name: "Old", changes: {} }])).toEqual([DEFAULT_HANDLING]);
});

test("each profile keeps its own, through a restart, a new name and a file", () => {
  const own = withHandling(ada, OWN);
  expect(restarted([own, { ...ada, id: "p9" }])).toEqual([OWN, DEFAULT_HANDLING]);
  expect(renameProfile([own], own.id, "Eve").map(handlingOf)).toEqual([OWN]);
  expect(moved(own)).toEqual(OWN);
  expect(moved(ada)).toEqual(DEFAULT_HANDLING);
  expect(handlingOf(withHandling(own, { das: 90 }))).toEqual({ ...OWN, das: 90 });
  expect(withHandling(own, DEFAULT_HANDLING), "nothing is left of it").toEqual(ada);
});

test("a wrong value becomes its default, and the others stay", () => {
  for (const wrong of [{ arr: 51 }, { arr: 1.5 }, { das: 0 }, { das: "87" }, { dcd: -1 }, { sdf: 4 }, { sdf: "fast" }, { sdf: null }, { cancelDas: 1 }, { guardHardDrop: "no" }]) {
    const [key] = Object.keys(wrong) as [keyof Handling];
    const profile = { ...ada, handling: { ...OWN, ...wrong, more: 1 } };
    const expected = { ...OWN, [key]: DEFAULT_HANDLING[key] };
    expect(restarted([profile]), JSON.stringify(wrong)).toEqual([expected]);
    const read = file(profile);
    expect(read.ok && handlingOf(read.profile)).toEqual(expected);
  }
  for (const handling of [null, 5, "x", []]) expect(restarted([{ ...ada, handling }])).toEqual([DEFAULT_HANDLING]);
});

test("a file whose handling has the wrong shape is refused", () => {
  for (const handling of [null, 5, "x", []]) expect(file({ name: "Ada", changes: {}, handling })).toEqual({ ok: false, problem: "damaged" });
});
