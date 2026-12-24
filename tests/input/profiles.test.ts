import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { DEFAULT_BINDINGS, type BindingSet } from "../../src/app/input/bindings";
import { SettingsStore } from "../../src/app/main/settingsStore";
import {
  addInput, bindingsOf, boundSets, createProfile, DEFAULT_PROFILES, deleteProfile, MAX_INPUTS, removeInput, renameProfile,
  restoreDefaults, type Profile,
} from "../../src/app/shared/profiles";
import { readSettings } from "../../src/app/shared/settings";

const fresh = (): Profile => createProfile(DEFAULT_PROFILES, "Ada").at(-1)!;

test("a new profile has the GDD's default bindings in every game", () => {
  for (const set of boundSets()) expect(bindingsOf(fresh(), set)).toEqual(DEFAULT_BINDINGS[set]);
  expect(boundSets()).toContain("tetra");
});

test("rebinding changes one game, device and action of one profile, and can be undone", () => {
  const before = fresh();
  const after = addInput(removeInput(before, "tetra", "keyboard", "Hold", "KeyC"), "tetra", "keyboard", "Hold", "KeyG");
  expect(bindingsOf(after, "tetra").keyboard.Hold).toEqual(["ShiftRight", "KeyG"]);
  expect(bindingsOf(after, "tetra").keyboard.Left).toEqual(["KeyA", "ArrowLeft"]);
  expect(bindingsOf(after, "tetra").controller).toEqual(DEFAULT_BINDINGS.tetra!.controller);
  expect(bindingsOf(before, "tetra")).toEqual(DEFAULT_BINDINGS.tetra);

  const padToo = addInput(after, "tetra", "controller", "Hold", "LT");
  const restored = restoreDefaults(padToo, "tetra", "keyboard");
  expect(bindingsOf(restored, "tetra").keyboard).toEqual(DEFAULT_BINDINGS.tetra!.keyboard);
  expect(bindingsOf(restored, "tetra").controller.Hold).toEqual(["X", "LB", "LT"]);
});

test("an action takes up to 8 different inputs, and may have none", () => {
  let profile = fresh();
  for (let i = 1; i <= 12; i++) profile = addInput(profile, "tetra", "keyboard", "Hold", `F${i}`);
  expect(MAX_INPUTS).toBe(8);
  expect(bindingsOf(profile, "tetra").keyboard.Hold).toEqual(["KeyC", "ShiftRight", "F1", "F2", "F3", "F4", "F5", "F6"]);
  const once = addInput(fresh(), "tetra", "keyboard", "Hold", "KeyC");
  expect(bindingsOf(once, "tetra").keyboard.Hold).toEqual(["KeyC", "ShiftRight"]);
  const none = removeInput(fresh(), "tetra", "keyboard", "Rotate180", "KeyX");
  expect(bindingsOf(none, "tetra").keyboard.Rotate180).toEqual([]);
});

test("pausing always keeps one input, and Escape and F11 stay the app's own", () => {
  expect(bindingsOf(removeInput(fresh(), "tetra", "controller", "Pause", "Start"), "tetra").controller.Pause).toEqual(["Start"]);
  for (const key of ["Escape", "F11"]) {
    expect(bindingsOf(addInput(fresh(), "tetra", "keyboard", "Hold", key), "tetra").keyboard.Hold).not.toContain(key);
  }
});

test("profiles are created, renamed and deleted, with names that differ, and one always remains", () => {
  let profiles = createProfile(createProfile(DEFAULT_PROFILES, "  Ada "), "Ada");
  expect(profiles.slice(-2).map((p) => p.name)).toEqual(["Ada", "Ada 2"]);
  expect(new Set(profiles.map((p) => p.id)).size).toBe(profiles.length);
  const id = profiles.at(-1)!.id;
  expect(renameProfile(profiles, id, "Grace").at(-1)!.name).toBe("Grace");
  expect(renameProfile(profiles, id, "Ada 2")).toEqual(profiles);
  expect(renameProfile(profiles, id, "   ")).toEqual(profiles);
  expect(createProfile(createProfile([], "Abcdefghijklmnop"), "Abcdefghijklmnop")[1]!.name).toBe("Abcdefghijklmn 2");
  for (const { id } of profiles) profiles = deleteProfile(profiles, id);
  expect(profiles).toHaveLength(1);
});

test("a new profile never becomes the ready-made one, even with its keys and after that one is gone", () => {
  const left = deleteProfile(DEFAULT_PROFILES, DEFAULT_PROFILES[1]!.id);
  const profiles = createProfile(left, "Ada", { tetra: { keyboard: { Left: ["KeyJ"] } } });
  expect(readSettings({ profiles }).profiles).toEqual(profiles);
});

