import { Button, type ButtonName } from "../../core/buttons";
import type { GameMode } from "../../core/gameModes";

/** Keys are KeyboardEvent.code values, so they name places on the keyboard whatever its layout. */
export interface KeyBindings {
  buttons: Partial<Record<ButtonName, readonly string[]>>;
  pause: readonly string[];
}

/** GDD 6.1. */
export const DEFAULT_KEYS: Partial<Record<GameMode, KeyBindings>> = {
  tetra: {
    buttons: {
      Left: ["KeyA", "ArrowLeft"],
      Right: ["KeyD", "ArrowRight"],
      SoftDrop: ["KeyS", "ArrowDown"],
      RotateCw: ["KeyW", "KeyE", "ArrowUp"],
      RotateCcw: ["KeyQ", "Comma"],
      Rotate180: ["KeyX"],
      HardDrop: ["Space", "Enter"],
      Hold: ["KeyC", "ShiftRight"],
    },
    pause: ["KeyP"],
  },
};

export function heldButtons(bindings: KeyBindings, isDown: (code: string) => boolean): number {
  let mask = 0;
  for (const [name, codes] of Object.entries(bindings.buttons)) {
    if (codes.some(isDown)) mask |= Button[name as ButtonName];
  }
  return mask;
}
