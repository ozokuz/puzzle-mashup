// GDD 6.1 and 6.2, typed from the GDD.
import { describe, expect, test } from "vitest";
import { DEFAULT_BINDINGS, heldButtons, isBoundTo } from "../../src/app/input/bindings";
import { Controller } from "../../src/app/input/controllers";
import type { DeviceKind } from "../../src/app/input/device";
import { Button, type ButtonName } from "../../src/core/buttons";

type Table = Record<DeviceKind, Partial<Record<ButtonName, string[]>>>;

const TETRA: Table = {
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
const BLOB: Table = {
  keyboard: {
    Left: ["ArrowLeft"],
    Right: ["ArrowRight"],
    SoftDrop: ["ArrowDown"],
    RotateCw: ["KeyX"],
    RotateCcw: ["KeyZ"],
    Rotate180: ["KeyA"],
    HardDrop: ["Space"],
  },
  controller: {
    Left: ["DpadLeft", "StickLeft"],
    Right: ["DpadRight", "StickRight"],
    SoftDrop: ["DpadDown", "StickDown"],
    RotateCw: ["B"],
    RotateCcw: ["A"],
    Rotate180: ["Y"],
    HardDrop: ["RB"],
  },
};
const CAPSULE: Table = {
  keyboard: {
    Left: ["ArrowLeft"],
    Right: ["ArrowRight"],
    SoftDrop: ["ArrowDown"],
    RotateCw: ["KeyX"],
    RotateCcw: ["KeyZ"],
    Rotate180: ["KeyA"],
    HardDrop: ["Space"],
    Raise: ["ShiftLeft", "ShiftRight"],
  },
  controller: {
    Left: ["DpadLeft", "StickLeft"],
    Right: ["DpadRight", "StickRight"],
    SoftDrop: ["DpadDown", "StickDown"],
    RotateCw: ["A"],
    RotateCcw: ["B"],
    Rotate180: ["X"],
    HardDrop: ["RB"],
    Raise: ["LB"],
  },
};
const PANEL: Table = {
  keyboard: {
    Left: ["ArrowLeft"],
    Right: ["ArrowRight"],
    Up: ["ArrowUp"],
    SoftDrop: ["ArrowDown"],
    Swap: ["KeyZ", "KeyX"],
    Raise: ["ShiftLeft", "ShiftRight"],
  },
  controller: {
    Left: ["DpadLeft", "StickLeft"],
    Right: ["DpadRight", "StickRight"],
    Up: ["DpadUp", "StickUp"],
    SoftDrop: ["DpadDown", "StickDown"],
    Swap: ["A", "B"],
    Raise: ["LB", "RB"],
  },
};

const GAMES = [["tetra", TETRA], ["blob", BLOB], ["capsule", CAPSULE], ["panel", PANEL]] as const;

test("Fusion's defaults are the GDD's, with keys that turn a piece or swap panels", () => {
  const { keyboard, controller } = DEFAULT_BINDINGS.fusion!;
  expect(keyboard).toEqual({
    Left: ["ArrowLeft"], Right: ["ArrowRight"], SoftDrop: ["ArrowDown"], RotateCw: ["KeyX"], RotateCcw: ["KeyZ"], Rotate180: ["KeyQ"], HardDrop: ["Space"],
    Up: ["ArrowUp"], Hold: ["KeyC"], FreezePiece: ["KeyA"], Swap: ["KeyZ", "KeyX"], Raise: ["ShiftLeft", "ShiftRight"], ChangeShifter: ["KeyS"], Pause: ["KeyP"],
  });
  expect(controller).toEqual({
    Left: ["DpadLeft", "StickLeft"], Right: ["DpadRight", "StickRight"], SoftDrop: ["DpadDown", "StickDown"], RotateCw: ["A"], RotateCcw: ["B"], Rotate180: ["LT"],
    Up: ["DpadUp", "StickUp"], HardDrop: ["DpadUp"], Hold: ["X"], FreezePiece: ["LB"], Swap: ["A", "B"], Raise: ["RB"], ChangeShifter: ["Y"], Pause: ["Start"],
  });
});

test("Fusion's inputs for turning by 180° do nothing else in Fusion", () => {
  for (const [kind, input] of [["keyboard", "KeyQ"], ["controller", "LT"]] as const) {
    const device = { kind, isDown: (i: string) => i === input, releaseAll: () => {} };
    expect(heldButtons(DEFAULT_BINDINGS.fusion!, [device])).toBe(Button.Rotate180);
  }
});

describe.each(GAMES)("%s", (gameMode, table) => {
  const bindings = DEFAULT_BINDINGS[gameMode]!;

  test.each(["keyboard", "controller"] as const)("each default %s input presses its one button", (kind) => {
    for (const [name, inputs] of Object.entries(table[kind])) {
      for (const input of inputs) {
        const device = { kind, isDown: (i: string) => i === input, releaseAll: () => {} };
        expect(heldButtons(bindings, [device]), input).toBe(Button[name as ButtonName]);
      }
    }
    const bound = Object.entries(bindings[kind]).flatMap(([action, inputs]) => (action === "Pause" ? [] : inputs));
    expect(bound.sort(), "nothing else is bound").toEqual(Object.values(table[kind]).flat().sort());
  });

  test("P and Start pause", () => {
    expect(bindings.keyboard.Pause).toEqual(["KeyP"]);
    expect(bindings.controller.Pause).toEqual(["Start"]);
    expect(isBoundTo(bindings, "Pause", { device: "controller", input: "Start" })).toBe(true);
  });
});

test("targeting has the GDD's defaults (6.3), and none of them plays a game", () => {
  const { keyboard, controller } = DEFAULT_BINDINGS.targeting!;
  expect(keyboard).toEqual({
    TargetEven: ["Digit1"], TargetEliminations: ["Digit2"], TargetRandom: ["Digit3"], TargetPayback: ["Digit4"], NextStrategy: [],
    PickAtPointer: ["MouseLeft"], PickUp: ["KeyI"], PickLeft: ["KeyJ"], PickDown: ["KeyK"], PickRight: ["KeyL"],
  });
  expect(controller).toEqual({
    TargetEven: [], TargetEliminations: [], TargetRandom: [], TargetPayback: [], NextStrategy: ["RT"],
    PickUp: ["RightStickUp"], PickLeft: ["RightStickLeft"], PickDown: ["RightStickDown"], PickRight: ["RightStickRight"],
  });
  for (const kind of ["keyboard", "controller"] as const) {
    const playing = (["tetra", "blob", "capsule", "panel", "fusion"] as const).flatMap((set) => Object.values(DEFAULT_BINDINGS[set]![kind]).flat());
    for (const input of Object.values(DEFAULT_BINDINGS.targeting![kind]).flat()) expect(playing).not.toContain(input);
  }
});

test("each stick of a controller has directions of its own", () => {
  const presses: string[] = [];
  const pad = new Controller(0, { onInput: (press) => void (press && presses.push(press.input)), onChange: () => {} });
  const push = (...axes: number[]) => pad.poll({ connected: true, buttons: [], axes } as unknown as Gamepad, 0);
  push(0, 0, 0.9, 0.3);
  push(0, -0.8, 0.9, 0.3);
  push(0, 0, 0, 0.7);
  expect(presses).toEqual(["RightStickRight", "StickUp", "RightStickDown"]);
  expect(pad.isDown("RightStickDown")).toBe(true);
  expect(pad.isDown("RightStickRight")).toBe(false);
});
