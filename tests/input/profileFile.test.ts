import { expect, test } from "vitest";
import { BINDING_SETS, DEFAULT_BINDINGS } from "../../src/app/input/bindings";
import { MAX_PROFILE_FILE_BYTES, readProfileFile, writeProfileFile } from "../../src/app/shared/profileFile";
import { actionsOf, addInput, bindingsOf, boundSets, createProfile, DEFAULT_PROFILES, removeInput, type Profile } from "../../src/app/shared/profiles";

const bytes = (text: string) => new TextEncoder().encode(text);
const read = (content: unknown) => readProfileFile(bytes(JSON.stringify(content)));
const file = (changes: unknown, name: unknown = "Ada") => ({ format: "puzzle-mashup-profile", version: 1, profile: { name, changes } });

/** What a computer has after importing this file. */
function imported(content: Uint8Array, into: readonly Profile[] = DEFAULT_PROFILES): Profile[] {
  const result = readProfileFile(content);
  if (!result.ok) throw new Error(result.problem);
  return createProfile(into, result.profile.name, result.profile.changes);
}

test("a profile rebound in every binding set arrives with the same name and bindings", () => {
  let profile = createProfile([], "Zoë ♥")[0]!;
  for (const set of boundSets()) {
    for (const [device, input] of [["keyboard", "F9"], ["controller", "LeftStick"]] as const) {
      for (const action of actionsOf(set, device)) profile = addInput(profile, set, device, action, input);
    }
  }
  profile = removeInput(profile, "tetra", "keyboard", "Hold", "KeyC");
  const arrived = imported(bytes(writeProfileFile(profile))).at(-1)!;
  expect(arrived.name).toBe("Zoë ♥");
  expect(boundSets()).toEqual(BINDING_SETS);
  for (const set of BINDING_SETS) {
    expect(bindingsOf(arrived, set)).toEqual(bindingsOf(profile, set));
    for (const action of actionsOf(set, "keyboard")) expect(bindingsOf(arrived, set).keyboard[action]).toContain("F9");
  }
  expect(bindingsOf(arrived, "tetra").keyboard.Hold).toEqual(["ShiftRight", "F9"]);
});

test("rebound targeting keys and mouse buttons arrive, and the mouse works nowhere else", () => {
  let profile = createProfile([], "Ada")[0]!;
  profile = addInput(profile, "targeting", "keyboard", "PickAtPointer", "MouseRight");
  profile = addInput(profile, "targeting", "keyboard", "TargetPayback", "KeyT");
  const targeting = bindingsOf(imported(bytes(writeProfileFile(profile))).at(-1)!, "targeting");
  expect(targeting.keyboard.PickAtPointer).toEqual(["MouseLeft", "MouseRight"]);
  expect(targeting.keyboard.TargetPayback).toEqual(["Digit4", "KeyT"]);
  const foreign = imported(bytes(JSON.stringify(file({ tetra: { keyboard: { Hold: ["MouseLeft", "KeyG"], Pause: ["MouseLeft"] } } })))).at(-1)!;
  expect(bindingsOf(foreign, "tetra").keyboard.Hold).toEqual(["KeyG"]);
  expect(bindingsOf(foreign, "tetra").keyboard.Pause).toEqual(DEFAULT_BINDINGS.tetra!.keyboard.Pause);
});

test("the file has a version and holds nothing but the profile", () => {
  const profile = addInput(createProfile(DEFAULT_PROFILES, "Ada").at(-1)!, "blob", "controller", "HardDrop", "LT");
  expect(JSON.parse(writeProfileFile(profile))).toEqual({
    format: "puzzle-mashup-profile",
    version: 1,
    profile: { name: "Ada", changes: { blob: { controller: { HardDrop: ["RB", "LT"] } } } },
  });
});