test("profiles and who uses them survive a restart", () => {
  const folder = mkdtempSync(join(tmpdir(), "puzzle-mashup-profiles-"));
  try {
    const file = join(folder, "settings.json");
    const profiles = [...DEFAULT_PROFILES, addInput(fresh(), "tetra", "keyboard", "Hold", "KeyG")];
    const localPlayers = [{ device: "keyboard", profileId: profiles.at(-1)!.id }, { device: "controller2", profileId: profiles[0]!.id }];
    new SettingsStore(file).update({ profiles, localPlayers });
    expect(new SettingsStore(file).get()).toMatchObject({ profiles, localPlayers });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("damaged saved profiles fall back without losing the good ones", () => {
  const good = { id: "x", name: "Good", changes: { tetra: { keyboard: { Hold: ["KeyG", 5, "KeyG"], Fly: ["KeyA"] }, controller: { Hold: ["Nope"] } }, chess: {} } };
  const settings = readSettings({
    profiles: [null, { name: "No id" }, good, good],
    localPlayers: [{ device: "keyboard", profileId: "gone" }, { device: "toaster", profileId: "x" }],
  });
  expect(settings.profiles).toHaveLength(1);
  expect(bindingsOf(settings.profiles[0]!, "tetra").keyboard.Hold).toEqual(["KeyG"]);
  expect(bindingsOf(settings.profiles[0]!, "tetra").controller.Hold).toEqual([]);
  expect(settings.localPlayers).toEqual([{ device: "keyboard", profileId: "x" }, { device: "keyboard", profileId: "x" }]);
  expect(readSettings({ profiles: [] }).profiles).toEqual(DEFAULT_PROFILES);
});

test("changes saved for a game that isn't built yet are kept", () => {
  const changes = { fusion: { keyboard: { ChangeShifter: ["KeyG"] } } };
  expect(readSettings({ profiles: [{ id: "x", name: "X", changes }] }).profiles[0]!.changes).toEqual(changes);
});

test("a profile saved before Fusion had a 180° turn gets its defaults and keeps its own changes", () => {
  const changes = { fusion: { keyboard: { Hold: ["KeyG"] }, controller: { Hold: ["RT"] } } };
  const profile = readSettings({ profiles: [{ id: "x", name: "X", changes }] }).profiles[0]!;
  expect(bindingsOf(profile, "fusion").keyboard).toMatchObject({ Rotate180: ["KeyQ"], Hold: ["KeyG"] });
  expect(bindingsOf(profile, "fusion").controller).toMatchObject({ Rotate180: ["LT"], Hold: ["RT"] });
  const rebound = addInput(removeInput(profile, "fusion", "keyboard", "Rotate180", "KeyQ"), "fusion", "keyboard", "Rotate180", "KeyW");
  expect(bindingsOf(readSettings({ profiles: [rebound] }).profiles[0]!, "fusion").keyboard.Rotate180).toEqual(["KeyW"]);
});

const keysOf = (profile: Profile, sets: readonly BindingSet[]) => sets.flatMap((set) => Object.values(bindingsOf(profile, set).keyboard).flat());

test("the targeting keys of \"Shared keyboard\" clash with neither its own keys nor any default", () => {
  const [standard, shared] = DEFAULT_PROFILES as [Profile, Profile];
  const games = boundSets().filter((set) => set !== "targeting");
  // There is one mouse, which belongs to one player.
  const targeting = keysOf(shared, ["targeting"]).filter((key) => !key.startsWith("Mouse"));
  expect(targeting).toHaveLength(8);
  expect(new Set(targeting).size).toBe(8);
  for (const key of targeting) {
    expect(keysOf(shared, games), key).not.toContain(key);
    expect(keysOf(standard, boundSets()), key).not.toContain(key);
  }
});

test("a \"Shared keyboard\" saved before there was targeting gets its targeting keys, but nobody else does", () => {
  const old = (profile: Profile) => ({ ...profile, changes: Object.fromEntries(Object.entries(profile.changes).filter(([set]) => set !== "targeting")) });
  expect(readSettings({ profiles: DEFAULT_PROFILES.map(old) }).profiles).toEqual(DEFAULT_PROFILES);
  // Defaults restored on purpose stay, and so does another profile that took its place.
  const restored = restoreDefaults(DEFAULT_PROFILES[1]!, "targeting", "keyboard");
  expect(readSettings({ profiles: [restored] }).profiles).toEqual([restored]);
  const own = { id: "p2", name: "Ada", changes: {} };
  expect(readSettings({ profiles: [own] }).profiles).toEqual([own]);
});
