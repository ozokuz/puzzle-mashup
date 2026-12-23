import type { DeviceHandlers, InputDevice, NavCommand } from "./device";
import { HeldInputs } from "./heldInputs";

const NAV_KEYS: Record<string, NavCommand> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  Enter: "confirm",
  NumpadEnter: "confirm",
  Space: "confirm",
  Escape: "back",
};

export class Keyboard implements InputDevice {
  readonly kind = "keyboard";
  private readonly held = new HeldInputs();
  readonly isDown = this.held.has;

  constructor(target: Window, handlers: DeviceHandlers) {
    target.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      const input = event.code;
      const nav = NAV_KEYS[input];
      const first = !event.repeat;
      if (first) this.held.forget(input);
      if (this.held.press(input)) handlers.onChange();
      // A held key may scroll through a menu, but must not confirm twice.
      if (first) {
        const text = [...event.key].length === 1 ? event.key : undefined;
        handlers.onInput({ device: "keyboard", input, ...(text ? { text } : {}) }, nav);
      }
      else if (nav && this.held.has(input) && nav !== "confirm" && nav !== "back") handlers.onInput(null, nav);
    });
    target.addEventListener("keyup", (event) => {
      if (this.held.release(event.code)) handlers.onChange();
    });
    // Key releases aren't reported while another window has focus.
    target.addEventListener("blur", () => {
      this.held.clear();
      handlers.onChange();
    });
  }

  releaseAll(): void {
    this.held.releaseAll();
  }
}
