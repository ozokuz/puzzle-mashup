import type { GameMode, RulePreset } from "../../core/gameModes";
import type { Action, BindingSet } from "../input/bindings";
import type { DeviceKind } from "../input/device";
import type { DeviceChoice } from "../shared/localPlayers";

export const GAME_NAMES: Record<GameMode, string> = {
  tetra: "Tetra",
  blob: "Blob",
  capsule: "Capsule",
  panel: "Panel",
};

export const PRESET_NAMES: Record<RulePreset, string> = { classic: "Classic", modern: "Modern" };

export function boardName({ gameMode, rulePreset }: { gameMode: GameMode; rulePreset: RulePreset }): string {
  return `${GAME_NAMES[gameMode]} ${PRESET_NAMES[rulePreset]}`;
}

export const DEVICE_NAMES: Record<DeviceChoice, string> = {
  keyboard: "Keyboard",
  controller1: "Controller 1",
  controller2: "Controller 2",
  controller3: "Controller 3",
  controller4: "Controller 4",
};

export const DEVICE_KIND_NAMES: Record<DeviceKind, string> = { keyboard: "Keyboard", controller: "Controller" };

export const BINDING_SET_NAMES: Record<BindingSet, string> = { ...GAME_NAMES, fusion: "Fusion" };

const ACTION_NAMES: Record<Action, string> = {
  Left: "Move left",
  Right: "Move right",
  Up: "Move up",
  SoftDrop: "Soft drop",
  RotateCw: "Rotate clockwise",
  RotateCcw: "Rotate counterclockwise",
  Rotate180: "Rotate 180°",
  HardDrop: "Hard drop",
  Hold: "Hold",
  Swap: "Swap panels",
  Raise: "Raise",
  ChangeShifter: "Change shifter",
  FreezePiece: "Swap panels (hold)",
  Pause: "Pause",
};

/** Panel moves a cursor, so the soft drop button is its way down. */
export function actionName(set: BindingSet, action: Action): string {
  return set === "panel" && action === "SoftDrop" ? "Move down" : ACTION_NAMES[action];
}

/** Keys and buttons whose names can't be worked out from their codes. Keys are named as on a US keyboard. */
const INPUT_NAMES: Record<string, string> = {
  ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
  Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]",
  Backslash: "\\", Backquote: "`", Minus: "-", Equal: "=", IntlBackslash: "<",
  ShiftLeft: "Left Shift", ShiftRight: "Right Shift", CapsLock: "Caps Lock",
  DpadLeft: "D-pad ←", DpadRight: "D-pad →", DpadUp: "D-pad ↑", DpadDown: "D-pad ↓",
  StickLeft: "Stick ←", StickRight: "Stick →", StickUp: "Stick ↑", StickDown: "Stick ↓",
  LeftStick: "Left stick press", RightStick: "Right stick press",
};

export function inputName(input: string): string {
  return INPUT_NAMES[input] ?? input.replace(/^(Key|Digit)(?=.$)/, "").replace(/^Numpad/, "Numpad ").replace(/([a-z])([A-Z])/g, "$1 $2");
}

export function inputNames(inputs: readonly string[]): string {
  return inputs.map(inputName).join(" · ");
}
