import type { GameMode } from "../../core/gameModes";
import type { InputChoice } from "../shared/inputChoices";
import { type Action, type Bindings, DEFAULT_BINDINGS, heldButtons, isBoundTo } from "./bindings";
import type { InputDevice, Press } from "./device";

/** What one seat is played with. */
export interface SeatControls {
  bindings: Bindings;
  devices: readonly InputDevice[];
}

/** For a second player at the same keyboard, in every game. No GDD default for any game uses these keys. */
export const SECOND_KEYBOARD: Partial<Record<Action, readonly string[]>> = {
  Left: ["KeyJ"],
  Right: ["KeyL"],
  Up: ["KeyI"],
  SoftDrop: ["KeyK"],
  RotateCw: ["KeyI"],
  RotateCcw: ["KeyU"],
  Rotate180: ["KeyO"],
  HardDrop: ["Semicolon"],
  Hold: ["KeyH"],
  Swap: ["KeyU", "KeyO"],
  Raise: ["KeyM"],
  Pause: ["Backspace"],
};
export const SECOND_KEYBOARD_HELP = "J L move · K down · I U O turn · ; drop · H hold · Backspace pause";

export function controlsFor(choice: InputChoice, gameMode: GameMode, devices: readonly InputDevice[]): SeatControls {
  const own = DEFAULT_BINDINGS[gameMode]!;
  if (choice === "keyboard" || choice === "keyboard2") {
    return {
      bindings: choice === "keyboard" ? own : { ...own, keyboard: SECOND_KEYBOARD },
      devices: devices.filter((device) => device.kind === "keyboard"),
    };
  }
  return { bindings: own, devices: devices.filter((device) => device.pad === controllerIndex(choice)) };
}

/** Someone playing alone can use everything. */
export function soloControls(gameMode: GameMode, devices: readonly InputDevice[]): SeatControls {
  return { bindings: DEFAULT_BINDINGS[gameMode]!, devices };
}

export function heldOn({ bindings, devices }: SeatControls): number {
  return heldButtons(bindings, devices);
}

export function isPausePress({ bindings, devices }: SeatControls, press: Press): boolean {
  return devices.some((d) => d.kind === press.device && d.pad === press.pad) && isBoundTo(bindings, "Pause", press);
}

export function isConnected(choice: InputChoice): boolean {
  const index = controllerIndex(choice);
  return index < 0 || (navigator.getGamepads()[index]?.connected ?? false);
}

/** -1 for a keyboard. */
function controllerIndex(choice: InputChoice): number {
  return choice.startsWith("controller") ? Number(choice.slice(-1)) - 1 : -1;
}
