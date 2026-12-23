import { expect, test } from "vitest";
import type { InputDevice } from "../../src/app/input/device";
import { controlsFor, escapeMayPause, heldOn, isPausePress, sharedInputs } from "../../src/app/input/seatControls";
import { boundSets, bindingsOf, DEFAULT_PROFILES } from "../../src/app/shared/profiles";
import { readSettings } from "../../src/app/shared/settings";
import { GAME_MODES } from "../../src/core/gameModes";
import { Button } from "../../src/core/buttons";

/** Every key in GDD 6.1, all games together, and the keys the app itself uses. */
const TAKEN = [
  "KeyA", "KeyD", "KeyS", "KeyW", "KeyE", "KeyQ", "KeyX", "KeyC", "KeyZ", "KeyP", "Comma", "Space", "Enter",
  "ShiftLeft", "ShiftRight", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape", "F11",
];
const [standard, second] = DEFAULT_PROFILES as [(typeof DEFAULT_PROFILES)[0], (typeof DEFAULT_PROFILES)[0]];

function rig() {
  const down = new Set<string>();
  const keyboard: InputDevice = { kind: "keyboard", isDown: (i) => down.has(i), releaseAll: () => {} };
  const pads = [0, 1].map((pad): InputDevice => ({ kind: "controller", pad, isDown: (i) => down.has(`${pad}:${i}`), releaseAll: () => {} }));
  const devices = [keyboard, ...pads];
  const on = (device: Parameters<typeof controlsFor>[0], profile = standard) => controlsFor(device, bindingsOf(profile, "tetra"), devices);
  return { down, on };
}

test("the ready-made second profile shares no key with any game's defaults", () => {
  for (const mode of GAME_MODES) {
    const keys = Object.values(second.changes[mode]!.keyboard!).flat();
    expect(keys.filter((key) => TAKEN.includes(key))).toEqual([]);
  }
  for (const set of boundSets()) {
    const keys = Object.values(bindingsOf(second, set).keyboard).flat();
    expect(keys.filter((key) => TAKEN.includes(key)), `${set} has every action rebound`).toEqual([]);
  }
});

test("with profiles that don't overlap, two players on one keyboard steer only their own board", () => {
  const { down, on } = rig();
  const [first, other] = [on("keyboard"), on("keyboard", second)];
  expect(sharedInputs(first, other)).toEqual([]);
  down.add("KeyA").add("KeyL").add("Semicolon");
  expect(heldOn(first)).toBe(Button.Left);
  expect(heldOn(other)).toBe(Button.Right | Button.HardDrop);
});

test("each controller steers only its own player's board", () => {
  const { down, on } = rig();
  down.add("1:DpadLeft").add("KeyD");
  expect(heldOn(on("controller1"))).toBe(0);
  expect(heldOn(on("controller2"))).toBe(Button.Left);
});

test("inputs overlap only on the same device", () => {
  const { on } = rig();
  expect(sharedInputs(on("keyboard"), on("keyboard"))).toContain("KeyA");
  expect(sharedInputs(on("controller1"), on("controller1"))).toContain("DpadLeft");
  expect(sharedInputs(on("controller1"), on("controller2"))).toEqual([]);
  expect(sharedInputs(on("keyboard"), on("controller1"))).toEqual([]);
});

test("a pause press belongs to the player who made it", () => {
  const { on } = rig();
  const controls = [on("keyboard"), on("keyboard", second), on("controller1"), on("controller2")];
  const who = (press: Parameters<typeof isPausePress>[1]) => controls.map((c) => isPausePress(c, press));
  expect(who({ device: "keyboard", input: "KeyP" })).toEqual([true, false, false, false]);
  expect(who({ device: "keyboard", input: "Backspace" })).toEqual([false, true, false, false]);
  expect(who({ device: "controller", input: "Start", pad: 1 })).toEqual([false, false, false, true]);
});

test("Escape pauses only when nobody who could have pressed it is barred from pausing", () => {
  const { on } = rig();
  const anyone = () => true;
  const hostOnly = (seat: number) => seat === 0;
  expect(escapeMayPause([on("keyboard"), on("keyboard", second)], anyone)).toBe(true);
  expect(escapeMayPause([on("keyboard"), on("controller1")], hostOnly)).toBe(true);
  expect(escapeMayPause([on("keyboard"), on("keyboard", second)], hostOnly)).toBe(false);
  expect(escapeMayPause([on("controller1"), on("keyboard")], hostOnly)).toBe(false);
  expect(escapeMayPause([on("controller1"), on("controller2")], hostOnly)).toBe(false);
});

test("settings from before profiles existed still load", () => {
  expect(readSettings({ fullscreen: true, soundVolume: 3, localInputs: ["keyboard", "keyboard2"] })).toMatchObject({
    fullscreen: true, lobbySetup: { matchType: "versus" }, profiles: DEFAULT_PROFILES,
    localPlayers: [{ device: "keyboard", profileId: standard.id }, { device: "keyboard", profileId: second.id }],
  });
});

test("settings from when Options had a sound volume still load, without it", () => {
  const settings = readSettings({ fullscreen: true, soundVolume: 3 });
  expect(settings.fullscreen).toBe(true);
  expect(settings).not.toHaveProperty("soundVolume");
});
