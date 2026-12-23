import { Button, type ButtonName } from "../../core/buttons";
import type { GameMode } from "../../core/gameModes";
import type { ControllerInput } from "./controllers";
import type { DeviceKind, InputDevice, Press } from "./device";

/** What a player can bind: every button of a board, plus pausing. */
export type Action = ButtonName | "Pause";

/** One game mode's bindings, as plain data. Keys are KeyboardEvent.code values, so they name places on the keyboard whatever its layout. */
export interface Bindings {
  keyboard: Partial<Record<Action, readonly string[]>>;
  controller: Partial<Record<Action, readonly ControllerInput[]>>;
}

/** GDD 6.1 and 6.2. Each built game mode has a row. */
export const DEFAULT_BINDINGS: Partial<Record<GameMode, Bindings>> = {
  tetra: {
    keyboard: {
      Left: ["KeyA", "ArrowLeft"],
      Right: ["KeyD", "ArrowRight"],
      SoftDrop: ["KeyS", "ArrowDown"],
      RotateCw: ["KeyW", "KeyE", "ArrowUp"],
      RotateCcw: ["KeyQ", "Comma"],
      Rotate180: ["KeyX"],
      HardDrop: ["Space", "Enter"],
      Hold: ["KeyC", "ShiftRight"],
      Pause: ["KeyP"],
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
      Pause: ["Start"],
    },
  },
  blob: {
    keyboard: {
      Left: ["ArrowLeft"],
      Right: ["ArrowRight"],
      SoftDrop: ["ArrowDown"],
      RotateCw: ["KeyX"],
      RotateCcw: ["KeyZ"],
      Rotate180: ["KeyA"],
      HardDrop: ["Space"],
      Pause: ["KeyP"],
    },
    controller: {
      Left: ["DpadLeft", "StickLeft"],
      Right: ["DpadRight", "StickRight"],
      SoftDrop: ["DpadDown", "StickDown"],
      RotateCw: ["B"],
      RotateCcw: ["A"],
      Rotate180: ["Y"],
      HardDrop: ["RB"],
      Pause: ["Start"],
    },
  },
};

function inputsFor(bindings: Bindings, device: DeviceKind, action: Action): readonly string[] {
  return bindings[device][action] ?? [];
}

/** The button mask a board gets from what is held on these devices. */
export function heldButtons(bindings: Bindings, devices: readonly InputDevice[]): number {
  let mask = 0;
  for (const name of Object.keys(Button) as ButtonName[]) {
    if (devices.some((d) => inputsFor(bindings, d.kind, name).some((input) => d.isDown(input)))) mask |= Button[name];
  }
  return mask;
}

export function isBoundTo(bindings: Bindings, action: Action, press: Press): boolean {
  return inputsFor(bindings, press.device, action).includes(press.input);
}
