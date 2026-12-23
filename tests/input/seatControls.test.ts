import { expect, test } from "vitest";
import type { InputDevice } from "../../src/app/input/device";
import { controlsFor, heldOn, isPausePress, SECOND_KEYBOARD } from "../../src/app/input/seatControls";
import { chooseInput, readLocalInputs } from "../../src/app/shared/inputChoices";
import { readSettings } from "../../src/app/shared/settings";
import { Button } from "../../src/core/buttons";

/** Every key in GDD 6.1, all games together, and the keys the app itself uses. */
const TAKEN = [
  "KeyA", "KeyD", "KeyS", "KeyW", "KeyE", "KeyQ", "KeyX", "KeyC", "KeyZ", "KeyP", "Comma", "Space", "Enter",
  "ShiftLeft", "ShiftRight", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape", "F11",
];

function rig() {
  const down = new Set<string>();
  const keyboard: InputDevice = { kind: "keyboard", isDown: (i) => down.has(i), releaseAll: () => {} };
  const pads = [0, 1].map((pad): InputDevice => ({ kind: "controller", pad, isDown: (i) => down.has(`${pad}:${i}`), releaseAll: () => {} }));
  return { down, devices: [keyboard, ...pads] };
}

test("the second keyboard set shares no key with any game's defaults", () => {
  const second = Object.values(SECOND_KEYBOARD).flat();
  expect(second.filter((key) => TAKEN.includes(key))).toEqual([]);
});

test("two players on one keyboard steer only their own board", () => {
  const { down, devices } = rig();
  const [first, second] = [controlsFor("keyboard", "tetra", devices), controlsFor("keyboard2", "tetra", devices)];
  down.add("KeyA").add("KeyL").add("Semicolon");
  expect(heldOn(first)).toBe(Button.Left);
  expect(heldOn(second) & (Button.Left | Button.Right | Button.HardDrop)).toBe(Button.Right | Button.HardDrop);
});

test("each controller steers only its own player's board", () => {
  const { down, devices } = rig();
  down.add("1:DpadLeft").add("KeyD");
  expect(heldOn(controlsFor("controller1", "tetra", devices))).toBe(0);
  expect(heldOn(controlsFor("controller2", "tetra", devices))).toBe(Button.Left);
});

test("a pause press belongs to the player who made it", () => {
  const { devices } = rig();
  const controls = (["keyboard", "keyboard2", "controller1", "controller2"] as const).map((c) => controlsFor(c, "tetra", devices));
  const who = (press: Parameters<typeof isPausePress>[1]) => controls.map((c) => isPausePress(c, press));
  expect(who({ device: "keyboard", input: "KeyP" })).toEqual([true, false, false, false]);
  expect(who({ device: "keyboard", input: "Backspace" })).toEqual([false, true, false, false]);
  expect(who({ device: "controller", input: "Start", pad: 1 })).toEqual([false, false, false, true]);
});

test("two players never end up with the same input", () => {
  expect(chooseInput(["keyboard", "controller1"], 0, "controller1")).toEqual(["controller1", "keyboard"]);
  expect(chooseInput(["keyboard", "controller1"], 0, "controller2")).toEqual(["controller2", "controller1"]);
  expect(readLocalInputs(["keyboard", "keyboard"])).toEqual(["keyboard", "keyboard2"]);
  expect(readLocalInputs(["controller2", "keyboard"])).toEqual(["controller2", "keyboard"]);
});

test("settings from before the lobby existed still load", () => {
  expect(readSettings({ fullscreen: true, soundVolume: 3 })).toMatchObject({
    fullscreen: true, soundVolume: 3, localInputs: ["keyboard", "keyboard2"], lobbySetup: { matchType: "versus" },
  });
});