test("the largest possible profile fits in a file", () => {
  const inputs = Array.from({ length: 8 }, (_, i) => `${i}`.padEnd(32, "x"));
  const changes = Object.fromEntries(BINDING_SETS.map((set) => [set, {
    keyboard: Object.fromEntries(actionsOf(set, "keyboard").map((action) => [action, inputs])),
    controller: Object.fromEntries(actionsOf(set, "controller").map((action) => [action, ["A", "B", "X", "Y", "LB", "RB", "LT", "RT"]])),
  }]));
  const full = createProfile([], "Full", changes)[0]!;
  expect(imported(bytes(writeProfileFile(full)), []).at(-1)).toEqual(full);
});

test("an import adds a profile with a free name and leaves the others alone", () => {
  const before = createProfile(DEFAULT_PROFILES, "Ada");
  const after = imported(bytes(writeProfileFile(before.at(-1)!)), before);
  expect(after.slice(0, -1)).toEqual(before);
  expect(after.at(-1)!.name).toBe("Ada 2");
  expect(new Set(after.map(({ id }) => id)).size).toBe(after.length);
});

test("damaged, foreign, newer and oversized files are refused, each for its own reason", () => {
  const whole = writeProfileFile(DEFAULT_PROFILES[1]!);
  const refused = (problem: string) => ({ ok: false, problem });
  expect(readProfileFile(bytes(""))).toEqual(refused("damaged"));
  expect(readProfileFile(bytes(whole.slice(0, whole.length / 2)))).toEqual(refused("damaged"));
  expect(readProfileFile(new Uint8Array([0x7b, 0xff, 0xfe]))).toEqual(refused("damaged"));
  for (const other of [null, 5, [], {}, { name: "Ada", changes: {} }, { ...file({}), format: "other" }]) expect(read(other)).toEqual(refused("notAProfile"));
  expect(read({ format: "puzzle-mashup-profile", version: 2, somethingNew: true })).toEqual(refused("newer"));
  for (const version of [undefined, "1", 0, 1.5]) expect(read({ ...file({}), version })).toEqual(refused("damaged"));
  for (const name of [undefined, 5, "", "   "]) expect(read({ ...file({}), profile: { name, changes: {} } })).toEqual(refused("damaged"));
  for (const changes of [undefined, null, [], "x", { tetra: 5 }, { tetra: { keyboard: [] } }, { tetra: { keyboard: { Hold: "KeyG" } } }]) {
    expect(read(file(changes))).toEqual(refused("damaged"));
  }
  const padded = (length: number) => bytes(whole.padEnd(length, " "));
  expect(readProfileFile(padded(MAX_PROFILE_FILE_BYTES)).ok).toBe(true);
  expect(readProfileFile(padded(MAX_PROFILE_FILE_BYTES + 1))).toEqual(refused("tooLarge"));
});

test("a file saved again by an editor that marks UTF-8 still loads", () => {
  expect(readProfileFile(bytes(`\uFEFF${JSON.stringify(file({}))}`)).ok).toBe(true);
});

test("only inputs that can be bound are taken over, at most 8 per action, and pausing keeps one", () => {
  const profile = imported(bytes(JSON.stringify(file({
    tetra: {
      keyboard: {
        Hold: ["Escape", "F11", "ControlLeft", "MetaLeft", "AltLeft", "", "<b>", 5, null, "KeyG", "KeyG", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"],
        Pause: ["Escape"],
        Fly: ["KeyF"],
      },
      controller: { Hold: ["KeyG", "LT"], Pause: [] },
      wheel: { Hold: ["A"] },
    },
    chess: { keyboard: { Hold: ["KeyG"] } },
  })))).at(-1)!;
  const { keyboard, controller } = bindingsOf(profile, "tetra");
  expect(keyboard.Hold).toEqual(["KeyG", "F1", "F2", "F3", "F4", "F5", "F6", "F7"]);
  expect(controller.Hold).toEqual(["LT"]);
  expect([keyboard.Pause, controller.Pause]).toEqual([DEFAULT_BINDINGS.tetra!.keyboard.Pause, DEFAULT_BINDINGS.tetra!.controller.Pause]);
  expect(JSON.stringify(profile)).not.toMatch(/Fly|wheel|chess/);
});
