import type { DeviceHandlers, InputDevice, NavCommand } from "./device";
import { HeldInputs } from "./heldInputs";

/** The standard gamepad layout, in the browser's button order. */
const BUTTONS = [
  "A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Back", "Start", "LeftStick", "RightStick",
  "DpadUp", "DpadDown", "DpadLeft", "DpadRight",
] as const;
const STICK = ["StickUp", "StickDown", "StickLeft", "StickRight"] as const;

export type ControllerInput = (typeof BUTTONS)[number] | (typeof STICK)[number];

const NAV: Partial<Record<ControllerInput, NavCommand>> = {
  DpadUp: "up", DpadDown: "down", DpadLeft: "left", DpadRight: "right",
  StickUp: "up", StickDown: "down", StickLeft: "left", StickRight: "right",
  A: "confirm",
  B: "back",
};

/** The stick counts as pushed past the first value, and as released under the second. */
const STICK_ON = 0.5;
const STICK_OFF = 0.4;
/** Holding a direction scrolls through a menu. */
const REPEAT_DELAY_MS = 400;
const REPEAT_INTERVAL_MS = 110;

/** Every connected controller, read as one. The browser has no button events, so `poll` runs each drawn frame. */
export class Controllers implements InputDevice {
  readonly kind = "controller";
  private readonly held = new HeldInputs();
  readonly isDown = this.held.has;
  private before = new Set<ControllerInput>();
  private repeat: { nav: NavCommand; input: ControllerInput; at: number } | null = null;

  constructor(private readonly handlers: DeviceHandlers) {}

  poll(now: number): void {
    const current = new Set<ControllerInput>();
    for (const pad of navigator.getGamepads()) if (pad?.connected) this.read(pad, current);

    let changed = false;
    for (const input of this.before) if (!current.has(input)) changed = this.held.release(input) || changed;
    const pressed = [...current].filter((input) => !this.before.has(input));
    for (const input of pressed) changed = this.held.press(input) || changed;
    this.before = current;
    if (changed) this.handlers.onChange();

    for (const input of pressed) {
      const nav = NAV[input];
      if (nav && nav !== "confirm" && nav !== "back") this.repeat = { nav, input, at: now + REPEAT_DELAY_MS };
      this.handlers.onInput({ device: "controller", input }, nav);
    }
    if (this.repeat && !current.has(this.repeat.input)) this.repeat = null;
    if (this.repeat && now >= this.repeat.at) {
      this.repeat.at = now + REPEAT_INTERVAL_MS;
      this.handlers.onInput(null, this.repeat.nav);
    }
  }

  releaseAll(): void {
    this.held.releaseAll();
    this.repeat = null;
  }

  private read(pad: Gamepad, into: Set<ControllerInput>): void {
    BUTTONS.forEach((name, i) => {
      if (pad.buttons[i]?.pressed) into.add(name);
    });
    // Only the stronger axis counts, so steering sideways can't also press up or down.
    const [x = 0, y = 0] = pad.axes;
    const sideways = Math.abs(x) >= Math.abs(y);
    const push = sideways ? x : y;
    const name = STICK[(sideways ? 2 : 0) + (push > 0 ? 1 : 0)]!;
    if (Math.abs(push) > (this.before.has(name) ? STICK_OFF : STICK_ON)) into.add(name);
  }
}
