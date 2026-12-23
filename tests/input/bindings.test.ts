// GDD 6.1 and 6.2, Tetra columns, typed from the GDD.
import { expect, test } from "vitest";
import { DEFAULT_BINDINGS, heldButtons, isBoundTo } from "../../src/app/input/bindings";
import type { DeviceKind } from "../../src/app/input/device";
import { Button, type ButtonName } from "../../src/core/buttons";

const TETRA: Record<DeviceKind, Partial<Record<ButtonName, string[]>>> = {
  keyboard: {
    Left: ["KeyA", "ArrowLeft"],
    Right: ["KeyD", "ArrowRight"],
    SoftDrop: ["KeyS", "ArrowDown"],
    RotateCw: ["KeyW", "KeyE", "ArrowUp"],
    RotateCcw: ["KeyQ", "Comma"],
    Rotate180: ["KeyX"],
    HardDrop: ["Space", "Enter"],
    Hold: ["KeyC", "ShiftRight"],
  },
  controller: {
    Left: ["DpadLeft", "StickLeft"],
    Right: ["DpadRight", "StickRight"],
    SoftDrop: ["DpadDown", "StickDown"],
    RotateCw: ["A"],
    RotateCcw: ["B"],
    Rotate180: ["Y"],
    HardDrop: ["DpadUp", "StickUp", "RB"],
    Hold: ["X", "LB"],
  },
};
const tetra = DEFAULT_BINDINGS.tetra!;

test.each(["keyboard", "controller"] as const)("each default Tetra %s input presses its one button", (kind) => {
  for (const [name, inputs] of Object.entries(TETRA[kind])) {
    for (const input of inputs) {
      const device = { kind, isDown: (i: string) => i === input, releaseAll: () => {} };
      expect(heldButtons(tetra, [device]), input).toBe(Button[name as ButtonName]);
    }
  }
  const bound = Object.entries(tetra[kind]).flatMap(([action, inputs]) => (action === "Pause" ? [] : inputs));
  expect(bound.sort(), "nothing else is bound").toEqual(Object.values(TETRA[kind]).flat().sort());
});

test("P and Start pause", () => {
  expect(tetra.keyboard.Pause).toEqual(["KeyP"]);
  expect(tetra.controller.Pause).toEqual(["Start"]);
  expect(isBoundTo(tetra, "Pause", { device: "controller", input: "Start" })).toBe(true);
});
