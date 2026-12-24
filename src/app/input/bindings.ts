import { Button, type ButtonName } from "../../core/buttons";
import { GAME_MODES, type BoardGame } from "../../core/gameModes";
import type { ControllerInput } from "./controllers";
import type { DeviceKind, InputDevice, Press } from "./device";

/** GDD 6.3. Moving goes from the current target to the opponent beside it. */
export const TARGETING_ACTIONS = [
  "TargetEven", "TargetEliminations", "TargetRandom", "TargetPayback", "NextStrategy",
  "PickAtPointer", "PickUp", "PickLeft", "PickDown", "PickRight",
] as const;
export type TargetingAction = (typeof TARGETING_ACTIONS)[number];

/** What a player can bind: every button of a board, pausing, and choosing a target. */
export type Action = ButtonName | "Pause" | TargetingAction;

/** What has bindings of its own: each game mode, Fusion, and targeting, which counts in every game. */
export const BINDING_SETS = [...GAME_MODES, "fusion", "targeting"] as const;
export type BindingSet = BoardGame | "targeting";

/** The mouse has no bindings of its own. As in GDD 6.3, its buttons stand beside the keys, and only targeting has a use for them. */
export const MOUSE_INPUTS = ["MouseLeft", "MouseMiddle", "MouseRight"] as const;
export type MouseInput = (typeof MOUSE_INPUTS)[number];

/** One binding set, as plain data. Keys are KeyboardEvent.code values, so they name places on the keyboard whatever its layout. */
export interface Bindings {
  keyboard: Partial<Record<Action, readonly string[]>>;
  controller: Partial<Record<Action, readonly ControllerInput[]>>;
}

/** GDD 6.1 to 6.3. Each built game mode has a row. Players change copies of these, in shared/profiles.ts. */
export const DEFAULT_BINDINGS: Partial<Record<BindingSet, Bindings>> = {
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
  capsule: {
    keyboard: {
      Left: ["ArrowLeft"],
      Right: ["ArrowRight"],
      SoftDrop: ["ArrowDown"],
      RotateCw: ["KeyX"],
      RotateCcw: ["KeyZ"],
      Rotate180: ["KeyA"],
      HardDrop: ["Space"],
      Raise: ["ShiftLeft", "ShiftRight"],
      Pause: ["KeyP"],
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
      Pause: ["Start"],
    },
  },
  panel: {
    keyboard: {
      Left: ["ArrowLeft"],
      Right: ["ArrowRight"],
      Up: ["ArrowUp"],
      SoftDrop: ["ArrowDown"],
      Swap: ["KeyZ", "KeyX"],
      Raise: ["ShiftLeft", "ShiftRight"],
      Pause: ["KeyP"],
    },
    controller: {
      Left: ["DpadLeft", "StickLeft"],
      Right: ["DpadRight", "StickRight"],
      Up: ["DpadUp", "StickUp"],
      SoftDrop: ["DpadDown", "StickDown"],
      Swap: ["A", "B"],
      Raise: ["LB", "RB"],
      Pause: ["Start"],
    },
  },
  // Swapping panels takes two buttons at once: FreezePiece held, then Swap. Up only moves the cursor.
  fusion: {
    keyboard: {
      Left: ["ArrowLeft"],
      Right: ["ArrowRight"],
      Up: ["ArrowUp"],
      SoftDrop: ["ArrowDown"],
      RotateCw: ["KeyX"],
      RotateCcw: ["KeyZ"],
      Rotate180: ["KeyQ"],
      HardDrop: ["Space"],
      Hold: ["KeyC"],
      FreezePiece: ["KeyA"],
      Swap: ["KeyZ", "KeyX"],
      Raise: ["ShiftLeft", "ShiftRight"],
      ChangeShifter: ["KeyS"],
      Pause: ["KeyP"],
    },
    controller: {
      Left: ["DpadLeft", "StickLeft"],
      Right: ["DpadRight", "StickRight"],
      Up: ["DpadUp", "StickUp"],
      SoftDrop: ["DpadDown", "StickDown"],
      RotateCw: ["A"],
      RotateCcw: ["B"],
      Rotate180: ["LT"],
      HardDrop: ["DpadUp"],
      Hold: ["X"],
      FreezePiece: ["LB"],
      Swap: ["A", "B"],
      Raise: ["RB"],
      ChangeShifter: ["Y"],
      Pause: ["Start"],
    },
  },
  targeting: {
    keyboard: {
      TargetEven: ["Digit1"],
      TargetEliminations: ["Digit2"],
      TargetRandom: ["Digit3"],
      TargetPayback: ["Digit4"],
      NextStrategy: [],
      PickAtPointer: ["MouseLeft"],
      PickUp: ["KeyI"],
      PickLeft: ["KeyJ"],
      PickDown: ["KeyK"],
      PickRight: ["KeyL"],
    },
    controller: {
      TargetEven: [],
      TargetEliminations: [],
      TargetRandom: [],
      TargetPayback: [],
      NextStrategy: ["RT"],
      PickUp: ["RightStickUp"],
      PickLeft: ["RightStickLeft"],
      PickDown: ["RightStickDown"],
      PickRight: ["RightStickRight"],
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
